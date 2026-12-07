import { isSolanaAddress } from "../base58";
import { CoinGecko } from "../coingecko/client";
import { buildPriceBook, dayKey } from "../pricing";
import { RateLimiter } from "../ratelimit";
import { sampleStatement } from "../sample";
import { collectIncoming } from "../solana/incoming";
import { judgePayers, profilePayers } from "../solana/payers";
import { SolanaRpc } from "../solana/rpc";
import { buildStatement } from "../statement";
import type { Statement } from "../types";

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_PERIOD_DAYS = 731;

export class UserError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

export interface StatementQuery {
  wallet: string;
  currency: string;
  from: string;
  to: string;
}

/** Validate and normalise what a visitor asked for. Throws a UserError with a plain message. */
export function parseQuery(q: { wallet?: string | null; currency?: string | null; from?: string | null; to?: string | null }): StatementQuery {
  const wallet = (q.wallet ?? "").trim();
  if (!isSolanaAddress(wallet)) throw new UserError("That does not look like a Solana wallet address.");
  const currency = (q.currency ?? "usd").trim().toLowerCase();
  if (!/^[a-z]{3,4}$/.test(currency)) throw new UserError("Choose a currency such as USD or NGN.");
  const to = q.to ?? new Date().toISOString().slice(0, 10);
  const from = q.from ?? new Date(Date.parse(`${to}T00:00:00Z`) - 182 * 86_400_000).toISOString().slice(0, 10);
  if (!DAY_RE.test(from) || !DAY_RE.test(to)) throw new UserError("Dates must look like 2026-06-01.");
  const fromTs = Date.parse(`${from}T00:00:00Z`) / 1000;
  const toTs = Date.parse(`${to}T23:59:59Z`) / 1000;
  if (!Number.isFinite(fromTs) || !Number.isFinite(toTs) || fromTs > toTs) throw new UserError("The start date must be before the end date.");
  if ((toTs - fromTs) / 86_400 > MAX_PERIOD_DAYS) throw new UserError("Choose a period of two years or less.");
  return { wallet, currency, from, to };
}

