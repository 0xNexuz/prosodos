# Prosodos

**Proof of income for people paid onchain.**

Freelancers, bounty winners and DAO contributors are paid in crypto, then asked by a landlord, bank or embassy to prove what they earn. All they have is a wallet screenshot, and screenshots are easy to fake. Prosodos reads the payments a Solana wallet received, values each one at the price on the day it arrived in the owner's own currency, and produces an income statement that another person can check without a wallet or any crypto knowledge.

- **Live:** https://prosodos.vercel.app
- **Demo video (2:30):** https://youtu.be/P2Q0_97bTxU
- **A real stamped statement you can check:** https://prosodos.vercel.app/s/jYeneB7VY9F
- **The same statement with the "try to cheat" button** (shown on samples, hidden on real statements unless the link asks): https://prosodos.vercel.app/verify?s=jYeneB7VY9F&try=1

Built for the Long Tail hackathon (CoinGecko API x Superteam), Consumer Apps with CoinGecko Data track. Everything in this repository was written from 2 December 2026 onward.

## What it looks like

| A statement from a real mainnet wallet | Short link, QR and PDF after stamping |
|---|---|
| ![Income statement](docs/screens/2-statement.jpg) | ![Share panel](docs/screens/3-share.jpg) |

| What the checker sees | The same check after someone edits the total |
|---|---|
| ![Check page: genuine](docs/screens/4-check.jpg) | ![Check page after the total was edited](docs/screens/5-edited.jpg) |

## Try it in one minute, no wallet needed

1. Open https://prosodos.vercel.app and choose **See a sample**.
2. Press **Stamp this sample**. You get a short link, a QR code and a PDF.
3. Open the link, then press **Try to cheat**, which edits the total. The check turns red. (That button is only on samples; real statements do not carry it.)
4. Go back to **Make yours**: the statement is listed under **Your recent statements**, with its link and PDF.

The sample uses invented payments and prices and is labelled as such everywhere. To see real data, paste any Solana wallet address on the **Make yours** page.

## Run it yourself

```bash
npm install
npm run dev          # http://localhost:3000, the sample works with no keys
```

To read real wallets:

```bash
cp .env.example .env.local   # add COINGECKO_API_KEY and a mainnet SOLANA_RPC_URL
npm run dev
```

Never commit a real key. `.env*` files are git-ignored; only `.env.example` is tracked. On Vercel, set the same names under Project, Settings, Environment Variables.

```bash
npm test             # 93 unit tests
npm run typecheck
```

## How it decides what counts

1. **Only money someone else sent.** A balance increase counts only when the wallet did not sign the transaction. Swaps, claims and the owner's own transfers are left out.
2. **Priced when it arrived.** Listed coins use CoinGecko's daily history directly in the chosen currency. Long-tail tokens use their most active Solana pool: the hour the payment arrived for the most recent payments, the day's close for the rest.
3. **A listing is not enough.** A coin must actually have traded that day, in size, for its price to count.
4. **Honest about who paid.** Money from a wallet the owner paid in the period, or from a short-lived wallet the owner funded, is not counted. A payer wallet with a long history is not traced further back. Payments from brand-new wallets and from exchange-like wallets are counted but flagged. The check looks at the 40 biggest payers, one step back; see Known limits.

Every payment gets one tag. Only **Counted** payments are in the headline total.

| Tag | Rule |
|---|---|
| Counted | A coin listed on CoinGecko that traded at least $50,000 that day, where everything received in that coin that day was no more than 10% of its trading |
| Kept separate: smaller token | Not listed, but its Solana pool holds at least $25,000 and everything received in that token that day was no more than 10% of the pool's trading. Shown as a second figure, never in the headline |
| Not counted: thin market | Too little liquidity or trading for the price to be dependable. This includes listed coins that barely traded |
| Not counted: no price | No dependable price on or shortly before that day |
| Not counted: your own money | The sender was paid or funded by this wallet |
| Left out as spam | Worth under 10 US cents. Address-poisoning dust is common on Solana |

Tokens that are not listed and call themselves USDT, USDC or similar, or use look-alike letters, are shown as "Unlisted token". The thresholds live in `RULES` in `src/lib/statement.ts`.

## How CoinGecko API is used

The product cannot produce a statement without it.

| Endpoint | Used for |
|---|---|
| `/onchain/networks/solana/tokens/multi/{addresses}` | Identify each token received, whether it is a listed coin, its deepest pool and its liquidity |
| `/coins/{id}/market_chart/range` | Daily price **and traded volume** of listed coins in the statement currency (naira, pesos, euros and others). The volume decides whether a listed coin's price is dependable |
| `/onchain/networks/solana/pools/{pool}/ohlcv/day` | Daily price and volume for long-tail tokens with no coin listing |
| `/onchain/networks/solana/pools/{pool}/ohlcv/hour` | The price in the hour a long-tail payment arrived, for up to 24 payments per statement |
| `/simple/supported_vs_currencies` | Confirms the chosen currency before any work is done |

Every screen that shows this data, and the PDF, carries "Data by CoinGecko API".

## How Solana is used

