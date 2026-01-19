# Kuru Flow Swap - Next.js Example

A Next.js example showing how to integrate [Kuru Flow API](https://docs.kuru.io/kuru-flow/flow-overview) for token swaps on Monad mainnet with referral fee support.

**Live Demo:** [example-repo-kuru-flow.vercel.app](https://example-repo-kuru-flow.vercel.app)

## Features

- Token swap UI with Kuru Flow aggregator
- Native MON support (no wrapping required)
- Wallet connection via wagmi
- JWT-based API authentication
- Referral fee integration to monetize your app
- Real-time quote updates

## Quick Start

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Referral Settings

Edit `lib/kuru-flow.ts`:

```typescript
// Your wallet address to receive referral fees
export const REFERRER_ADDRESS = "0xYourWalletAddressHere";

// Fee in basis points (50 = 0.5%)
export const REFERRER_FEE_BPS = 50;
```

### 3. Token Addresses

The app uses Monad mainnet token addresses (already configured):

```typescript
// In components/SwapCard.tsx
const TOKEN_CONFIG = {
  MON: {
    address: "0x0000000000000000000000000000000000000000", // Native token
    symbol: "MON",
    decimals: 18,
    isNative: true,
  },
  USDC: {
    address: "0x754704Bc059F8C67012fEd69BC8A327a5aafb603",
    symbol: "USDC",
    decimals: 6,
    isNative: false,
  },
};
```

### 4. Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to see the swap UI.

## Project Structure

```
├── app/
│   ├── globals.css     # Global styles (Tailwind)
│   ├── layout.tsx      # Root layout with providers
│   ├── page.tsx        # Main page with swap UI
│   └── providers.tsx   # Wagmi + React Query providers
├── components/
│   └── SwapCard.tsx    # Token swap component
├── lib/
│   ├── kuru-flow.ts    # Kuru Flow API client
│   └── wagmi.ts        # Wagmi config (uses viem/chains monad)
```

## How It Works

### 1. Authentication

```typescript
import { generateToken } from "@/lib/kuru-flow";

const { token } = await generateToken(walletAddress);
```

### 2. Get Quote

```typescript
import { getQuoteWithReferral } from "@/lib/kuru-flow";

const quote = await getQuoteWithReferral(
  userAddress,
  tokenIn,   // token address (use 0x0 for native MON)
  tokenOut,  // token address
  amount,    // in smallest token units (use parseUnits)
  jwtToken
);
```

### 3. Execute Swap

```typescript
const tx = await sendTransaction({
  to: quote.transaction.to,
  data: quote.transaction.calldata,
  value: BigInt(quote.transaction.value), // Non-zero for native MON swaps
});
```

## Referral Fees

Earn fees on every swap by setting your referrer details in `lib/kuru-flow.ts`:

| Fee (bps) | Percentage | On 100 USDC swap |
|-----------|------------|------------------|
| 25        | 0.25%      | 0.25 USDC        |
| 50        | 0.50%      | 0.50 USDC        |
| 100       | 1.00%      | 1.00 USDC        |

## API Reference

Base URL: `https://ws.kuru.io`

### Endpoints

| Endpoint | Description |
|----------|-------------|
| `POST /api/generate-token` | Generate JWT for authentication |
| `POST /api/quote` | Get swap quote with routing |

### Quote Parameters

| Parameter | Required | Description |
|-----------|----------|-------------|
| `userAddress` | Yes | User's wallet address |
| `tokenIn` | Yes | Token to sell (0x0 for native MON) |
| `tokenOut` | Yes | Token to buy (0x0 for native MON) |
| `amount` | Yes | Amount in smallest token units |
| `autoSlippage` | No | Auto-calculate slippage |
| `slippageTolerance` | No | Manual slippage (bps) |
| `referrerAddress` | No | Your fee recipient |
| `referrerFeeBps` | No | Fee amount (bps) |

## Resources

- [Kuru Flow Docs](https://docs.kuru.io/kuru-flow/flow-overview)
- [Wagmi Docs](https://wagmi.sh)
- [Viem Docs](https://viem.sh)

## License

MIT
