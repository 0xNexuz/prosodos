/** Wrapped SOL mint; also used here as the identifier for native SOL. */
export const SOL_MINT = "So11111111111111111111111111111111111111112";

/** One balance increase for the wallet inside one confirmed transaction. */
export interface Payment {
  signature: string;
  /** Unix seconds, from the block. */
  blockTime: number;
  mint: string;
  /** Raw integer amount as a string (no decimals applied). */
  rawAmount: string;
  decimals: number;
  /** Account whose balance of the same asset fell the most, if any. */
  sender: string | null;
  /**
   * "received": the wallet did not sign the transaction, so someone else sent it.
   * "self": the wallet signed it (swap, claim, own transfer). Not income by default.
   */
  kind: "received" | "self";
}

/**
 * solid:    a coin listed on CoinGecko. The only tier added to the headline total.
 * market:   an unlisted token that traded well enough that day. Shown as its own figure.
 * thin:     an unlisted token too illiquid to trust.
 * unpriced: no dependable price.
 */
export type Confidence = "solid" | "market" | "thin" | "unpriced";

export interface TokenMeta {
  mint: string;
  symbol: string;
  name: string;
  /** CoinGecko coin id when the token is a listed coin, else null (long tail). */
  coinId: string | null;
  /** Most liquid pool address on Solana, when one exists. */
  topPool: string | null;
  /** Current USD liquidity of this token across its pools, when known. */
  liquidityUsd: number | null;
}

export interface PriceQuote {
  /** Price of one whole token in the statement currency. */
  unitPrice: number;
  /** Price of one whole token in USD, when the source is a DEX pool. */
  unitPriceUsd: number | null;
  /** USD traded that day: in the source pool for a long-tail token, across all markets for a listed coin. */
  dayVolumeUsd: number | null;
  source: {
    kind: "coin" | "pool";
    /** CoinGecko coin id, or pool address. */
    ref: string;
    /** UTC day (YYYY-MM-DD) the price belongs to. */
    day: string;
    /** False when the receipt day had no data and an earlier day was used. */
    exactDay: boolean;
    /** Set when a long-tail token was priced from the hour it arrived (ISO hour, UTC). */
    at?: string;
  };
}

/** Everything the statement builder needs to know about prices. */
export interface PriceBook {
  meta(mint: string): TokenMeta | undefined;
  /** `at` is the unix second the payment arrived, used to price long-tail tokens by the hour. */
  quote(mint: string, day: string, at?: number): PriceQuote | null;
  /** How much of the statement currency one US dollar bought that day, when known. */
  usdRate?(day: string): number | null;
}

export interface StatementLine {
  /** `${signature}:${mint}` */
  id: string;
  signature: string;
  /** ISO timestamp of receipt. */
  receivedAt: string;
  mint: string;
  symbol: string;
  /** Decimal token amount as a string. */
  amount: string;
  sender: string | null;
  unitPrice: number | null;
  /** Value in minor units of the statement currency (cents, kobo). */
  valueMinor: number | null;
  confidence: Confidence;
  /** Plain-language reason for the confidence tag. */
  note: string;
  source: PriceQuote["source"] | null;
  /** False when the user chose to leave this payment out. */
  included: boolean;
  /** True when this sender was paid or funded by the wallet itself, directly or through a wallet it paid. Never counted. */
  selfLinked: boolean;
  /** True when the payment was worth under 10 US cents. Usually spam, so it is never counted. */
  dust: boolean;
  /** True when the sender is a very busy wallet, such as an exchange. Counted, but the reader is told. */
  payerBusy?: boolean;
  /** True when the sender's wallet was first used less than 30 days before it paid. Counted, but pointed out. */
  payerNew: boolean;
}

export interface MonthTotal {
  /** YYYY-MM */
  month: string;
  verifiedMinor: number;
  payments: number;
}

export interface Statement {
  /** 2 since 7 Dec 2026: the fingerprint also covers the monthly summary, token names, notes and warnings. */
  version: 1 | 2;
  sample: boolean;
  wallet: string;
  currency: string;
  /** Inclusive UTC days. */
  period: { from: string; to: string };
  /** Set when a very active wallet could only be read from a later day than the period start. Monthly figures use this day. */
  covered?: { from: string };
  lines: StatementLine[];
  totals: {
    /** Sum of included lines paid in CoinGecko-listed coins. This is the headline number. */
    verifiedMinor: number;
    /** Sum of included lines paid in unlisted but tradable tokens. Shown beside the headline, never added in. */
    marketMinor: number;
    /** Payments left out because the wallet also paid that sender. */
    linkedCount: number;
    /** Transfers under 10 US cents, left out as spam. */
    dustCount: number;
    /** How much of the headline came from recently created payer wallets. */
    newPayerMinor: number;
    /** Counted money that came from very busy wallets such as exchanges. Present only when above zero. */
    busyPayerMinor?: number;
    /** Sum of included lines priced from thin markets. Shown, never added in. */
    thinMinor: number;
    unpricedCount: number;
  };
  months: MonthTotal[];
  stability: {
    monthsInPeriod: number;
    monthsWithIncome: number;
    averageMonthMinor: number;
    lowestMonthMinor: number;
    repeatPayers: { sender: string; months: number }[];
  };
  warnings: string[];
  /** SHA-256 of the canonical statement body, hex. */
  fingerprint: string;
}
