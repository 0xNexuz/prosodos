import { canonicalJson, sha256Hex } from "./fingerprint";
import { dayKey } from "./pricing";
import type { Confidence, MonthTotal, Payment, PriceBook, PriceQuote, Statement, StatementLine, TokenMeta } from "./types";

/**
 * Published thresholds. A long-tail payment counts towards the verified total
 * only if the market could plausibly have absorbed it.
 */
export const RULES = {
  /** Below this current liquidity (USD) a long-tail token is "thin". */
  minLiquidityUsd: 25_000,
  /** A payment worth more than this share of the pool's volume that day is "thin". */
  maxShareOfDayVolume: 0.1,
  /** A listed coin must trade at least this much (USD) on the day, or its reference price is not dependable. */
  minListedVolumeUsd: 50_000,
  /** A transfer worth less than this (USD) is spam dust and is never counted. */
  dustUsd: 0.1,
} as const;

export function formatAmount(raw: string, decimals: number): string {
  const n = BigInt(raw);
  if (decimals === 0) return n.toString();
  const base = 10n ** BigInt(decimals);
  const frac = (n % base).toString().padStart(decimals, "0").replace(/0+$/, "");
  return frac ? `${n / base}.${frac}` : (n / base).toString();
}

const WELL_KNOWN = new Set(["SOL", "USDC", "USDT", "PYUSD", "USDS", "BTC", "ETH", "JUP", "BONK"]);

/**
 * A token can call itself anything, including "USDT" spelled with look-alike
 * letters. Only a CoinGecko-listed coin keeps its own symbol untouched.
 */
export function safeSymbol(meta: TokenMeta | undefined): string {
  if (!meta) return "Unknown token";
  if (meta.coinId) return meta.symbol;
  const plain = /^[A-Za-z0-9 .$_-]{1,16}$/.test(meta.symbol);
  if (!plain) return "Unlisted token (misleading name)";
  if (WELL_KNOWN.has(meta.symbol.toUpperCase())) return `Unlisted token (not the real ${meta.symbol.toUpperCase()})`;
  return meta.symbol;
}

export function classify(meta: TokenMeta | undefined, quote: PriceQuote | null, valueUsd: number | null): { confidence: Confidence; note: string } {
  if (!meta || !quote) return { confidence: "unpriced", note: "No reliable market price was found for this token on that day." };
  const dated = quote.source.exactDay ? "" : ` Priced from ${quote.source.day}, the closest earlier day with data.`;
  if (quote.source.kind === "coin") {
    // A listing alone is not enough: the coin must actually have traded that day, in size.
    if (quote.dayVolumeUsd != null && quote.dayVolumeUsd < RULES.minListedVolumeUsd) {
      return { confidence: "thin", note: `Listed on CoinGecko, but almost none of it traded that day, so its price is not dependable.${dated}` };
    }
    if (quote.dayVolumeUsd != null && valueUsd != null && valueUsd > quote.dayVolumeUsd * RULES.maxShareOfDayVolume) {
      return { confidence: "thin", note: `Listed on CoinGecko, but this payment was large compared with what traded that day, so it could not have been sold near this price.${dated}` };
    }
    return { confidence: "solid", note: `Listed on CoinGecko; daily reference price.${dated}` };
  }
  if (meta.liquidityUsd == null || meta.liquidityUsd < RULES.minLiquidityUsd) {
    return { confidence: "thin", note: `Very little money is available to trade this token, so its price is not dependable.${dated}` };
  }
  if (valueUsd != null && (quote.dayVolumeUsd == null || valueUsd > quote.dayVolumeUsd * RULES.maxShareOfDayVolume)) {
    return { confidence: "thin", note: `This payment was large compared with what traded that day, so it could not have been sold near this price.${dated}` };
  }
  const when = quote.source.at ? "in the hour it arrived" : "that day";
  return { confidence: "market", note: `Not a listed coin. Priced from its most active Solana market ${when} and kept as a separate figure.${dated}` };
}

