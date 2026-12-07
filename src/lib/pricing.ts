import type { CoinGecko } from "./coingecko/client";
import { SOL_MINT, type PriceBook, type PriceQuote, type TokenMeta } from "./types";

const DAY = 86_400;

/** UTC calendar day of a unix-seconds timestamp. */
export const dayKey = (unixSec: number): string => new Date(unixSec * 1000).toISOString().slice(0, 10);

/** How many earlier days we will fall back to when the receipt day has no price. */
export const MAX_FALLBACK_DAYS = 3;

interface DayPoint {
  price: number;
  /** Traded that day: USD for a pool, the statement currency for a listed coin. */
  volumeUsd: number | null;
}
type Series = Map<string, DayPoint>;

/** Find the receipt day's point, or the closest earlier one within the fallback window. */
export function lookup(series: Series | undefined, day: string): { point: DayPoint; day: string; exact: boolean } | null {
  if (!series) return null;
  const start = Date.parse(`${day}T00:00:00Z`) / 1000;
  for (let back = 0; back <= MAX_FALLBACK_DAYS; back++) {
    const d = dayKey(start - back * DAY);
    const point = series.get(d);
    if (point) return { point, day: d, exact: back === 0 };
  }
  return null;
}

interface MultiTokenResponse {
  data?: {
    attributes: {
      address: string;
      name: string;
      symbol: string;
      coingecko_coin_id: string | null;
      total_reserve_in_usd: string | null;
    };
    relationships?: { top_pools?: { data?: { id: string }[] } };
  }[];
}

interface OhlcvResponse {
  data?: { attributes?: { ohlcv_list?: [number, number, number, number, number, number][] } };
}

interface MarketChartResponse {
  prices?: [number, number][];
  total_volumes?: [number, number][];
}

/** A payment whose arrival time is known, so a long-tail token can be priced by the hour. */
export interface Moment {
  mint: string;
  at: number;
}

const HOUR = 3600;
/** How many payments get an hour-level price. The rest keep the daily price. */
export const MAX_HOUR_PRICES = 24;
/** An hour price is used only when its candle closed within this many hours of the payment. */
export const MAX_HOUR_GAP = 6;

export interface PriceBookResult {
  book: PriceBook;
  warnings: string[];
}

/**
 * Fetch everything needed to price `mints` on any day in [fromTs, toTs].
 *
 * Listed coins: CoinGecko daily history directly in the statement currency.
 * Long-tail tokens: daily candles of the token's most liquid Solana pool in
 * USD, converted with that day's USD rate (derived from bitcoin's price in
 * both currencies, so it does not depend on a stablecoin holding its peg).
 *
 * A failed lookup for one token never fails the statement: that token is
 * simply reported as unpriced, with a warning.
 */
