type FetchLike = typeof fetch;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class CoinGeckoError extends Error {
  constructor(
    readonly status: number,
    readonly path: string,
  ) {
    super(`CoinGecko request ${path} failed with HTTP ${status}`);
  }
}

export interface CoinGeckoOptions {
  apiKey: string;
  /** "pro" covers Analyst/Lite/Pro keys; "demo" is the free Demo key. */
  plan: "pro" | "demo";
  fetchImpl?: FetchLike;
}

/** Thin server-side client. The key is sent as a header and never logged. */
export class CoinGecko {
  private readonly base: string;
  private readonly header: string;
  private readonly fetchImpl: FetchLike;

  constructor(private readonly opts: CoinGeckoOptions) {
    this.base = opts.plan === "pro" ? "https://pro-api.coingecko.com/api/v3" : "https://api.coingecko.com/api/v3";
    this.header = opts.plan === "pro" ? "x-cg-pro-api-key" : "x-cg-demo-api-key";
    this.fetchImpl = opts.fetchImpl ?? fetch;
  }

  async get<T>(path: string, params: Record<string, string | number | boolean> = {}): Promise<T> {
    const url = new URL(this.base + path);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
    let status = 0;
    for (let attempt = 0; attempt < 4; attempt++) {
      const res = await this.fetchImpl(url, { headers: { accept: "application/json", [this.header]: this.opts.apiKey } });
      status = res.status;
      if (res.status === 429 || res.status >= 500) {
        await sleep(500 * 2 ** attempt);
        continue;
      }
      if (!res.ok) throw new CoinGeckoError(res.status, path);
      return (await res.json()) as T;
    }
    throw new CoinGeckoError(status, path);
  }
}