function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let y = Number(from.slice(0, 4));
  let m = Number(from.slice(5, 7));
  const endY = Number(to.slice(0, 4));
  const endM = Number(to.slice(5, 7));
  while (y < endY || (y === endY && m <= endM)) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    if (++m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}

export interface BuildInput {
  wallet: string;
  currency: string;
  /** Inclusive UTC days, YYYY-MM-DD. */
  period: { from: string; to: string };
  payments: Payment[];
  book: PriceBook;
  /** Line ids the user chose to leave out. */
  excluded?: string[];
  /** Senders this wallet paid or funded, directly or through a wallet it paid. Payments from them are not counted. */
  paidOut?: string[];
  /** Senders whose wallet was created shortly before paying. */
  newPayers?: string[];
  /** Senders that are very busy wallets, such as exchanges. */
  busyPayers?: string[];
  /** First day that was actually read, when a very active wallet could not be read in full. */
  coveredFrom?: string;
  warnings?: string[];
  sample?: boolean;
}

/** The part of a statement that the fingerprint covers. */
export function statementBody(s: Omit<Statement, "fingerprint">) {
  // Version 2 covers everything a reader is shown. Version 1 statements keep their original fingerprint.
  const full = s.version >= 2;
  return {
    version: s.version,
    sample: s.sample,
    wallet: s.wallet,
    currency: s.currency,
    period: s.period,
    totals: s.totals,
    ...(full ? { months: s.months, stability: s.stability, warnings: s.warnings, ...(s.covered ? { covered: s.covered } : {}) } : {}),
    lines: s.lines.map((l) => ({
      id: l.id,
      receivedAt: l.receivedAt,
      mint: l.mint,
      amount: l.amount,
      sender: l.sender,
      unitPrice: l.unitPrice,
      valueMinor: l.valueMinor,
      confidence: l.confidence,
      source: l.source,
      included: l.included,
      selfLinked: l.selfLinked,
      dust: l.dust,
      payerNew: l.payerNew,
      ...(l.payerBusy ? { payerBusy: true } : {}),
      ...(full ? { signature: l.signature, symbol: l.symbol, note: l.note } : {}),
    })),
  };
}

export async function fingerprintOf(s: Omit<Statement, "fingerprint">): Promise<string> {
  return sha256Hex(canonicalJson(statementBody(s)));
}

/**
 * Does this copy of a statement hold together? Three questions, in order:
 * its fingerprint, its sums (total and every monthly figure, recomputed from
 * the payments), and, when Prosodos kept the stamped copy, whether this is
 * that copy and not an edited one.
 */
export async function checkDocument(s: Statement, stamped: Statement | null): Promise<{ ok: boolean; detail: string; fingerprint: string }> {
  const { fingerprint: claimed, ...rest } = s;
  const fingerprint = await fingerprintOf(rest);
  if (fingerprint !== claimed) return { ok: false, fingerprint, detail: "The figures do not match the statement's fingerprint. Something was changed after it was made." };
  const sums = summarize(s.lines, s.period, s.covered?.from);
  if (JSON.stringify(sums.totals) !== JSON.stringify(s.totals)) return { ok: false, fingerprint, detail: "The total does not equal the sum of the payments listed." };
  if (canonicalJson(sums.months) !== canonicalJson(s.months ?? []) || canonicalJson(sums.stability) !== canonicalJson(s.stability ?? {})) {
    return { ok: false, fingerprint, detail: "The monthly figures shown do not match the payments listed. Something was changed after the statement was made." };
  }
  // A statement made before version 2 has names and warnings outside its fingerprint, so only the kept copy can vouch for them.
  if (!stamped && (s.version ?? 1) < 2) return { ok: false, fingerprint, detail: "This older statement can only be checked through its original short link, where Prosodos compares it with the copy it stamped." };
  if (stamped && canonicalJson(stamped) !== canonicalJson(s)) return { ok: false, fingerprint, detail: "This is not the copy Prosodos stamped. Something shown here, such as a name or a warning, was changed." };
  return { ok: true, fingerprint, detail: "The figures are exactly as they were when the statement was made, and the total and monthly figures add up." };
}

