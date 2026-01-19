import { SwapCard } from "@/components/SwapCard";

export default function Home() {
  return (
    <main className="min-h-screen bg-gray-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <h1 className="text-3xl font-bold text-white text-center mb-2">
          Kuru Flow
        </h1>
        <p className="text-gray-400 text-center mb-6">
          Swap any token on Monad
        </p>

        <SwapCard />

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