- **Payment history from mainnet**, read over JSON-RPC with no SDK: the wallet and every token account it owns, under both the Token and Token-2022 programs. Amounts come from the pre and post balances of each transaction.
- **Payer checks.** Each of the biggest payers' own history is read, to exclude money that came from a wallet the owner funded, and to flag wallets created shortly before paying and exchange-like wallets.
- **Proof of ownership.** The owner signs a message with their wallet (Phantom, Solflare, Backpack). It is a signature only: no transaction and no fee.
- **Public stamp.** The server rebuilds the statement itself and writes its SHA-256 fingerprint to Solana with the Memo program, in a transaction built and signed without an SDK. Prosodos pays the fee.
- **Check page.** Recomputes the fingerprint, the total and every monthly figure from the payments, compares the copy with the one Prosodos stamped, reads the stamp back, checks the owner's signature, and looks up counted payments on mainnet again (the first 40). Any warning on a statement is shown to the checker and printed on the PDF.

Stamps are on **devnet** for this submission and are labelled "Solana test network" everywhere. Payment history is always mainnet. `STAMP_NETWORK=mainnet` switches stamping to mainnet once the stamping wallet is funded. `/api/health` shows which network each URL really points at.

## What works today

| Part | Status | Evidence |
|---|---|---|
| Statements from real mainnet wallets | Verified live | Ordinary wallets with 48 to 396 transactions over 6 to 24 months built in 2 to 7 seconds (4 Dec). Very busy wallets take about 30 seconds and come back partial |
| CoinGecko pricing in local currency | Verified live | `/api/health` probes every endpoint; NGN, GBP and USD statements checked |
| Owner signature, devnet stamp, short link | Verified live | A real wallet was signed for and stamped from a phone on 6 Dec: `/s/jYeneB7VY9F`. Stamped again on 7 Dec on the current build: `/s/e3sEZs6zrcK`, which checks as genuine with one payment flagged as coming from an exchange-like wallet |
| Check page and tamper test | Verified live | `/api/verify?s=jYeneB7VY9F` returns `genuine`; `&edit=1` (total), `&edit=avg` (average month) and `&edit=name` (token name) each return `problem` |
| PDF download | Verified live (file) | `/api/pdf/jYeneB7VY9F` and `/api/pdf/e3sEZs6zrcK` return valid PDFs. The button is on the stamping screen, in Your recent statements, and on the check page when the statement passes |
| Spam, look-alike tokens, self-payments, thin coins, exchange-like payers, edited copies | Unit tested (93 tests) | `npm test` |
| Very busy wallets | Partial by design | Reading stops after 30 seconds. The statement says from which day it could be read, monthly figures cover only that span, and the checker sees the same note |
| Stamp on mainnet | Built, switched off | Needs real SOL in the stamping wallet |
| Your recent statements | Checked in a browser; confirmed by the owner on the live site, 7 Dec | Statements stamped in a browser are remembered on that device (no account) with their link and PDF. Not shared across devices; a "clear this list" button is there for shared devices |

## Known limits

- **A statement proves payments arrived, not why.** A loan, a gift or the owner's own exchange withdrawal looks like a payment. The owner unticks what is not income, exchange-like and new payers are flagged, and the checker is told, but a determined person with old wallets and patience can still dress up their own money as income. Treat a statement as supporting evidence.
- **Payer checks cover the 40 biggest payers and look one step back.** Longer chains of wallets are not followed, a payer wallet with a long history is not traced at all, and a wallet the owner paid before the period started is not recognised.
- **A link proves the statement, not the sender.** The owner's signature shows the owner made the statement. Anyone holding the link can show it, so a checker should receive it from the person directly.
- **The trading test is per day.** A thin listed coin received in small amounts over many days can still count, and many tiny payments can make more months look active. "Lowest month" and the payment list show this to a careful reader.
- **When CoinGecko has no volume for a day**, the trading test cannot be applied; the statement carries a note saying so.
- **Liquidity is today's.** A long-tail token's pool size is read now, not on the day of the payment; its price and trading volume are from the day.
- **Very active wallets may be incomplete** for long periods. The statement says so when this happens.
- **Token accounts that were closed later** are no longer listed by the network, so payments into them are not found.
- **Recent statements live in one browser.** Clearing browser data or switching device loses the list, though every link keeps working.
- **Stamps are on devnet**, which can be reset. Each stamp also carries Prosodos's own signature, which can be checked without the network.
- Not a tax or legal document.

## Sharing a statement

Stamping gives a short link (`/s/<name>`), a QR code and a "Download PDF" button (a real file built on the server at `/api/pdf/<name>`, so it works on phones and inside wallet apps). To make the short link work, a stamped statement is kept in a Vercel Blob store that only this server can open (`BLOB_READ_WRITE_TOKEN`). The short name is random, and anyone who has the link can read that statement, which is the point of sharing it. Statements that are never stamped are not kept.

There are no accounts. The browser that stamped a statement remembers its link (up to 12, under **Your recent statements**), so the owner can copy the link or download the PDF again later. That list never leaves the device. The person checking a statement can also download the PDF from the check page, as long as the statement passes.

Without that variable the app falls back to a long link that carries the whole statement inside it.

## Credits

[Data by CoinGecko API](https://www.coingecko.com/en/api). Payments read from the Solana network.