/** Totals, months and stability, derived only from the lines and the period. */
export function summarize(lines: StatementLine[], period: Statement["period"], coveredFrom?: string): Pick<Statement, "totals" | "months" | "stability"> {
  const live = lines.filter((l) => l.included && !l.selfLinked && !l.dust);
  const sum = (ls: StatementLine[]) => ls.reduce((t, l) => t + (l.valueMinor ?? 0), 0);
  const counted = live.filter((l) => l.confidence === "solid" && l.valueMinor != null);
  const verifiedMinor = sum(counted);
  const marketMinor = sum(live.filter((l) => l.confidence === "market"));
  const thinMinor = sum(live.filter((l) => l.confidence === "thin"));
  const unpricedCount = live.filter((l) => l.confidence === "unpriced").length;
  // Counted whether or not the owner unticked them, so a reader always sees how much looked like the owner's own money.
  const linkedCount = lines.filter((l) => l.selfLinked && !l.dust).length;
  const dustCount = lines.filter((l) => l.dust).length;

  const byMonth = new Map<string, MonthTotal>(monthsBetween(coveredFrom && coveredFrom > period.from ? coveredFrom : period.from, period.to).map((m) => [m, { month: m, verifiedMinor: 0, payments: 0 }]));
  const payerMonths = new Map<string, Set<string>>();
  for (const l of counted) {
    const month = l.receivedAt.slice(0, 7);
    const mt = byMonth.get(month);
    if (!mt) continue;
    mt.verifiedMinor += l.valueMinor ?? 0;
    mt.payments += 1;
    // A very busy wallet, such as an exchange, is not a "regular payer": it could be the owner's own withdrawal.
    if (l.sender && !l.payerBusy) {
      if (!payerMonths.has(l.sender)) payerMonths.set(l.sender, new Set());
      payerMonths.get(l.sender)!.add(month);
    }
  }
  const months = [...byMonth.values()];
  const busyPayerMinor = sum(counted.filter((l) => l.payerBusy));

  return {
    totals: { verifiedMinor, marketMinor, thinMinor, unpricedCount, linkedCount, dustCount, newPayerMinor: sum(counted.filter((l) => l.payerNew)), ...(busyPayerMinor > 0 ? { busyPayerMinor } : {}) },
    months,
    stability: {
      monthsInPeriod: months.length,
      monthsWithIncome: months.filter((m) => m.verifiedMinor > 0).length,
      averageMonthMinor: months.length ? Math.round(verifiedMinor / months.length) : 0,
      lowestMonthMinor: months.length ? Math.min(...months.map((m) => m.verifiedMinor)) : 0,
      repeatPayers: [...payerMonths.entries()]
        .filter(([, set]) => set.size >= 2)
        .map(([sender, set]) => ({ sender, months: set.size }))
        .sort((a, b) => b.months - a.months || a.sender.localeCompare(b.sender)),
    },
  };
}