export async function buildPriceBook(
  cg: CoinGecko,
  mints: string[],
  fromTs: number,
  toTs: number,
  currency: string,
  moments: Moment[] = [],
): Promise<PriceBookResult> {
  const fiat = currency.toLowerCase();
  const warnings: string[] = [];
  const metas = new Map<string, TokenMeta>();
  const unique = [...new Set(mints)];

  for (let i = 0; i < unique.length; i += 50) {
    const chunk = unique.slice(i, i + 50);
    try {
      const res = await cg.get<MultiTokenResponse>(`/onchain/networks/solana/tokens/multi/${chunk.join(",")}`, { include: "top_pools" });
      for (const t of res.data ?? []) {
        const a = t.attributes;
        const poolId = t.relationships?.top_pools?.data?.[0]?.id ?? null;
        metas.set(a.address, {
          mint: a.address,
          symbol: a.symbol,
          name: a.name,
          coinId: a.coingecko_coin_id,
          topPool: poolId ? poolId.replace(/^solana_/, "") : null,
          liquidityUsd: a.total_reserve_in_usd == null ? null : Number(a.total_reserve_in_usd),
        });
      }
    } catch {
      warnings.push(`Token details could not be loaded for ${chunk.length} token(s); they are shown as unpriced.`);
    }
  }

  // Native SOL is always the listed coin, whatever the pool data says.
  if (unique.includes(SOL_MINT)) {
    const cur = metas.get(SOL_MINT);
    metas.set(SOL_MINT, { mint: SOL_MINT, symbol: "SOL", name: "Solana", coinId: "solana", topPool: cur?.topPool ?? null, liquidityUsd: cur?.liquidityUsd ?? null });
  }

  const from = fromTs - (MAX_FALLBACK_DAYS + 1) * DAY;
  const to = toTs + DAY;

  const coinSeries = new Map<string, Series>();
  const fetchCoin = async (coinId: string, vs: string): Promise<Series> => {
    const res = await cg.get<MarketChartResponse>(`/coins/${coinId}/market_chart/range`, { vs_currency: vs, from, to, interval: "daily" });
    const s: Series = new Map();
    const volumes = new Map<string, number>();
    for (const [ms, v] of res.total_volumes ?? []) volumes.set(dayKey(Math.floor(ms / 1000)), v);
    for (const [ms, price] of res.prices ?? []) {
      const d = dayKey(Math.floor(ms / 1000));
      s.set(d, { price, volumeUsd: volumes.get(d) ?? null });
    }
    return s;
  };

  const coinIds = [...new Set([...metas.values()].map((m) => m.coinId).filter((c): c is string => !!c))];
  await Promise.all(coinIds.map(async (coinId) => {
    try {
      coinSeries.set(coinId, await fetchCoin(coinId, fiat));
    } catch {
      warnings.push(`Price history could not be loaded for ${coinId}.`);
    }
  }));

  // What one US dollar bought each day, so tiny spam transfers can be told apart in any currency.
  let usdSeries: Series | null = coinSeries.get("usd-coin") ?? null;
  if (fiat !== "usd" && !usdSeries && unique.length > 0) {
    // Also turns a listed coin's traded volume into dollars.
    try {
      usdSeries = await fetchCoin("usd-coin", fiat);
    } catch {
      usdSeries = null;
    }
  }

  const poolOnly = [...metas.values()].filter((m) => !m.coinId && m.topPool);
  const poolSeries = new Map<string, Series>();
  for (const m of poolOnly) {
    try {
      const res = await cg.get<OhlcvResponse>(`/onchain/networks/solana/pools/${m.topPool}/ohlcv/day`, {
        before_timestamp: to,
        limit: 1000,
        currency: "usd",
        token: m.mint,
      });
      const s: Series = new Map();
      for (const [ts, , , , close, volume] of res.data?.attributes?.ohlcv_list ?? []) s.set(dayKey(ts), { price: close, volumeUsd: volume });
      poolSeries.set(m.mint, s);
    } catch {
      warnings.push(`Market history could not be loaded for ${m.symbol}.`);
    }
  }

  // Long-tail tokens: price the biggest handful of payments from the hour they arrived, not the day's close.
  const hourPrice = new Map<string, { price: number; hour: number }>();
  const poolMints = new Map(poolOnly.map((m) => [m.mint, m]));
  const hours = [...new Map(moments.filter((x) => poolMints.has(x.mint)).map((x) => [`${x.mint}:${Math.floor(x.at / HOUR) * HOUR}`, x])).entries()]
    .sort((a, b) => b[1].at - a[1].at)
    .slice(0, MAX_HOUR_PRICES);
  await Promise.all(hours.map(async ([key, x]) => {
    const start = Math.floor(x.at / HOUR) * HOUR;
    try {
      const res = await cg.get<OhlcvResponse>(`/onchain/networks/solana/pools/${poolMints.get(x.mint)!.topPool}/ohlcv/hour`, {
        before_timestamp: start + HOUR,
        limit: 1,
        currency: "usd",
        token: x.mint,
      });
      const candle = res.data?.attributes?.ohlcv_list?.[0];
      if (candle && candle[4] > 0 && start - candle[0] <= MAX_HOUR_GAP * HOUR && candle[0] <= start) hourPrice.set(key, { price: candle[4], hour: candle[0] });
    } catch {
      // The daily price is used instead.
    }
  }));

  // USD -> statement currency, per day.
  let fx: Series | null = null;
  if (poolOnly.length > 0 && fiat !== "usd") {
    try {
      const [inFiat, inUsd] = await Promise.all([fetchCoin("bitcoin", fiat), fetchCoin("bitcoin", "usd")]);
      fx = new Map();
      for (const [day, p] of inFiat) {
        const usd = inUsd.get(day);
        if (usd && usd.price > 0) fx.set(day, { price: p.price / usd.price, volumeUsd: null });
      }
    } catch {
      warnings.push(`Exchange rates for ${currency.toUpperCase()} could not be loaded; long-tail tokens are shown as unpriced.`);
    }
  }

  const book: PriceBook = {
    meta: (mint) => metas.get(mint),
    usdRate(day): number | null {
      if (fiat === "usd") return 1;
      return lookup(usdSeries ?? undefined, day)?.point.price ?? null;
    },
    quote(mint, day, at): PriceQuote | null {
      const meta = metas.get(mint);
      if (!meta) return null;
      if (meta.coinId) {
        const hit = lookup(coinSeries.get(meta.coinId), day);
        if (!hit) return null;
        const perUsd = fiat === "usd" ? 1 : (lookup(usdSeries ?? undefined, hit.day)?.point.price ?? null);
        const dayVolumeUsd = hit.point.volumeUsd != null && perUsd ? hit.point.volumeUsd / perUsd : null;
        return { unitPrice: hit.point.price, unitPriceUsd: null, dayVolumeUsd, source: { kind: "coin", ref: meta.coinId, day: hit.day, exactDay: hit.exact } };
      }
      if (!meta.topPool) return null;
      const hit = lookup(poolSeries.get(mint), day);
      if (!hit) return null;
      let rate = 1;
      if (fiat !== "usd") {
        const r = lookup(fx ?? undefined, hit.day);
        if (!r) return null;
        rate = r.point.price;
      }
      const byHour = at == null ? undefined : hourPrice.get(`${mint}:${Math.floor(at / HOUR) * HOUR}`);
      const usd = byHour?.price ?? hit.point.price;
      return {
        unitPrice: usd * rate,
        unitPriceUsd: usd,
        dayVolumeUsd: hit.point.volumeUsd,
        source: { kind: "pool", ref: meta.topPool, day: hit.day, exactDay: hit.exact, ...(byHour ? { at: new Date(byHour.hour * 1000).toISOString().slice(0, 13) } : {}) },
      };
    },
  };
  return { book, warnings };
}
