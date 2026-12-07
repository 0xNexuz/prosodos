import { describe, expect, it } from "vitest";
import { CoinGecko } from "@/lib/coingecko/client";
import { buildPriceBook, dayKey, lookup } from "@/lib/pricing";
import { SOL_MINT } from "@/lib/types";

const ts = (iso: string) => Math.floor(Date.parse(iso) / 1000);
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** Fake CoinGecko: routes by path, records every request. */
function fakeCoinGecko(routes: Record<string, (url: URL) => Response>) {
  const calls: { url: URL; headers: Record<string, string> }[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    calls.push({ url, headers: (init?.headers ?? {}) as Record<string, string> });
    const key = Object.keys(routes).find((k) => url.pathname.includes(k));
    return key ? routes[key]!(url) : json({}, 404);
  }) as typeof fetch;
  return { cg: new CoinGecko({ apiKey: "test-key", plan: "pro", fetchImpl }), calls };
}

const LONGTAIL = "LongTailMint";
const multi = () =>
  json({
    data: [
      { attributes: { address: "UsdcMint", name: "USD Coin", symbol: "USDC", coingecko_coin_id: "usd-coin", total_reserve_in_usd: "900000000" }, relationships: { top_pools: { data: [{ id: "solana_PoolU" }] } } },
      { attributes: { address: LONGTAIL, name: "Tail", symbol: "TAIL", coingecko_coin_id: null, total_reserve_in_usd: "64000.5" }, relationships: { top_pools: { data: [{ id: "solana_PoolT" }] } } },
    ],
  });

const chart = (url: URL) => {
  const vs = url.searchParams.get("vs_currency");
  const coin = url.pathname.split("/")[4];
  const day = Date.parse("2026-11-03T00:00:00Z");
  const price = coin === "usd-coin" ? 1500 : vs === "ngn" ? 150_000_000 : 100_000;
  return json({ prices: [[day, price]] });
};

describe("buildPriceBook", () => {
  it("prices a listed coin directly in the statement currency", async () => {
    const { cg, calls } = fakeCoinGecko({ "/tokens/multi/": multi, "/market_chart/range": chart, "/ohlcv/day": () => json({ data: { attributes: { ohlcv_list: [] } } }) });
    const { book } = await buildPriceBook(cg, ["UsdcMint"], ts("2026-11-01T00:00:00Z"), ts("2026-11-30T00:00:00Z"), "NGN");
    const q = book.quote("UsdcMint", "2026-11-03");
    expect(q).toMatchObject({ unitPrice: 1500, unitPriceUsd: null, source: { kind: "coin", ref: "usd-coin", day: "2026-11-03", exactDay: true } });
    const req = calls.find((c) => c.url.pathname.endsWith("/coins/usd-coin/market_chart/range"))!;
    expect(req.url.searchParams.get("vs_currency")).toBe("ngn");
    expect(req.url.searchParams.get("interval")).toBe("daily");
    expect(req.url.host).toBe("pro-api.coingecko.com");
    expect(req.headers["x-cg-pro-api-key"]).toBe("test-key");
    expect(req.url.search).not.toContain("test-key");
  });

  it("prices a long-tail token from its top pool and converts with that day's rate", async () => {
    const { cg, calls } = fakeCoinGecko({
      "/tokens/multi/": multi,
      "/market_chart/range": chart,
      "/ohlcv/day": () => json({ data: { attributes: { ohlcv_list: [[ts("2026-11-03T00:00:00Z"), 0.07, 0.09, 0.06, 0.08, 95000]] } } }),
    });
    const { book, warnings } = await buildPriceBook(cg, [LONGTAIL], ts("2026-11-01T00:00:00Z"), ts("2026-11-30T00:00:00Z"), "ngn");
    expect(warnings).toEqual([]);
    expect(book.meta(LONGTAIL)).toMatchObject({ coinId: null, topPool: "PoolT", liquidityUsd: 64000.5 });
    const q = book.quote(LONGTAIL, "2026-11-03")!;
    expect(q.unitPriceUsd).toBe(0.08);
    expect(q.unitPrice).toBeCloseTo(0.08 * 1500, 6);
    expect(q.dayVolumeUsd).toBe(95000);
    expect(q.source).toEqual({ kind: "pool", ref: "PoolT", day: "2026-11-03", exactDay: true });
    const ohlcv = calls.find((c) => c.url.pathname.includes("/ohlcv/day"))!;
    expect(ohlcv.url.pathname).toBe("/api/v3/onchain/networks/solana/pools/PoolT/ohlcv/day");
    expect(ohlcv.url.searchParams.get("token")).toBe(LONGTAIL);
    expect(ohlcv.url.searchParams.get("currency")).toBe("usd");
  });

  it("falls back to an earlier day and says so, but never further than the limit", async () => {
    const { cg } = fakeCoinGecko({ "/tokens/multi/": multi, "/market_chart/range": chart });
    const { book } = await buildPriceBook(cg, ["UsdcMint"], ts("2026-11-01T00:00:00Z"), ts("2026-11-30T00:00:00Z"), "ngn");
    expect(book.quote("UsdcMint", "2026-11-05")!.source).toMatchObject({ day: "2026-11-03", exactDay: false });
    expect(book.quote("UsdcMint", "2026-11-07")).toBeNull();
    expect(book.quote("UsdcMint", "2026-11-02")).toBeNull();
  });

  it("reports a token as unpriced instead of failing when CoinGecko errors", async () => {
    const { cg } = fakeCoinGecko({ "/tokens/multi/": multi, "/market_chart/range": chart, "/ohlcv/day": () => json({ error: "forbidden" }, 403) });
    const { book, warnings } = await buildPriceBook(cg, [LONGTAIL, "UnknownMint"], ts("2026-11-01T00:00:00Z"), ts("2026-11-30T00:00:00Z"), "ngn");
    expect(book.quote(LONGTAIL, "2026-11-03")).toBeNull();
    expect(book.quote("UnknownMint", "2026-11-03")).toBeNull();
    expect(warnings.join(" ")).toContain("TAIL");
  });

  it("always treats native SOL as the listed coin", async () => {
    const { cg } = fakeCoinGecko({ "/tokens/multi/": () => json({ data: [] }), "/market_chart/range": chart });
    const { book } = await buildPriceBook(cg, [SOL_MINT], ts("2026-11-01T00:00:00Z"), ts("2026-11-30T00:00:00Z"), "usd");
    expect(book.quote(SOL_MINT, "2026-11-03")!.source).toMatchObject({ kind: "coin", ref: "solana" });
  });
});