/** Turn payments and prices into a statement. */
export async function buildStatement(input: BuildInput): Promise<Statement> {
  const excluded = new Set(input.excluded ?? []);
  const paidOut = new Set(input.paidOut ?? []);
  const newPayers = new Set(input.newPayers ?? []);
  const busyPayers = new Set(input.busyPayers ?? []);
  const lines: StatementLine[] = [];

  // First pass: what each payment is worth, and how much of each token arrived on each day.
  const priced = [];
  const dayTotalUsd = new Map<string, number>();
  for (const p of input.payments) {
    // Only money someone else sent. Swaps and the owner's own moves are not income.
    if (p.kind !== "received") continue;
    const day = dayKey(p.blockTime);
    if (day < input.period.from || day > input.period.to) continue;

    const meta = input.book.meta(p.mint);
    const quote = input.book.quote(p.mint, day, p.blockTime);
    const amount = formatAmount(p.rawAmount, p.decimals);
    const amountNum = Number(amount);
    const value = quote ? amountNum * quote.unitPrice : null;
    const valueUsd = quote?.unitPriceUsd != null ? amountNum * quote.unitPriceUsd : null;
    const rate = input.book.usdRate?.(quote?.source.day ?? day) ?? null;
    const worthUsd = valueUsd ?? (value != null && rate ? value / rate : null);
    const key = `${p.mint}|${quote?.source.day ?? day}`;
    if (worthUsd != null) dayTotalUsd.set(key, (dayTotalUsd.get(key) ?? 0) + worthUsd);
    priced.push({ p, meta, quote, amount, value, worthUsd, key });
  }

  for (const { p, meta, quote, amount, value, worthUsd, key } of priced) {
    // The share-of-trading test uses everything received in that token that day, so splitting a payment does not get round it.
    const { confidence, note } = classify(meta, quote, worthUsd == null ? null : (dayTotalUsd.get(key) ?? worthUsd));
    const dust = worthUsd != null && worthUsd < RULES.dustUsd;
    const id = `${p.signature}:${p.mint}`;

    lines.push({
      id,
      signature: p.signature,
      receivedAt: new Date(p.blockTime * 1000).toISOString(),
      mint: p.mint,
      symbol: safeSymbol(meta),
      amount,
      sender: p.sender,
      unitPrice: quote?.unitPrice ?? null,
      valueMinor: value == null ? null : Math.round(value * 100),
      confidence,
      note,
      source: quote?.source ?? null,
      included: !excluded.has(id),
      selfLinked: p.sender != null && paidOut.has(p.sender),
      dust,
      payerNew: p.sender != null && newPayers.has(p.sender),
      ...(p.sender != null && busyPayers.has(p.sender) ? { payerBusy: true } : {}),
    });
  }

  lines.sort((a, b) => a.receivedAt.localeCompare(b.receivedAt) || a.id.localeCompare(b.id));

  // The trading test needs the day's volume. When CoinGecko had none, say so rather than pass silently.
  const unchecked = input.sample ? 0 : priced.filter((x) => x.quote?.source.kind === "coin" && x.quote.dayVolumeUsd == null && x.value != null && (x.worthUsd == null || x.worthUsd >= RULES.dustUsd)).length;
  const warnings = [...(input.warnings ?? [])];
  if (unchecked > 0) warnings.push(`For ${unchecked} ${unchecked === 1 ? "payment" : "payments"} the day's trading volume was not available, so the test for thinly traded coins could not be applied to ${unchecked === 1 ? "it" : "them"}.`);

  const draft: Omit<Statement, "fingerprint"> = {
    version: 2,
    sample: input.sample ?? false,
    wallet: input.wallet,
    currency: input.currency.toUpperCase(),
    period: input.period,
    lines,
    ...(input.coveredFrom && input.coveredFrom > input.period.from ? { covered: { from: input.coveredFrom } } : {}),
    ...summarize(lines, input.period, input.coveredFrom),
    warnings,
  };
  return { ...draft, fingerprint: await fingerprintOf(draft) };
}

/**
 * Re-derive a statement after the owner changes which payments to include.
 * Needs no network: it gives exactly what `buildStatement` would with the same
 * exclusions, so it can run in the browser as the owner ticks boxes.
 */
export async function withExclusions(statement: Statement, excludedIds: Iterable<string>): Promise<Statement> {
  const excluded = new Set(excludedIds);
  const lines = statement.lines.map((l) => ({ ...l, included: !excluded.has(l.id) }));
  const { fingerprint: _old, ...rest } = statement;
  const draft: Omit<Statement, "fingerprint"> = { ...rest, lines, ...summarize(lines, statement.period, statement.covered?.from) };
  return { ...draft, fingerprint: await fingerprintOf(draft) };
}
