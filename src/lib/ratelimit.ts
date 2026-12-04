/**
 * Small sliding-window limiter to stop one visitor draining the CoinGecko
 * quota. It lives in memory, so on serverless hosting each running instance
 * keeps its own count: it slows abuse, it does not stop a determined attacker.
 */
export class RateLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly maxKeys = 5000,
  ) {}

  /** Returns true when the request may go ahead. */
  allow(key: string, now = Date.now()): boolean {
    const fresh = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (fresh.length >= this.limit) {
      this.hits.set(key, fresh);
      return false;
    }
    fresh.push(now);
    this.hits.delete(key);
    this.hits.set(key, fresh);
    if (this.hits.size > this.maxKeys) {
      const oldest = this.hits.keys().next().value;
      if (oldest !== undefined) this.hits.delete(oldest);
    }
    return true;
  }
}