describe("day helpers", () => {
  it("uses UTC days", () => {
    expect(dayKey(ts("2026-11-03T23:59:59Z"))).toBe("2026-11-03");
    expect(dayKey(ts("2026-11-04T00:00:00Z"))).toBe("2026-11-04");
    expect(lookup(undefined, "2026-11-03")).toBeNull();
  });
});

describe("hour pricing and listed-coin volume", () => {
  const at = ts("2026-11-03T14:20:00Z");
  const hourStart = ts("2026-11-03T14:00:00Z");
  const day = () => json({ data: { attributes: { ohlcv_list: [[ts("2026-11-03T00:00:00Z"), 1, 1, 1, 2, 80_000]] } } });

  it("prices a long-tail payment from the hour it arrived", async () => {
    const { cg, calls } = fakeCoinGecko({ "/tokens/multi/": multi, "/market_chart/range": chart, "/ohlcv/hour": () => json({ data: { attributes: { ohlcv_list: [[hourStart, 3, 3, 3, 3, 900]] } } }), "/ohlcv/day": day });
    const { book } = await buildPriceBook(cg, [LONGTAIL], ts("2026-11-01T00:00:00Z"), ts("2026-11-05T00:00:00Z"), "usd", [{ mint: LONGTAIL, at }]);
    const q = book.quote(LONGTAIL, "2026-11-03", at)!;
    expect(q.unitPriceUsd).toBe(3);
    expect(q.source.at).toBe("2026-11-03T14");
    expect(q.dayVolumeUsd).toBe(80_000);
    const hourCall = calls.find((c) => c.url.pathname.includes("/ohlcv/hour"))!;
    expect(hourCall.url.searchParams.get("before_timestamp")).toBe(String(hourStart + 3600));
    // Without the arrival time, the daily close is used.
    expect(book.quote(LONGTAIL, "2026-11-03")!.unitPriceUsd).toBe(2);
  });

  it("falls back to the day when the nearest hour candle is stale", async () => {
    const { cg } = fakeCoinGecko({ "/tokens/multi/": multi, "/market_chart/range": chart, "/ohlcv/hour": () => json({ data: { attributes: { ohlcv_list: [[hourStart - 9 * 3600, 3, 3, 3, 3, 900]] } } }), "/ohlcv/day": day });
    const { book } = await buildPriceBook(cg, [LONGTAIL], ts("2026-11-01T00:00:00Z"), ts("2026-11-05T00:00:00Z"), "usd", [{ mint: LONGTAIL, at }]);
    const q = book.quote(LONGTAIL, "2026-11-03", at)!;
    expect(q.unitPriceUsd).toBe(2);
    expect(q.source.at).toBeUndefined();
  });

  it("carries a listed coin's traded volume in dollars", async () => {
    const d = Date.parse("2026-11-03T00:00:00Z");
    const withVolume = (url: URL) => json({ prices: [[d, url.searchParams.get("vs_currency") === "ngn" ? 1500 : 1]], total_volumes: [[d, url.searchParams.get("vs_currency") === "ngn" ? 30_000_000 : 20_000]] });
    const { cg } = fakeCoinGecko({ "/tokens/multi/": multi, "/market_chart/range": withVolume, "/ohlcv/day": day });
    const { book } = await buildPriceBook(cg, ["UsdcMint"], ts("2026-11-01T00:00:00Z"), ts("2026-11-05T00:00:00Z"), "ngn");
    expect(book.quote("UsdcMint", "2026-11-03")!.dayVolumeUsd).toBe(20_000);
  });
});
