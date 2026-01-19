"use client";

import { useState, useEffect } from "react";
import { useAccount, useConnect, useDisconnect, useSendTransaction, useSwitchChain, useReadContract, useWaitForTransactionReceipt, useBalance } from "wagmi";
import { injected } from "wagmi/connectors";
import { parseUnits, formatUnits, encodeFunctionData } from "viem";
import {
  generateToken,
  getQuoteWithReferral,
  REFERRER_FEE_BPS,
  type QuoteResponse,
} from "@/lib/kuru-flow";
import { monad } from "@/lib/wagmi";

// Native MON address (zero address represents native token)
const NATIVE_MON_ADDRESS = "0x0000000000000000000000000000000000000000" as const;

// Token configuration
const TOKEN_CONFIG = {
  MON: {
    address: NATIVE_MON_ADDRESS,
    symbol: "MON",
    decimals: 18,
    isNative: true,
  },
  USDC: {
    address: "0x754704Bc059F8C67012fEd69BC8A327a5aafb603" as const,
    symbol: "USDC",
    decimals: 6,
    isNative: false,
  },
} as const;

type TokenKey = keyof typeof TOKEN_CONFIG;

// Default router address (will be overridden by quote response)
const DEFAULT_ROUTER_ADDRESS = "0xb3e6778480b2E488385E8205eA05E20060B813cb" as const;

