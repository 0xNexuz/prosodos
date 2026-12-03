import { describe, expect, it } from "vitest";
import { lastMonths, money, shortAddress, tokenAmount } from "@/lib/format";

describe("format helpers", () => {
  it("builds inclusive periods that stay within the one-year API limit", () => {
    expect(lastMonths(6, new Date("2026-12-03T11:00:00Z"))).toEqual({ from: "2026-06-04", to: "2026-12-03" });
    const year = lastMonths(12, new Date("2028-03-01T00:00:00Z"));
    expect(year).toEqual({ from: "2027-03-02", to: "2028-03-01" });
    expect((Date.parse(`${year.to}T23:59:59Z`) - Date.parse(`${year.from}T00:00:00Z`)) / 86_400_000).toBeLessThanOrEqual(366);
  });
  it("shortens addresses but leaves readable names alone", () => {
    expect(shortAddress("So11111111111111111111111111111111111111112")).toBe("So11…1112");
    expect(shortAddress("Sample client A")).toBe("Sample client A");
    expect(shortAddress(null)).toBe("Unknown sender");
  });
  it("formats money and token amounts", () => {
    expect(money(1411950000, "NGN")).toContain("14,119,500");
    expect(money(null, "NGN")).toBe("No price");
    expect(tokenAmount("1200")).toBe("1,200");
    expect(tokenAmount("0.000001")).toBe("0.000001");
  });
});
