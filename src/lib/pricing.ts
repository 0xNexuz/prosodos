import type { CoinGecko } from "./coingecko/client";
import { SOL_MINT, type PriceBook, type PriceQuote, type TokenMeta } from "./types";

const DAY = 86_400;

/** UTC calendar day of a unix-seconds timestamp. */
export const dayKey = (unixSec: number): string => new Date(unixSec * 1000).toISOString().slice(0, 10);

/** How many earlier days we will fall back to when the receipt day has no price. */
export const MAX_FALLBACK_DAYS = 3;

interface DayPoint {
  price: number;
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
}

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
    for (const [ms, price] of res.prices ?? []) s.set(dayKey(Math.floor(ms / 1000)), { price, volumeUsd: null });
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
    quote(mint, day): PriceQuote | null {
      const meta = metas.get(mint);
      if (!meta) return null;
      if (meta.coinId) {
        const hit = lookup(coinSeries.get(meta.coinId), day);
        if (!hit) return null;
        return { unitPrice: hit.point.price, unitPriceUsd: null, dayVolumeUsd: null, source: { kind: "coin", ref: meta.coinId, day: hit.day, exactDay: hit.exact } };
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
      return {
        unitPrice: hit.point.price * rate,
        unitPriceUsd: hit.point.price,
        dayVolumeUsd: hit.point.volumeUsd,
        source: { kind: "pool", ref: meta.topPool, day: hit.day, exactDay: hit.exact },
      };
    },
  };
  return { book, warnings };
}
