import { describe, expect, it } from "vitest";
import { RateLimiter } from "@/lib/ratelimit";

describe("RateLimiter", () => {
  it("allows the limit, blocks the next, and recovers after the window", () => {
    const rl = new RateLimiter(3, 1000);
    expect([rl.allow("a", 0), rl.allow("a", 10), rl.allow("a", 20)]).toEqual([true, true, true]);
    expect(rl.allow("a", 30)).toBe(false);
    expect(rl.allow("b", 30)).toBe(true);
    expect(rl.allow("a", 1001)).toBe(true);
  });
  it("does not grow without bound", () => {
    const rl = new RateLimiter(1, 1000, 3);
    for (const k of ["a", "b", "c", "d", "e"]) rl.allow(k, 0);
    expect(rl.allow("a", 1)).toBe(true); // evicted, so counted afresh
    expect(rl.allow("e", 1)).toBe(false);
  });
});