// ERC20 ABI for balance, allowance, and approve
const ERC20_ABI = [
  {
    name: "balanceOf",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    name: "allowance",
    type: "function",
    stateMutability: "view",
    inputs: [
      { name: "owner", type: "address" },
      { name: "spender", type: "address" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    name: "approve",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [
      { name: "spender", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
] as const;

export function SwapCard() {
  const [mounted, setMounted] = useState(false);
  const { address, isConnected, chainId, status } = useAccount();
  const isLoading = !mounted || status === "connecting" || status === "reconnecting";
  const { connect } = useConnect();

  // Prevent SSR flash
  useEffect(() => {
    setMounted(true);
  }, []);
  const { disconnect } = useDisconnect();
  const { sendTransaction: sendSwapTx, isPending: isSending, data: swapTxHash } = useSendTransaction();
  const { sendTransaction: sendApproveTx, isPending: isApprovePending, data: approveTxHash } = useSendTransaction();
  const { switchChain, isPending: isSwitching } = useSwitchChain();

  // Wait for approval transaction to confirm
  const { isSuccess: approveConfirmed, isLoading: approveLoading } = useWaitForTransactionReceipt({
    hash: approveTxHash,
  });

  // Wait for swap transaction to confirm
  const { isSuccess: swapConfirmed, isLoading: swapLoading } = useWaitForTransactionReceipt({
    hash: swapTxHash,
  });

  const isWrongNetwork = isConnected && chainId !== monad.id;

  // Token selection state
  const [tokenInKey, setTokenInKey] = useState<TokenKey>("MON");
  const [tokenOutKey, setTokenOutKey] = useState<TokenKey>("USDC");

  const tokenIn = TOKEN_CONFIG[tokenInKey];
  const tokenOut = TOKEN_CONFIG[tokenOutKey];

  // Get native MON balance
  const { data: monBalanceData } = useBalance({
    address,
  });
  const monBalance = monBalanceData?.value;

  // Get USDC balance
  const { data: usdcBalanceRaw } = useReadContract({
    address: TOKEN_CONFIG.USDC.address,
    abi: ERC20_ABI,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
  });
  const usdcBalance = usdcBalanceRaw as bigint | undefined;

  // Get balance for current input token
  const tokenInBalance = tokenInKey === "MON" ? monBalance : usdcBalance;
  const tokenOutBalance = tokenOutKey === "MON" ? monBalance : usdcBalance;

  const [amount, setAmount] = useState("");
  const [quote, setQuote] = useState<QuoteResponse | null>(null);

  // Get router address from quote, or use default
  const routerAddress = quote?.transaction?.to || DEFAULT_ROUTER_ADDRESS;

  // Check allowance for current input token (skip for native MON)
  const { data: allowanceRaw, refetch: refetchAllowance } = useReadContract({
    address: tokenIn.address as `0x${string}`,
    abi: ERC20_ABI,
    functionName: "allowance",
    args: address ? [address, routerAddress as `0x${string}`] : undefined,
    query: {
      enabled: !tokenIn.isNative, // Don't check allowance for native token
    },
  });
  const allowance = tokenIn.isNative ? undefined : (allowanceRaw as bigint | undefined);

  const [jwtToken, setJwtToken] = useState<string | null>(null);
  const [isLoadingQuote, setIsLoadingQuote] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showDebug, setShowDebug] = useState(false);

  // Refetch allowance when approval transaction confirms
  useEffect(() => {
    if (approveConfirmed) {
      refetchAllowance();
    }
  }, [approveConfirmed, refetchAllowance]);

  // Generate JWT token when wallet connects
  useEffect(() => {
    async function fetchToken() {
      if (address) {
        try {
          const tokenResponse = await generateToken(address);
          setJwtToken(tokenResponse.token);
        } catch (err) {
          console.error("Failed to generate token:", err);
        }
      }
    }
    fetchToken();
  }, [address]);

  // Fetch quote when amount or tokens change
  useEffect(() => {
    async function fetchQuote() {
      if (!address || !jwtToken || !amount || parseFloat(amount) <= 0) {
        setQuote(null);
        return;
      }

      setIsLoadingQuote(true);
      setError(null);

      try {
        const amountWei = parseUnits(amount, tokenIn.decimals).toString();
        const quoteResponse = await getQuoteWithReferral(
          address,
          tokenIn.address,
          tokenOut.address,
          amountWei,
          jwtToken
        );
        console.log("Quote response:", quoteResponse);
        setQuote(quoteResponse);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to get quote");
        setQuote(null);
      } finally {
        setIsLoadingQuote(false);
      }
    }

    const debounce = setTimeout(fetchQuote, 500);
    return () => clearTimeout(debounce);
  }, [address, jwtToken, amount, tokenIn, tokenOut]);

  // Parse amount with correct decimals
  const amountWei = amount ? parseUnits(amount, tokenIn.decimals) : BigInt(0);
  // Native tokens don't need approval
  const needsApproval = !tokenIn.isNative && allowance !== undefined && amountWei > allowance;
  const insufficientBalance = tokenInBalance !== undefined && amountWei > tokenInBalance;

  // Swap token direction
  const handleSwapTokens = () => {
    setTokenInKey(tokenOutKey);
    setTokenOutKey(tokenInKey);
    setAmount("");
    setQuote(null);
  };

  const handleApprove = async () => {
    if (!amount || parseFloat(amount) <= 0 || !routerAddress) return;
    setError(null);

    try {
      const approveData = encodeFunctionData({
        abi: ERC20_ABI,
        functionName: "approve",
        args: [routerAddress as `0x${string}`, amountWei],
      });

      console.log("Sending approval tx:", {
        to: tokenIn.address,
        spender: routerAddress,
        amount: amountWei.toString(),
        data: approveData,
      });

      sendApproveTx({
        to: tokenIn.address,
        data: approveData,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Approval failed");
    }
  };

  const handleSwap = async () => {
    if (!quote || quote.status !== "success") return;

    console.log("Executing swap with quote:", quote);

    if (!quote.transaction) {
      setError("No transaction data in quote");
      return;
    }

    try {
      const calldata = quote.transaction.calldata.startsWith("0x")
        ? quote.transaction.calldata
        : `0x${quote.transaction.calldata}`;

      console.log("Sending tx:", {
        to: quote.transaction.to,
        data: calldata,
        value: quote.transaction.value,
        chainId: chainId,
      });

      sendSwapTx({
        to: quote.transaction.to as `0x${string}`,
        data: calldata as `0x${string}`,
        value: BigInt(quote.transaction.value || "0"),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Swap failed");
    }
  };

  // Format balance for display
  const formatBalance = (balance: bigint | undefined, decimals: number) => {
    if (!balance) return "0";
    const formatted = parseFloat(formatUnits(balance, decimals));
    return decimals === 6 ? formatted.toFixed(2) : formatted.toFixed(4);
  };

  return (
    <div className="w-full max-w-md mx-auto">
      {/* Swap Card */}
      <div className="bg-gray-900 rounded-2xl p-6 shadow-xl">
        <h2 className="text-xl font-bold text-white mb-6">Swap</h2>

        {/* Connect Wallet */}
        {isLoading ? (
          <div className="animate-pulse">
            <div className="h-4 w-32 bg-gray-700 rounded mb-4" />
            <div className="bg-gray-800 rounded-xl p-4 mb-2">
              <div className="h-4 w-20 bg-gray-700 rounded mb-2" />
              <div className="h-8 w-24 bg-gray-700 rounded" />
            </div>
            <div className="flex justify-center my-2">
              <div className="w-9 h-9 bg-gray-800 rounded-lg" />
            </div>
            <div className="bg-gray-800 rounded-xl p-4 mb-4">
              <div className="h-4 w-20 bg-gray-700 rounded mb-2" />
              <div className="h-8 w-24 bg-gray-700 rounded" />
            </div>
            <div className="h-12 w-full bg-gray-700 rounded-xl" />
          </div>
        ) : !isConnected ? (
          <button
            onClick={() => connect({ connector: injected() })}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 px-4 rounded-xl transition"
          >
            Connect Wallet
          </button>
        ) : isWrongNetwork ? (
          <div className="text-center">
            <p className="text-yellow-400 mb-4">Please switch to Monad Mainnet</p>
            <button
              onClick={() => switchChain({ chainId: monad.id })}
              disabled={isSwitching}
              className="w-full bg-yellow-600 hover:bg-yellow-700 disabled:bg-yellow-800 text-white font-semibold py-3 px-4 rounded-xl transition"
            >
              {isSwitching ? "Switching..." : "Switch to Monad"}
            </button>
            <button
              onClick={() => disconnect()}
              className="text-red-400 hover:text-red-300 mt-4 text-sm"
            >
              Disconnect
            </button>
          </div>
        ) : (
          <>
            {/* Connected Address */}
            <div className="flex items-center justify-between mb-4 text-sm">
              <span className="text-gray-400">
                {address?.slice(0, 6)}...{address?.slice(-4)}
              </span>
              <button
                onClick={() => disconnect()}
                className="text-red-400 hover:text-red-300"
              >
                Disconnect
              </button>
            </div>

            {/* Input */}
            <div className="bg-gray-800 rounded-xl p-4 mb-2">
              <div className="flex justify-between text-sm text-gray-400 mb-2">
                <span>You pay</span>
                <div className="flex items-center gap-2">
                  <span className="text-xs">
                    Bal: {formatBalance(tokenInBalance, tokenIn.decimals)}
                  </span>
                  <button
                    onClick={() => {
                      if (tokenInBalance) {
                        setAmount(formatUnits(tokenInBalance, tokenIn.decimals));
                      }
                    }}
                    className="text-xs text-blue-400 hover:text-blue-300 font-semibold"
                  >
                    MAX
                  </button>
                  <span className="font-semibold text-white">{tokenIn.symbol}</span>
                </div>
              </div>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.0"
                className="w-full bg-transparent text-white text-2xl outline-none"
              />
            </div>

            {/* Swap Direction Button */}
            <div className="flex justify-center my-2">
              <button
                onClick={handleSwapTokens}
                className="bg-gray-800 p-2 rounded-lg hover:bg-gray-700 transition group"
                title="Swap direction"
              >
                <svg
                  className="w-5 h-5 text-gray-400 group-hover:text-white transition"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4"
                  />
                </svg>
              </button>
            </div>

            {/* Output */}
            <div className="bg-gray-800 rounded-xl p-4 mb-4">
              <div className="flex justify-between text-sm text-gray-400 mb-2">
                <span>You receive</span>
                <div className="flex items-center gap-2">
                  <span className="text-xs">
                    Bal: {formatBalance(tokenOutBalance, tokenOut.decimals)}
                  </span>
                  <span className="font-semibold text-white">{tokenOut.symbol}</span>
                </div>
              </div>
              <div className="text-white text-2xl">
                {isLoadingQuote ? (
                  <span className="text-gray-500">Loading...</span>
                ) : quote?.status === "success" ? (
                  formatUnits(BigInt(quote.output), tokenOut.decimals)
                ) : (
                  "0.0"
                )}
              </div>
            </div>

            {/* Referral Fee Info */}
            <div className="text-xs text-gray-500 mb-4 text-center">
              Includes {REFERRER_FEE_BPS / 100}% referral fee
            </div>

            {/* Error */}
            {error && (
              <div className="text-red-400 text-sm mb-4 text-center">{error}</div>
            )}

            {/* Transaction Status */}
            {(approveTxHash || swapTxHash) && (
              <div className="mb-4 p-3 bg-gray-800 rounded-xl text-sm">
                {approveTxHash && !swapTxHash && (
                  <div className="flex items-center gap-2">
                    {approveLoading ? (
                      <>
                        <div className="w-4 h-4 border-2 border-yellow-400 border-t-transparent rounded-full animate-spin" />
                        <span className="text-yellow-400">Confirming approval...</span>
                      </>
                    ) : approveConfirmed ? (
                      <>
                        <svg className="w-4 h-4 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                        <span className="text-green-400">Approval confirmed!</span>
                      </>
                    ) : null}
                  </div>
                )}
                {swapTxHash && (
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {swapLoading ? (
                        <>
                          <div className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
                          <span className="text-blue-400">Confirming swap...</span>
                        </>
                      ) : swapConfirmed ? (
                        <>
                          <svg className="w-4 h-4 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                          </svg>
                          <span className="text-green-400">Swap confirmed!</span>
                        </>
                      ) : null}
                    </div>
                    <a
                      href={`https://monadvision.com/tx/${swapTxHash}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-400 hover:text-blue-300 text-xs"
                    >
                      View tx
                    </a>
                  </div>
                )}
              </div>
            )}

            {/* Approve / Swap Button */}
            {insufficientBalance ? (
              <button
                disabled
                className="w-full bg-gray-700 cursor-not-allowed text-white font-semibold py-3 px-4 rounded-xl"
              >
                Insufficient {tokenIn.symbol} Balance
              </button>
            ) : needsApproval ? (
              <button
                onClick={handleApprove}
                disabled={isApprovePending || !amount || parseFloat(amount) <= 0}
                className="w-full bg-yellow-600 hover:bg-yellow-700 disabled:bg-gray-700 disabled:cursor-not-allowed text-white font-semibold py-3 px-4 rounded-xl transition"
              >
                {isApprovePending ? "Approving..." : `Approve ${tokenIn.symbol}`}
              </button>
            ) : (
              <button
                onClick={handleSwap}
                disabled={!quote || quote.status !== "success" || isSending}
                className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-700 disabled:cursor-not-allowed text-white font-semibold py-3 px-4 rounded-xl transition"
              >
                {isSending ? "Swapping..." : "Swap"}
              </button>
            )}
          </>
        )}
      </div>

      {/* Debug Panel */}
      <div className="mt-4">
        <button
          onClick={() => setShowDebug(!showDebug)}
          className="text-xs text-gray-500 hover:text-gray-400 mb-2"
        >
          {showDebug ? "▼ Hide Debug" : "▶ Show Debug"}
        </button>

        {showDebug && (
          <div className="bg-gray-800 rounded-xl p-4 text-xs font-mono">
            <h3 className="text-yellow-400 font-bold mb-3">Debug Info</h3>

            {/* Connection Status */}
            <div className="mb-3">
              <span className="text-gray-500">Connection:</span>
              <span className={isConnected ? "text-green-400 ml-2" : "text-red-400 ml-2"}>
                {isConnected ? "Connected" : "Disconnected"}
              </span>
            </div>

            {/* Chain Info */}
            <div className="mb-3">
              <span className="text-gray-500">Chain ID:</span>
              <span className={chainId === monad.id ? "text-green-400 ml-2" : "text-yellow-400 ml-2"}>
                {chainId} {chainId === monad.id ? "(Monad Mainnet)" : chainId === 10143 ? "(Monad Testnet!)" : "(Wrong Network)"}
              </span>
              <div className="text-gray-500 text-xs mt-1">Expected: {monad.id}</div>
            </div>

            {/* JWT Token */}
            <div className="mb-3">
              <span className="text-gray-500">JWT Token:</span>
              <span className={jwtToken ? "text-green-400 ml-2" : "text-red-400 ml-2"}>
                {jwtToken ? `${jwtToken.slice(0, 20)}...` : "None"}
              </span>
            </div>

            {/* Token Addresses */}
            <div className="mb-3">
              <div className="text-gray-500 mb-1">Tokens:</div>
              <div className="text-gray-300 ml-2">
                In: <span className="text-blue-400">{tokenIn.symbol} ({tokenIn.address.slice(0, 10)}...)</span>
              </div>
              <div className="text-gray-300 ml-2">
                Out: <span className="text-blue-400">{tokenOut.symbol} ({tokenOut.address.slice(0, 10)}...)</span>
              </div>
            </div>

            {/* Allowance Info */}
            <div className="mb-3">
              <div className="text-gray-500 mb-1">Router Allowance:</div>
              <div className="text-gray-300 ml-2">
                Router: <span className="text-blue-400">{routerAddress.slice(0, 10)}...{routerAddress.slice(-6)}</span>
              </div>
              <div className="text-gray-300 ml-2">
                Allowance: <span className="text-blue-400">{allowance ? formatUnits(allowance, tokenIn.decimals) : "0"} {tokenIn.symbol}</span>
              </div>
              <div className="text-gray-300 ml-2">
                Amount needed: <span className="text-blue-400">{amount || "0"} {tokenIn.symbol}</span>
              </div>
              <div className="text-gray-300 ml-2">
                Needs approval: <span className={needsApproval ? "text-yellow-400" : "text-green-400"}>{needsApproval ? "Yes" : "No"}</span>
              </div>
            </div>

            {/* Quote Response */}
            <div className="mb-3">
              <div className="text-gray-500 mb-1">Quote Response:</div>
              {isLoadingQuote ? (
                <span className="text-yellow-400 ml-2">Loading...</span>
              ) : quote ? (
                <pre className="bg-gray-900 p-2 rounded overflow-x-auto text-green-300 max-h-60 overflow-y-auto">
                  {JSON.stringify(quote, null, 2)}
                </pre>
              ) : (
                <span className="text-gray-500 ml-2">No quote yet</span>
              )}
            </div>

            {/* Error */}
            {error && (
              <div className="mb-3">
                <span className="text-gray-500">Error:</span>
                <span className="text-red-400 ml-2">{error}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
