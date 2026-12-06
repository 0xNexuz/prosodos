# Prosodos

**Proof of income for people paid onchain.**

Freelancers, bounty winners and DAO contributors are paid in crypto, then asked by a landlord, bank or embassy to prove what they earn. Prosodos reads the payments a Solana wallet received, values each one at the price on the day it arrived in the owner's own currency, and produces an income statement another person can check.

Built for the Long Tail hackathon (CoinGecko API x Superteam), Consumer Apps track. Everything in this repository was written from 2 December 2026 onward.

**Live:** https://prosodos.vercel.app (sample statement works; real wallets need the key set on the server)

> Status: work in progress. See [What works today](#what-works-today) for exactly what is built and what is not.

## Try it in two minutes

```bash
npm install
npm run dev
```

Open http://localhost:3000 and click **See a sample statement**. No API key or wallet is needed. The sample uses invented payments and prices and is labelled as such.

To read a real wallet:

```bash
cp .env.example .env.local   # then add your CoinGecko key and, ideally, a Solana RPC URL
npm run dev
```

Never commit a real key. `.env*` files are git-ignored; only `.env.example` is tracked.

On Vercel, add the same three names (`COINGECKO_API_KEY`, `COINGECKO_API_PLAN`, `SOLANA_RPC_URL`) under Project → Settings → Environment Variables, then redeploy.

## How it decides what counts

1. **Only money someone else sent.** A balance increase counts only when the wallet did not sign the transaction. Swaps, claims and the owner's own transfers are left out.
2. **Priced on the day it arrived.** Listed coins use CoinGecko's daily history directly in the chosen currency. Long-tail tokens use the daily candle of their most active Solana pool, converted at that day's rate.
3. **Honest about weak prices.** Every payment gets a tag, and only *Counted* payments are added to the headline total.

| Tag | Meaning |
|---|---|
| Counted | Listed on CoinGecko, or traded in a market deep enough to have absorbed the payment that day |
| Not counted: thin market | Token liquidity under $25,000, or the payment was more than 10% of that day's trading |
| Not counted: no price | No dependable price for that token on or shortly before that day |

The thresholds live in `RULES` in `src/lib/statement.ts`.

## How CoinGecko API is used

The product cannot produce a statement without it.

| Endpoint | Used for |
|---|---|
| `/onchain/networks/solana/tokens/multi/{addresses}` | Identify each token received, whether it is a listed coin, its top pool and liquidity |
| `/coins/{id}/market_chart/range` | Daily price of listed coins in the statement currency (NGN, PHP, EUR and others) |
| `/onchain/networks/solana/pools/{pool}/ohlcv/day` | Daily price and volume for long-tail tokens with no coin listing |

## How Solana is used

- Payment history is read straight from mainnet: the wallet and every token account it owns, under both the Token and Token-2022 programs.
- Amounts come from the pre and post balances recorded for each transaction, so the result does not depend on which program moved the funds.
- The owner signs a free message to prove the wallet is theirs. The server then rebuilds the statement itself and writes its fingerprint to Solana devnet in a memo transaction, built and signed without an SDK.
- The verify page reads that stamp back, checks the owner's signature, and looks up each payment on mainnet again.
- `SOLANA_RPC_URL` must be a **mainnet** URL (payments are real). Only the stamp uses devnet, and needs no setting. `/api/health` tells you which network each URL really points at.

## What works today

| Part | Status |
|---|---|
| Statement engine (payments in, statement out) | Implemented, unit tested |
| Sample statement, end to end in the app | Implemented, checked in a browser at desktop and phone sizes |
| Choosing the period and which payments count, with instant re-total | Implemented, unit tested and checked in a browser |
| Reading a real wallet from Solana mainnet | Implemented, **not yet run against the live network** |
| Counting rules that resist faked income (listed coins only in the headline; round-trip payments excluded) | Implemented, unit tested |
| Stamp on Solana devnet, share link, verify page with tamper test | Implemented; run end to end against a local stand-in network, **not yet run on real devnet** |
| Live CoinGecko calls (token lookup, NGN history, pool candles) | **Verified on the deployed site** via `/api/health` |
| PDF | Print layout only ("Print or save as PDF") |

## Known limits

- Token accounts that were closed later are no longer listed by the network, so payments into them are not found.
- Very active wallets are capped at the 400 most recent transactions in the period; the statement says so when this happens.
- Prices are daily reference prices in UTC, not the exact minute of receipt.
- Prosodos cannot know that a payment was for work. The owner chooses which payments to include, and a statement is evidence of receipts, not a tax or legal document.

## Tests

```bash
npm test          # 57 unit tests
npm run typecheck
```

## Credits

Price and market data by [CoinGecko](https://www.coingecko.com/en/api).

## Sharing a statement

Stamping gives a short link (`/s/<name>`), a scannable square and a "Download PDF" button (a real file built on the server at `/api/pdf/<name>`, so it works on phones and inside wallet apps); the PDF carries both. To make the short link work, a stamped statement is kept in a private Vercel Blob store that only this server reads (`BLOB_READ_WRITE_TOKEN`). Statements that are never stamped are not kept. Without that variable the app falls back to a long link that carries the whole statement inside it.
