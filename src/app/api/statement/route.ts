import { NextResponse } from "next/server";
import { isSolanaAddress } from "@/lib/base58";
import { CoinGecko } from "@/lib/coingecko/client";
import { buildPriceBook } from "@/lib/pricing";
import { RateLimiter } from "@/lib/ratelimit";
import { sampleStatement } from "@/lib/sample";
import { collectIncoming } from "@/lib/solana/incoming";
import { SolanaRpc } from "@/lib/solana/rpc";
import { buildStatement } from "@/lib/statement";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_PERIOD_DAYS = 366;

const bad = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

/** Real-wallet lookups cost many upstream calls, so each visitor gets a few per minute. */
const limiter = new RateLimiter(5, 60_000);

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const excluded = (q.get("exclude") ?? "").split(",").filter(Boolean).slice(0, 500);

  if (q.get("sample") === "1") return NextResponse.json(await sampleStatement(excluded));

  const wallet = (q.get("wallet") ?? "").trim();
  if (!isSolanaAddress(wallet)) return bad("That does not look like a Solana wallet address.");

  const currency = (q.get("currency") ?? "usd").trim().toLowerCase();
  if (!/^[a-z]{3,4}$/.test(currency)) return bad("Choose a currency such as USD or NGN.");

  const today = new Date().toISOString().slice(0, 10);
  const to = q.get("to") ?? today;
  const from = q.get("from") ?? new Date(Date.parse(`${to}T00:00:00Z`) - 182 * 86_400_000).toISOString().slice(0, 10);
  if (!DAY_RE.test(from) || !DAY_RE.test(to)) return bad("Dates must look like 2026-06-01.");
  const fromTs = Date.parse(`${from}T00:00:00Z`) / 1000;
  const toTs = Date.parse(`${to}T23:59:59Z`) / 1000;
  if (!Number.isFinite(fromTs) || !Number.isFinite(toTs) || fromTs > toTs) return bad("The start date must be before the end date.");
  if ((toTs - fromTs) / 86_400 > MAX_PERIOD_DAYS) return bad("Choose a period of one year or less.");

  const apiKey = process.env.COINGECKO_API_KEY;
  if (!apiKey) return bad("This server has no CoinGecko key set up yet. Try the sample statement instead.", 503);

  const visitor = (req.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || "unknown";
  if (!limiter.allow(visitor)) return bad("That is a lot of statements in a short time. Please wait a minute and try again.", 429);

  try {
    const rpc = new SolanaRpc(process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com");
    const collected = await collectIncoming(rpc, wallet, fromTs, toTs);
    const received = collected.payments.filter((p) => p.kind === "received");

    const cg = new CoinGecko({ apiKey, plan: process.env.COINGECKO_API_PLAN === "demo" ? "demo" : "pro" });
    const { book, warnings } = await buildPriceBook(cg, received.map((p) => p.mint), fromTs, toTs, currency);
    if (collected.truncated) warnings.push("This wallet is very active, so only its most recent activity in the period was read. Choose a shorter period for a complete statement.");

    const statement = await buildStatement({ wallet, currency, period: { from, to }, payments: received, book, excluded, warnings });
    return NextResponse.json(statement);
  } catch (err) {
    // Never echo upstream details that could include request URLs or keys.
    console.error("statement failed:", err instanceof Error ? err.message : "unknown error");
    return bad("We could not read this wallet right now. Please try again in a minute.", 502);
  }
}
