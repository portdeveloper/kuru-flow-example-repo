"use client";

import { useState, useEffect } from "react";
import { useAccount, useReadContract } from "wagmi";
import { SwapCard } from "@/components/SwapCard";
import { WrapCard } from "@/components/WrapCard";

const WMON_ADDRESS = "0x3bd359C1119dA7Da1D913D1C4D2B7c461115433A" as const;

const ERC20_ABI = [
  {
    name: "balanceOf",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
] as const;

export default function Home() {
  const { address, isConnected } = useAccount();
  const [tab, setTab] = useState<"swap" | "wrap">("swap");
  const [hasCheckedBalance, setHasCheckedBalance] = useState(false);

  // Check WMON balance
  const { data: wmonBalance } = useReadContract({
    address: WMON_ADDRESS,
    abi: ERC20_ABI,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
  });

  // Auto-switch to wrap tab if user has 0 WMON
  useEffect(() => {
    if (isConnected && wmonBalance !== undefined && !hasCheckedBalance) {
      const balance = wmonBalance as bigint;
      if (balance === BigInt(0)) {
        setTab("wrap");
      }
      setHasCheckedBalance(true);
    }
  }, [isConnected, wmonBalance, hasCheckedBalance]);

  // Reset check when wallet disconnects
  useEffect(() => {
    if (!isConnected) {
      setHasCheckedBalance(false);
    }
  }, [isConnected]);

  return (
    <main className="min-h-screen bg-gray-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <h1 className="text-3xl font-bold text-white text-center mb-2">
          Kuru Flow
        </h1>
        <p className="text-gray-400 text-center mb-6">
          Swap any token on Monad
        </p>

        {/* Tab Navigation */}
        <div className="flex mb-4 bg-gray-800 rounded-xl p-1">
          <button
            onClick={() => setTab("swap")}
            className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition ${
              tab === "swap"
                ? "bg-gray-700 text-white"
                : "text-gray-400 hover:text-white"
            }`}
          >
            Swap
          </button>
          <button
            onClick={() => setTab("wrap")}
            className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition ${
              tab === "wrap"
                ? "bg-gray-700 text-white"
                : "text-gray-400 hover:text-white"
            }`}
          >
            Wrap
          </button>
        </div>

        {/* Content */}
        {tab === "swap" ? <SwapCard /> : <WrapCard />}

        <p className="text-gray-600 text-xs text-center mt-6">
          Powered by{" "}
          <a
            href="https://docs.kuru.io/kuru-flow/flow-overview"
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-500 hover:underline"
          >
            Kuru Flow API
          </a>
        </p>
      </div>
    </main>
  );
}