export const mainnetRpc = () => new SolanaRpc(process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com");
export const devnetRpc = () => new SolanaRpc(process.env.SOLANA_DEVNET_RPC_URL || "https://api.devnet.solana.com");

export function coinGecko(): CoinGecko {
  const apiKey = process.env.COINGECKO_API_KEY;
  if (!apiKey) throw new UserError("This server has no CoinGecko key set up yet. Try the sample statement instead.", 503);
  return new CoinGecko({ apiKey, plan: process.env.COINGECKO_API_PLAN === "demo" ? "demo" : "pro" });
}

let supported: { at: number; list: Set<string> } | null = null;
/** Refuse a currency CoinGecko has no prices in, with a plain message, before any work is done. */
async function assertCurrency(cg: CoinGecko, currency: string): Promise<void> {
  if (!supported || Date.now() - supported.at > 6 * 3_600_000) {
    try {
      supported = { at: Date.now(), list: new Set(await cg.get<string[]>("/simple/supported_vs_currencies")) };
    } catch {
      return; // If the list cannot be read, carry on and let pricing report any gap.
    }
  }
  if (supported.list.size > 0 && !supported.list.has(currency)) throw new UserError(`Prices are not available in ${currency.toUpperCase()} yet. Please choose another currency.`);
}

/**
 * Per-visitor limits (best effort, per running instance). Building or stamping a
 * statement costs many upstream calls, so it gets a small allowance. Checking a
 * shared statement is cheap and must stay easy for the person doing the checking.
 */
const limiters = { heavy: new RateLimiter(5, 60_000), light: new RateLimiter(40, 60_000) };
export function checkRate(req: Request, cost: keyof typeof limiters = "heavy"): void {
  const visitor = (req.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || "unknown";
  if (!limiters[cost].allow(visitor)) throw new UserError("That is a lot of requests in a short time. Please wait a minute and try again.", 429);
}

/**
 * Short-lived memory of finished statements (all payments included). It makes
 * ticking boxes, stamping and re-opening cheap, and keeps the figures the
 * owner saw identical to the figures that get stamped a moment later.
 */
const CACHE_MS = 10 * 60_000;
const cache = new Map<string, { at: number; statement: Statement }>();

/** How long each stage of the last build took, for the Server-Timing header. Not part of the statement. */
export interface Work {
  cache: "hit" | "miss";
  chainMs: number;
  pricesMs: number;
  payersMs: number;
  transactions: number;
  payments: number;
  tokens: number;
  payers: number;
}
const work = new WeakMap<Statement, Work>();
export const workOf = (s: Statement): Work | undefined => work.get(s);

/** The authoritative statement for a wallet, computed on the server from Solana and CoinGecko. */
export async function computeStatement(q: StatementQuery): Promise<Statement> {
  const key = `${q.wallet}|${q.currency}|${q.from}|${q.to}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) {
    const w = work.get(hit.statement);
    if (w) work.set(hit.statement, { ...w, cache: "hit" });
    return hit.statement;
  }

  const cg = coinGecko();
  await assertCurrency(cg, q.currency);
  const fromTs = Date.parse(`${q.from}T00:00:00Z`) / 1000;
  const toTs = Date.parse(`${q.to}T23:59:59Z`) / 1000;
  const t0 = Date.now();
  // One request has 60 seconds. Reading the chain may use the first 30, so there is always time left to price and answer.
  const collected = await collectIncoming(mainnetRpc(), q.wallet, fromTs, toTs, { deadline: t0 + 30_000 });
  const t1 = Date.now();
  const received = collected.payments.filter((p) => p.kind === "received");
  const { book, warnings } = await buildPriceBook(cg, received.map((p) => p.mint), fromTs, toTs, q.currency, received.map((p) => ({ mint: p.mint, at: p.blockTime })));
  const t2 = Date.now();
  if (collected.skippedAccounts > 0) warnings.push("This wallet has more token accounts or history than could be read in time, so some payments may be missing. Choose a shorter period for a complete statement.");
  if (collected.failedTransactions > 0) warnings.push(`${collected.failedTransactions} ${collected.failedTransactions === 1 ? "transaction" : "transactions"} could not be read from Solana just now and ${collected.failedTransactions === 1 ? "is" : "are"} missing from this statement.`);
  const coveredFrom = collected.oldestRead != null && dayKey(collected.oldestRead) > q.from ? dayKey(collected.oldestRead) : undefined;
  if (collected.truncated) warnings.push(coveredFrom ? `This wallet is very active. Only its activity from ${coveredFrom} could be read, so the figures below cover ${coveredFrom} to ${q.to}. Choose a shorter period for a complete statement.` : "This wallet is very active, so only its most recent activity in the period was read. Choose a shorter period for a complete statement.");

  // Who is paying? Biggest payers first, so the check covers the most money.
  // A first pass with no payer knowledge tells us what each sender's payments are worth, and which are spam dust.
  const period = { from: q.from, to: q.to };
  const first = await buildStatement({ wallet: q.wallet, currency: q.currency, period, payments: received, book, coveredFrom });
  const firstPaid = new Map<string, number>();
  const volume = new Map<string, number>();
  for (const l of first.lines) {
    if (!l.sender || l.dust) continue;
    const at = Date.parse(l.receivedAt) / 1000;
    firstPaid.set(l.sender, Math.min(firstPaid.get(l.sender) ?? Infinity, at));
    volume.set(l.sender, (volume.get(l.sender) ?? 0) + (l.valueMinor ?? 0));
  }
  const payers = [...firstPaid.keys()].sort((a, b) => (volume.get(b) ?? 0) - (volume.get(a) ?? 0) || a.localeCompare(b));
  const { profiles, skipped } = await profilePayers(mainnetRpc(), payers, { max: 40, workers: 8, deadline: t0 + 44_000 });
  const judged = judgePayers(profiles, firstPaid, new Set([q.wallet, ...collected.paidOut]));
  const linked = new Set([...collected.paidOut, ...judged.linked]);
  const newPayers = judged.newPayers;
  if (skipped > 0) warnings.push(`The ${payers.length - skipped} biggest of ${payers.length} payer wallets were looked into. Payments from the rest are shown without a payer check.`);

  const statement = await buildStatement({ wallet: q.wallet, currency: q.currency, period, payments: received, book, paidOut: [...linked], newPayers, busyPayers: judged.busyPayers, warnings, coveredFrom });
  work.set(statement, { cache: "miss", chainMs: t1 - t0, pricesMs: t2 - t1, payersMs: Date.now() - t2, transactions: collected.transactions, payments: received.length, tokens: new Set(received.map((p) => p.mint)).size, payers: payers.length });
  cache.set(key, { at: Date.now(), statement });
  if (cache.size > 200) cache.delete(cache.keys().next().value!);
  return statement;
}

export { sampleStatement };

/** Turn any failure into a safe response. Upstream details are logged, never returned. */
export function failure(err: unknown, where: string): { message: string; status: number } {
  if (err instanceof UserError) return { message: err.message, status: err.status };
  console.error(`${where} failed:`, err instanceof Error ? err.message : "unknown error");
  return { message: "We could not finish that right now. Please try again in a minute.", status: 502 };
}
