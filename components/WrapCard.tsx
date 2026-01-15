"use client";

import { useState, useEffect } from "react";
import { useAccount, useSendTransaction, useBalance, useReadContract, useWaitForTransactionReceipt } from "wagmi";
import { parseEther, formatEther } from "viem";

// WMON contract address on Monad mainnet
const WMON_ADDRESS = "0x3bd359C1119dA7Da1D913D1C4D2B7c461115433A" as const;

// WMON ABI - just the deposit and withdraw functions
const WMON_FUNCTION_SELECTORS = {
  deposit: "0xd0e30db0", // deposit() - no params, payable
  withdraw: "0x2e1a7d4d", // withdraw(uint256)
} as const;

// ERC20 balanceOf ABI for reading WMON balance
const ERC20_ABI = [
  {
    name: "balanceOf",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
] as const;

export function WrapCard() {
  const [mounted, setMounted] = useState(false);
  const { address, isConnected, status } = useAccount();
  const isLoading = !mounted || status === "connecting" || status === "reconnecting";
  const { sendTransaction, isPending, data: txHash } = useSendTransaction();

  // Prevent SSR flash
  useEffect(() => {
    setMounted(true);
  }, []);

  const [mode, setMode] = useState<"wrap" | "unwrap">("wrap");
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Get MON balance (native)
  const { data: monBalance, refetch: refetchMon } = useBalance({
    address,
  });

  // Get WMON balance (ERC20)
  const { data: wmonBalanceRaw, refetch: refetchWmon } = useReadContract({
    address: WMON_ADDRESS,
    abi: ERC20_ABI,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
  });

  const wmonBalance = wmonBalanceRaw as bigint | undefined;

  // Wait for transaction confirmation
  const { isSuccess: txConfirmed } = useWaitForTransactionReceipt({
    hash: txHash,
  });

  // Refetch balances when transaction is confirmed
  useEffect(() => {
    if (txConfirmed) {
      refetchMon();
      refetchWmon();
      setAmount("");
    }
  }, [txConfirmed, refetchMon, refetchWmon]);

  const handleWrap = async () => {
    if (!amount || parseFloat(amount) <= 0) return;
    setError(null);

    try {
      const amountWei = parseEther(amount);

      sendTransaction({
        to: WMON_ADDRESS,
        data: WMON_FUNCTION_SELECTORS.deposit as `0x${string}`,
        value: amountWei,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Wrap failed");
    }
  };

  const handleUnwrap = async () => {
    if (!amount || parseFloat(amount) <= 0) return;
    setError(null);

    try {
      const amountWei = parseEther(amount);
      // Encode withdraw(uint256) call
      const data = (WMON_FUNCTION_SELECTORS.withdraw +
        amountWei.toString(16).padStart(64, "0")) as `0x${string}`;

      sendTransaction({
        to: WMON_ADDRESS,
        data,
        value: BigInt(0),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unwrap failed");
    }
  };

  const setMaxAmount = () => {
    if (mode === "wrap" && monBalance) {
      // Leave some for gas
      const maxAmount = monBalance.value - parseEther("0.01");
      if (maxAmount > 0) {
        setAmount(formatEther(maxAmount));
      }
    } else if (mode === "unwrap" && wmonBalance) {
      setAmount(formatEther(wmonBalance));
    }
  };

  return (
    <div className="bg-gray-900 rounded-2xl p-6 shadow-xl">
      <h2 className="text-xl font-bold text-white mb-4">Wrap / Unwrap</h2>

      {/* Mode Toggle */}
      <div className="flex mb-4 bg-gray-800 rounded-xl p-1">
        <button
          onClick={() => setMode("wrap")}
          className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition ${
            mode === "wrap"
              ? "bg-blue-600 text-white"
              : "text-gray-400 hover:text-white"
          }`}
        >
          Wrap
        </button>
        <button
          onClick={() => setMode("unwrap")}
          className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition ${
            mode === "unwrap"
              ? "bg-blue-600 text-white"
              : "text-gray-400 hover:text-white"
          }`}
        >
          Unwrap
        </button>
      </div>

      {isLoading ? (
        <div className="animate-pulse">
          <div className="flex justify-between mb-4">
            <div className="h-4 w-20 bg-gray-700 rounded" />
            <div className="h-4 w-20 bg-gray-700 rounded" />
          </div>
          <div className="bg-gray-800 rounded-xl p-4 mb-4">
            <div className="h-4 w-24 bg-gray-700 rounded mb-2" />
            <div className="h-8 w-32 bg-gray-700 rounded" />
          </div>
          <div className="h-12 w-full bg-gray-700 rounded-xl" />
        </div>
      ) : !isConnected ? (
        <p className="text-gray-400 text-center py-4">
          Connect wallet to wrap/unwrap
        </p>
      ) : (
        <>
          {/* Balances */}
          <div className="flex justify-between text-sm text-gray-400 mb-4">
            <div>
              MON: {monBalance ? parseFloat(formatEther(monBalance.value)).toFixed(4) : "0"}
            </div>
            <div>
              WMON: {wmonBalance ? parseFloat(formatEther(wmonBalance)).toFixed(4) : "0"}
            </div>
          </div>

          {/* Input */}
          <div className="bg-gray-800 rounded-xl p-4 mb-4">
            <div className="flex justify-between text-sm text-gray-400 mb-2">
              <span>{mode === "wrap" ? "MON to wrap" : "WMON to unwrap"}</span>
              <button
                onClick={setMaxAmount}
                className="text-blue-400 hover:text-blue-300"
              >
                MAX
              </button>
            </div>
            <input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.0"
              className="w-full bg-transparent text-white text-2xl outline-none"
            />
          </div>

          {/* Arrow indicator */}
          <div className="flex items-center justify-center gap-2 text-gray-400 mb-4">
            <span>{mode === "wrap" ? "MON" : "WMON"}</span>
            <span>→</span>
            <span>{mode === "wrap" ? "WMON" : "MON"}</span>
          </div>

          {/* Error */}
          {error && (
            <div className="text-red-400 text-sm mb-4 text-center">{error}</div>
          )}

          {/* Action Button */}
          <button
            onClick={mode === "wrap" ? handleWrap : handleUnwrap}
            disabled={isPending || !amount || parseFloat(amount) <= 0}
            className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-700 disabled:cursor-not-allowed text-white font-semibold py-3 px-4 rounded-xl transition"
          >
            {isPending
              ? mode === "wrap"
                ? "Wrapping..."
                : "Unwrapping..."
              : mode === "wrap"
              ? "Wrap MON"
              : "Unwrap WMON"}
          </button>
        </>
      )}
    </div>
  );
}
