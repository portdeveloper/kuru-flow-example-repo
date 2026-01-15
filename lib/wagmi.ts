import { http, createConfig } from "wagmi";
import { monad } from "viem/chains";

export const config = createConfig({
  chains: [monad],
  transports: {
    [monad.id]: http(),
  },
});

// Re-export for use in components
export { monad };

declare module "wagmi" {
  interface Register {
    config: typeof config;
  }
}
