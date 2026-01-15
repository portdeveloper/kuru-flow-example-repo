# Kuru Flow Swap - Next.js Example

A Next.js example showing how to integrate [Kuru Flow API](https://docs.kuru.io/kuru-flow/flow-overview) for token swaps on Monad with referral fee support.

## Features

- Token swap UI with Kuru Flow aggregator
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

### 3. Update Token Addresses

Edit `components/SwapCard.tsx` with actual Monad testnet token addresses:

```typescript
const TOKENS = {
  WMON: "0x...", // WMON address
  USDC: "0x...", // USDC address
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
│   ├── layout.tsx      # Root layout with providers
│   ├── page.tsx        # Main page with SwapCard
│   └── providers.tsx   # Wagmi + React Query providers
├── components/
│   └── SwapCard.tsx    # Swap UI component
├── lib/
│   ├── kuru-flow.ts    # Kuru Flow API client
│   └── wagmi.ts        # Wagmi config + Monad chain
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
  tokenIn,
  tokenOut,
  amountInWei,
  jwtToken
);
```

### 3. Execute Swap

```typescript
const tx = await sendTransaction({
  to: quote.buildResponse.to,
  data: quote.buildResponse.data,
  value: BigInt(quote.buildResponse.value),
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

### Endpoints

| Endpoint | Description |
|----------|-------------|
| `POST /api/generate-token` | Generate JWT for authentication |
| `POST /api/quote` | Get swap quote with routing |

### Quote Parameters

| Parameter | Required | Description |
|-----------|----------|-------------|
| `userAddress` | Yes | User's wallet address |
| `tokenIn` | Yes | Token to sell |
| `tokenOut` | Yes | Token to buy |
| `amount` | Yes | Amount in wei |
| `autoSlippage` | No | Auto-calculate slippage |
| `slippageTolerance` | No | Manual slippage (bps) |
| `referrerAddress` | No | Your fee recipient |
| `referrerFeeBps` | No | Fee amount (bps) |

## Resources

- [Kuru Flow Docs](https://docs.kuru.io/kuru-flow/flow-overview)
- [Kuru SDK](https://www.npmjs.com/package/@kuru-labs/kuru-sdk)
- [Wagmi Docs](https://wagmi.sh)
- [Viem Docs](https://viem.sh)

## License

MIT
