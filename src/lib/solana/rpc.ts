type FetchLike = typeof fetch;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Minimal JSON-RPC client. Read-only; never holds keys. */
export class SolanaRpc {
  private id = 0;

  constructor(
    private readonly url: string,
    private readonly fetchImpl: FetchLike = fetch,
    private readonly maxAttempts = 5,
  ) {}

  async call<T>(method: string, params: unknown[]): Promise<T> {
    let lastStatus = 0;
    for (let attempt = 0; attempt < this.maxAttempts; attempt++) {
      const res = await this.fetchImpl(this.url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: ++this.id, method, params }),
      });
      lastStatus = res.status;
      if (res.status === 429 || res.status >= 500) {
        await sleep(300 * 2 ** attempt);
        continue;
      }
      if (!res.ok) throw new Error(`Solana RPC ${method} failed with HTTP ${res.status}`);
      const body = (await res.json()) as { result?: T; error?: { message?: string } };
      if (body.error) throw new Error(`Solana RPC ${method}: ${body.error.message ?? "error"}`);
      return body.result as T;
    }
    throw new Error(`Solana RPC ${method} kept failing (last HTTP ${lastStatus}). The RPC may be rate limiting.`);
  }
}
