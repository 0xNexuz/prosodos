import { buildStatement } from "./statement";
import { SOL_MINT, type Payment, type PriceBook, type PriceQuote, type Statement, type TokenMeta } from "./types";

/**
 * SAMPLE DATA. Every payment, sender, token and price below is invented so the
 * app can be tried without an API key or a real wallet. Nothing here comes
 * from Solana or CoinGecko, and the statement it produces is marked `sample`.
 * It runs through exactly the same statement builder as real data.
 */
const USDC = "sample-usdc";
const BUILD = "sample-project-token";
const DUST = "sample-thin-token";
const SPAM = "sample-airdrop";

const NGN_PER_USD = 1_500;

const metas: Record<string, TokenMeta> = {
  [USDC]: { mint: USDC, symbol: "USDC", name: "USD Coin", coinId: "usd-coin", topPool: null, liquidityUsd: null },
  [SOL_MINT]: { mint: SOL_MINT, symbol: "SOL", name: "Solana", coinId: "solana", topPool: null, liquidityUsd: null },
  [BUILD]: { mint: BUILD, symbol: "BUILD", name: "Sample project token", coinId: null, topPool: "sample-pool-build", liquidityUsd: 410_000 },
  [DUST]: { mint: DUST, symbol: "DUSTY", name: "Sample thin token", coinId: null, topPool: "sample-pool-dusty", liquidityUsd: 3_200 },
};

const usdPrice: Record<string, number> = { [USDC]: 1, [SOL_MINT]: 142, [BUILD]: 0.08, [DUST]: 0.5 };

const book: PriceBook = {
  meta: (mint) => metas[mint],
  quote(mint, day): PriceQuote | null {
    const meta = metas[mint];
    const usd = usdPrice[mint];
    if (!meta || usd == null) return null;
    const pool = !meta.coinId;
    return {
      unitPrice: usd * NGN_PER_USD,
      unitPriceUsd: pool ? usd : null,
      dayVolumeUsd: pool ? (mint === BUILD ? 95_000 : 400) : null,
      source: { kind: pool ? "pool" : "coin", ref: pool ? meta.topPool! : meta.coinId!, day, exactDay: true },
    };
  },
};

const at = (iso: string) => Math.floor(Date.parse(iso) / 1000);
const pay = (n: number, iso: string, mint: string, whole: number, decimals: number, sender: string): Payment => ({
  signature: `sample-transaction-${String(n).padStart(2, "0")}`,
  blockTime: at(iso),
  mint,
  rawAmount: (BigInt(Math.round(whole * 1000)) * 10n ** BigInt(decimals - 3)).toString(),
  decimals,
  sender,
  kind: "received",
});

const A = "Sample client A";
const B = "Sample bounty board";
const C = "Sample DAO treasury";
const D = "Sample second wallet";
const E = "Sample new client";

const payments: Payment[] = [
  pay(1, "2026-06-03T10:12:00Z", USDC, 1200, 6, A),
  pay(2, "2026-06-19T15:40:00Z", SOL_MINT, 2.5, 9, B),
  pay(3, "2026-07-02T09:05:00Z", USDC, 1200, 6, A),
  pay(4, "2026-07-21T18:22:00Z", BUILD, 6000, 6, C),
  pay(5, "2026-08-04T11:30:00Z", USDC, 1200, 6, A),
  pay(6, "2026-08-27T13:02:00Z", DUST, 900, 6, "Sample unknown sender"),
  pay(7, "2026-09-02T08:47:00Z", USDC, 1350, 6, A),
  pay(8, "2026-09-16T20:15:00Z", SPAM, 1000000, 6, "Sample airdrop sender"),
  pay(9, "2026-10-05T10:01:00Z", USDC, 1350, 6, A),
  pay(10, "2026-10-23T16:33:00Z", SOL_MINT, 4, 9, E),
  pay(11, "2026-11-03T09:20:00Z", USDC, 1350, 6, A),
  pay(12, "2026-11-18T14:10:00Z", BUILD, 4500, 6, C),
  // The sample owner also sent money to D, so this one is recognised as their own money coming back.
  pay(13, "2026-11-24T12:00:00Z", USDC, 900, 6, D),
];

export function sampleStatement(excluded: string[] = []): Promise<Statement> {
  return buildStatement({
    wallet: "sample-wallet",
    currency: "NGN",
    period: { from: "2026-06-01", to: "2026-11-30" },
    payments,
    book,
    excluded,
    paidOut: [D],
    newPayers: [E],
    sample: true,
    warnings: ["Sample data: these payments and prices are invented to show how a statement looks."],
  });
}
