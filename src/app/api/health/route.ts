import { NextResponse } from "next/server";
import { storageProbe } from "@/lib/server/store";
import { anchorAddress, anchorBalanceSol, stampNetwork } from "@/lib/server/anchor";
import { checkRate, coinGecko, devnetRpc, failure, mainnetRpc } from "@/lib/server/compute";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// Wrapped SOL: a token every Solana market data source knows.
const USDC = "So11111111111111111111111111111111111111112";

type Probe = { ok: boolean; detail: string };
const probe = async (fn: () => Promise<string>): Promise<Probe> => {
  try {
    return { ok: true, detail: await fn() };
  } catch (e) {
    // Status codes only; never the request, which would include the key.
    const m = e instanceof Error ? e.message : "failed";
    return { ok: false, detail: m.replace(/https?:\/\/\S+/g, "[url]").slice(0, 160) };
  }
};

let last: { at: number; body: unknown } | null = null;

/**
 * Makes one small real call to each service this app depends on and reports
 * what came back. It is how we know the live integrations work, and it shows
 * the exact response shapes the pricing code relies on.
 */
export async function GET(req: Request) {
  try {
    if (last && Date.now() - last.at < 60_000) return NextResponse.json(last.body);
    checkRate(req, "light");
    const day = 86_400;
    const now = Math.floor(Date.now() / 1000);
    let topPool = "";

    // Each Solana network has its own first block, so its hash tells us which network an RPC URL really points at.
    const NETWORKS: Record<string, string> = { "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d": "mainnet", EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG: "devnet", "4uhcVJyU9pJkvQyS88uRDiswHXSCkY3zQawwpjk2NsNY": "testnet" };
    const which = async (rpc: ReturnType<typeof mainnetRpc>, want: string) => {
      const net = NETWORKS[await rpc.call<string>("getGenesisHash", [])] ?? "an unknown network";
      if (net !== want) throw new Error(`this URL points at ${net}, but it must be ${want}`);
      return `${net}, slot ${await rpc.call<number>("getSlot", [])}`;
    };
    const solana = await probe(() => which(mainnetRpc(), "mainnet"));
    const devnet = await probe(() => which(devnetRpc(), "devnet"));
    const stamping = await probe(async () => `${anchorAddress()} holds ${await anchorBalanceSol()} SOL on ${stampNetwork()}`);

    const token = await probe(async () => {
      const r = await coinGecko().get<{ data?: { attributes?: Record<string, unknown>; relationships?: { top_pools?: { data?: { id: string }[] } } }[] }>(`/onchain/networks/solana/tokens/multi/${USDC}`, { include: "top_pools" });
      const t = r.data?.[0];
      topPool = (t?.relationships?.top_pools?.data?.[0]?.id ?? "").replace(/^solana_/, "");
      const a = t?.attributes ?? {};
      if (!t) {
        const shape = r as unknown as Record<string, unknown>;
        const d = shape.data;
        throw new Error(`no token in response; top-level keys: ${Object.keys(shape).join(",") || "none"}; data is ${Array.isArray(d) ? `an array of ${d.length}` : d === null ? "null" : typeof d}${d && !Array.isArray(d) && typeof d === "object" ? ` with keys ${Object.keys(d).join(",")}` : ""}`);
      }
      return `symbol=${String(a.symbol)} coingecko_coin_id=${String(a.coingecko_coin_id)} total_reserve_in_usd=${a.total_reserve_in_usd == null ? "null" : "present"} top_pool=${topPool ? "present" : "missing"}`;
    });
    const single = await probe(async () => {
      const r = await coinGecko().get<{ data?: { attributes?: Record<string, unknown>; relationships?: { top_pools?: { data?: { id: string }[] } } } }>(`/onchain/networks/solana/tokens/${USDC}`, { include: "top_pools" });
      const a = r.data?.attributes ?? {};
      if (!topPool) topPool = (r.data?.relationships?.top_pools?.data?.[0]?.id ?? "").replace(/^solana_/, "");
      if (!r.data?.attributes) throw new Error("no token in response");
      return `symbol=${String(a.symbol)} coingecko_coin_id=${String(a.coingecko_coin_id)} top_pool=${topPool ? "present" : "missing"}`;
    });
    const currencies = await probe(async () => {
      const list = await coinGecko().get<string[]>("/simple/supported_vs_currencies");
      const want = ["ngn", "usd", "eur", "gbp", "php", "myr", "try", "idr", "pkr", "mxn", "ars", "aed", "inr", "brl", "zar", "cad", "aud"];
      const missing = want.filter((c) => !list.includes(c));
      if (missing.length) throw new Error(`not supported by CoinGecko: ${missing.join(", ")}`);
      return `all ${want.length} currencies offered in the form are supported (${list.length} available in total)`;
    });
    const history = await probe(async () => {
      const r = await coinGecko().get<{ prices?: [number, number][] }>("/coins/usd-coin/market_chart/range", { vs_currency: "ngn", from: now - 5 * day, to: now, interval: "daily" });
      const p = r.prices ?? [];
      if (p.length === 0) throw new Error("no prices in response");
      return `${p.length} daily NGN prices; latest 1 USDC = ${Math.round(p[p.length - 1]![1])} NGN`;
    });
    const pool = await probe(async () => {
      if (!topPool) throw new Error("no pool to test with");
      const r = await coinGecko().get<{ data?: { attributes?: { ohlcv_list?: number[][] } } }>(`/onchain/networks/solana/pools/${topPool}/ohlcv/day`, { before_timestamp: now, limit: 5, currency: "usd", token: USDC });
      const c = r.data?.attributes?.ohlcv_list ?? [];
      if (c.length === 0) throw new Error("no candles in response");
      return `${c.length} daily candles; latest close ${Number(c[0]![4]).toFixed(4)} USD, volume ${Math.round(Number(c[0]![5]))} USD`;
    });

    const storage = await probe(storageProbe);
    const body = { checkedAt: new Date().toISOString(), solana, devnet, stamping, storage, coingecko: { token, single, currencies, history, pool } };
    last = { at: Date.now(), body };
    return NextResponse.json(body);
  } catch (err) {
    const f = failure(err, "health");
    return NextResponse.json({ error: f.message }, { status: f.status });
  }
}
