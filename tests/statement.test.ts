import { describe, expect, it } from "vitest";
import { canonicalJson } from "@/lib/fingerprint";
import { sampleStatement } from "@/lib/sample";
import { RULES, buildStatement, checkDocument, classify, fingerprintOf, formatAmount, safeSymbol } from "@/lib/statement";
import type { Payment, PriceBook, PriceQuote, TokenMeta } from "@/lib/types";

const coin: TokenMeta = { mint: "C", symbol: "USDC", name: "USD Coin", coinId: "usd-coin", topPool: null, liquidityUsd: null };
const tail: TokenMeta = { mint: "T", symbol: "TAIL", name: "Tail", coinId: null, topPool: "PoolT", liquidityUsd: 80_000 };
const poolQuote = (over: Partial<PriceQuote> = {}): PriceQuote => ({ unitPrice: 150, unitPriceUsd: 0.1, dayVolumeUsd: 50_000, source: { kind: "pool", ref: "PoolT", day: "2026-10-10", exactDay: true }, ...over });

describe("classify", () => {
  it("counts listed coins", () => {
    expect(classify(coin, { unitPrice: 1500, unitPriceUsd: null, dayVolumeUsd: null, source: { kind: "coin", ref: "usd-coin", day: "2026-10-10", exactDay: true } }, null).confidence).toBe("solid");
  });
  it("keeps a tradable but unlisted token in its own tier, never the headline", () => {
    expect(classify(tail, poolQuote(), 4_000).confidence).toBe("market");
  });
  it("flags low liquidity as thin", () => {
    expect(classify({ ...tail, liquidityUsd: RULES.minLiquidityUsd - 1 }, poolQuote(), 100).confidence).toBe("thin");
    expect(classify({ ...tail, liquidityUsd: null }, poolQuote(), 100).confidence).toBe("thin");
  });
  it("flags a payment too large for that day's trading as thin", () => {
    expect(classify(tail, poolQuote(), 5_001).confidence).toBe("thin");
    expect(classify(tail, poolQuote({ dayVolumeUsd: null }), 10).confidence).toBe("thin");
  });
  it("marks missing prices or unknown tokens as unpriced", () => {
    expect(classify(tail, null, null).confidence).toBe("unpriced");
    expect(classify(undefined, poolQuote(), 10).confidence).toBe("unpriced");
  });
});

describe("formatAmount", () => {
  it("applies decimals without floating point", () => {
    expect(formatAmount("1200000", 6)).toBe("1.2");
    expect(formatAmount("123456789012345678901", 9)).toBe("123456789012.345678901");
    expect(formatAmount("5", 0)).toBe("5");
    expect(formatAmount("1", 6)).toBe("0.000001");
  });
});

const book: PriceBook = {
  meta: (m) => (m === "C" ? coin : m === "T" ? tail : undefined),
  quote: (m, day) =>
    m === "C" ? { unitPrice: 1500, unitPriceUsd: null, dayVolumeUsd: null, source: { kind: "coin", ref: "usd-coin", day, exactDay: true } } : m === "T" ? poolQuote({ source: { kind: "pool", ref: "PoolT", day, exactDay: true } }) : null,
};
const at = (iso: string) => Math.floor(Date.parse(iso) / 1000);
const p = (sig: string, iso: string, mint: string, raw: string, kind: Payment["kind"] = "received", sender = "ClientA"): Payment => ({ signature: sig, blockTime: at(iso), mint, rawAmount: raw, decimals: 6, sender, kind });

const payments: Payment[] = [
  p("s1", "2026-09-05T10:00:00Z", "C", "1000000000"), // 1,000 USDC -> 1,500,000
  p("s2", "2026-10-05T10:00:00Z", "C", "1000000000"),
  p("s3", "2026-10-20T10:00:00Z", "T", "10000000000", "received", "DaoB"), // 10,000 TAIL, $1,000 -> market tier
  p("s4", "2026-10-21T10:00:00Z", "T", "900000000000", "received", "DaoB"), // $90,000 vs $50k volume -> thin
  p("s5", "2026-10-22T10:00:00Z", "X", "5000000"), // unknown -> unpriced
  p("s6", "2026-10-23T10:00:00Z", "C", "7000000000", "self"), // swap proceeds -> ignored
  p("s7", "2026-08-31T23:59:59Z", "C", "1000000000"), // before the period
];
const input = { wallet: "W", currency: "ngn", period: { from: "2026-09-01", to: "2026-11-30" }, payments, book };

describe("buildStatement", () => {
  it("counts only listed coins from other people inside the period", async () => {
    const s = await buildStatement(input);
    expect(s.lines.map((l) => l.signature)).toEqual(["s1", "s2", "s3", "s4", "s5"]);
    expect(s.totals).toEqual({ verifiedMinor: 300_000_000, marketMinor: 150_000_000, thinMinor: 13_500_000_000, unpricedCount: 1, linkedCount: 0, dustCount: 0, newPayerMinor: 0 });
    expect(s.currency).toBe("NGN");
  });

  it("summarises stability by month, including months with nothing", async () => {
    const s = await buildStatement(input);
    expect(s.months).toEqual([
      { month: "2026-09", verifiedMinor: 150_000_000, payments: 1 },
      { month: "2026-10", verifiedMinor: 150_000_000, payments: 1 },
      { month: "2026-11", verifiedMinor: 0, payments: 0 },
    ]);
    expect(s.stability).toEqual({ monthsInPeriod: 3, monthsWithIncome: 2, averageMonthMinor: 100_000_000, lowestMonthMinor: 0, repeatPayers: [{ sender: "ClientA", months: 2 }] });
  });

  it("lets the owner leave a payment out, and the total follows", async () => {
    const s = await buildStatement({ ...input, excluded: ["s2:C"] });
    expect(s.lines.find((l) => l.id === "s2:C")!.included).toBe(false);
    expect(s.totals.verifiedMinor).toBe(150_000_000);
  });

  it("cannot be inflated with a self-made token, however much staged trading it has", async () => {
    const staged: PriceBook = {
      meta: () => ({ mint: "FAKE", symbol: "FAKE", name: "My own token", coinId: null, topPool: "P", liquidityUsd: 5_000_000 }),
      quote: (_m, day) => ({ unitPrice: 1500, unitPriceUsd: 1, dayVolumeUsd: 90_000_000, source: { kind: "pool", ref: "P", day, exactDay: true } }),
    };
    const s = await buildStatement({ ...input, book: staged, payments: [p("x", "2026-10-10T00:00:00Z", "FAKE", "10000000000", "received", "Other")] });
    expect(s.totals.verifiedMinor).toBe(0);
    expect(s.totals.marketMinor).toBe(1_500_000_000);
  });

  it("points out money from a newly created payer wallet without removing it", async () => {
    const plain = await buildStatement(input);
    const s = await buildStatement({ ...input, newPayers: ["ClientA"] });
    expect(s.totals.verifiedMinor).toBe(plain.totals.verifiedMinor);
    expect(s.totals.newPayerMinor).toBe(300_000_000);
    expect(s.fingerprint).not.toBe(plain.fingerprint);
  });

  it("does not count money from a sender the wallet itself paid", async () => {
    const s = await buildStatement({ ...input, paidOut: ["ClientA"] });
    expect(s.lines.filter((l) => l.selfLinked).map((l) => l.signature)).toEqual(["s1", "s2", "s5"]);
    expect(s.totals.verifiedMinor).toBe(0);
    expect(s.totals.linkedCount).toBe(3);
    expect(s.totals.unpricedCount).toBe(0);
    expect(s.fingerprint).not.toBe((await buildStatement(input)).fingerprint);
  });

  it("gives the same fingerprint for the same data and a different one after any edit", async () => {
    const a = await buildStatement(input);
    const b = await buildStatement({ ...input, payments: [...payments].reverse() });
    expect(a.fingerprint).toMatch(/^[0-9a-f]{64}$/);
    expect(b.fingerprint).toBe(a.fingerprint);

    const { fingerprint: _f, ...body } = a;
    expect(await fingerprintOf(body)).toBe(a.fingerprint);
    const inflated = { ...body, totals: { ...body.totals, verifiedMinor: body.totals.verifiedMinor + 1 } };
    expect(await fingerprintOf(inflated)).not.toBe(a.fingerprint);
    const edited = { ...body, lines: body.lines.map((l, i) => (i === 0 ? { ...l, amount: "9999" } : l)) };
    expect(await fingerprintOf(edited)).not.toBe(a.fingerprint);
    expect((await buildStatement({ ...input, excluded: ["s1:C"] })).fingerprint).not.toBe(a.fingerprint);
  });
});

describe("sample statement", () => {
  it("is clearly marked as sample and exercises every confidence level", async () => {
    const s = await sampleStatement();
    expect(s.sample).toBe(true);
    expect(s.warnings[0]).toContain("invented");
    expect(new Set(s.lines.map((l) => l.confidence))).toEqual(new Set(["solid", "market", "thin", "unpriced"]));
    expect(s.totals.linkedCount).toBe(1);
    expect(s.totals.verifiedMinor).toBe(1_285_950_000);
    expect(s.totals.newPayerMinor).toBe(85_200_000);
    expect(s.stability.monthsWithIncome).toBe(6);
  });
});

describe("canonicalJson", () => {
  it("ignores key order and drops undefined", () => {
    expect(canonicalJson({ b: 1, a: [{ d: 2, c: 1 }], z: undefined })).toBe('{"a":[{"c":1,"d":2}],"b":1}');
  });
});

describe("withExclusions", () => {
  it("matches a full rebuild exactly, so the browser can re-total without the network", async () => {
    const { withExclusions } = await import("@/lib/statement");
    const full = await buildStatement(input);
    for (const ids of [[], ["s2:C"], ["s1:C", "s3:T", "s5:X"], ["not-a-line"]]) {
      expect(await withExclusions(full, ids)).toEqual(await buildStatement({ ...input, excluded: ids }));
    }
    // Ticking a payment back in restores the original fingerprint.
    const off = await withExclusions(full, ["s2:C"]);
    expect(off.fingerprint).not.toBe(full.fingerprint);
    expect((await withExclusions(off, [])).fingerprint).toBe(full.fingerprint);
  });
});

describe("spam dust and look-alike tokens", () => {
  const rated: PriceBook = { ...book, usdRate: () => 1500 };
  const mixed: Payment[] = [
    p("d1", "2026-10-05T10:00:00Z", "C", "1000000000"), // 1,000 USDC from ClientA
    p("d2", "2026-10-05T10:01:00Z", "C", "100", "received", "ClientLookalike"), // 0.0001 USDC: address-poisoning dust
    p("d3", "2026-11-05T10:01:00Z", "C", "1000", "received", "ClientLookalike"), // 0.001 USDC, a second month
    p("d4", "2026-11-06T10:00:00Z", "C", "200000", "received", "Tipper"), // 0.20 USDC is small but real
  ];

  it("never counts a transfer worth under 10 US cents, in any currency", async () => {
    const s = await buildStatement({ ...input, payments: mixed, book: rated });
    expect(s.lines.filter((l) => l.dust).map((l) => l.signature)).toEqual(["d2", "d3"]);
    expect(s.totals.dustCount).toBe(2);
    expect(s.totals.verifiedMinor).toBe(150_000_000 + 30_000);
    expect(s.months.find((m) => m.month === "2026-10")!.payments).toBe(1);
  });

  it("does not let a dust sender pose as a repeat payer", async () => {
    const s = await buildStatement({ ...input, payments: mixed, book: rated });
    expect(s.stability.repeatPayers).toEqual([]);
  });

  it("changes the fingerprint when a dust flag is edited", async () => {
    const s = await buildStatement({ ...input, payments: mixed, book: rated });
    const forged = { ...s, lines: s.lines.map((l) => ({ ...l, dust: false })) };
    expect(await fingerprintOf(forged)).not.toBe(s.fingerprint);
  });

  it("leaves dust alone when the dollar rate is unknown", async () => {
    const s = await buildStatement({ ...input, payments: mixed, book });
    expect(s.totals.dustCount).toBe(0);
  });

  it("does not show a made-up token under a trusted name", () => {
    expect(safeSymbol(coin)).toBe("USDC");
    expect(safeSymbol({ ...tail, symbol: "USⅮΤ" })).toBe("Unlisted token (misleading name)");
    expect(safeSymbol({ ...tail, symbol: "‮TDSU" })).toBe("Unlisted token (misleading name)");
    expect(safeSymbol({ ...tail, symbol: "usdt" })).toBe("Unlisted token (not the real USDT)");
    expect(safeSymbol(tail)).toBe("TAIL");
    expect(safeSymbol(undefined)).toBe("Unknown token");
  });
});

describe("listed coins that barely trade, and exchange-like payers", () => {
  const listed = (dayVolumeUsd: number | null): PriceQuote => ({ unitPrice: 1500, unitPriceUsd: null, dayVolumeUsd, source: { kind: "coin", ref: "some-coin", day: "2026-10-05", exactDay: true } });

  it("does not count a listed coin that almost nobody traded that day", () => {
    expect(classify(coin, listed(12_000), 500).confidence).toBe("thin");
    expect(classify(coin, listed(5_000_000), 500).confidence).toBe("solid");
  });

  it("does not count a listed coin when the payment is large against the day's trading", () => {
    expect(classify(coin, listed(100_000), 20_000).confidence).toBe("thin");
    expect(classify(coin, listed(100_000), 9_000).confidence).toBe("solid");
  });

  it("keeps counting a listed coin when the day's volume is unknown", () => {
    expect(classify(coin, listed(null), 1_000_000).confidence).toBe("solid");
  });

  it("flags money from an exchange-like wallet and never calls it a regular payer", async () => {
    const twice: Payment[] = [p("e1", "2026-10-05T10:00:00Z", "C", "1000000000", "received", "Exchange"), p("e2", "2026-11-05T10:00:00Z", "C", "1000000000", "received", "Exchange")];
    const s = await buildStatement({ ...input, payments: twice, busyPayers: ["Exchange"] });
    expect(s.totals.busyPayerMinor).toBe(s.totals.verifiedMinor);
    expect(s.lines.every((l) => l.payerBusy)).toBe(true);
    expect(s.stability.repeatPayers).toEqual([]);
    const plain = await buildStatement({ ...input, payments: twice });
    expect(plain.fingerprint).not.toBe(s.fingerprint);
  });

  it("leaves older statements' totals unchanged: no exchange field unless there is exchange money", async () => {
    const s = await buildStatement(input);
    expect("busyPayerMinor" in s.totals).toBe(false);
    expect(s.lines.some((l) => "payerBusy" in l)).toBe(false);
  });
});

describe("the document check covers everything a reader is shown", () => {
  const warned = { ...input, warnings: ["This wallet is very active."] };
  const edits: [string, (s: Awaited<ReturnType<typeof buildStatement>>) => unknown][] = [
    ["average month", (s) => ({ ...s, stability: { ...s.stability, averageMonthMinor: s.stability.averageMonthMinor * 100 } })],
    ["months with income", (s) => ({ ...s, stability: { ...s.stability, monthsWithIncome: 23 } })],
    ["regular payers", (s) => ({ ...s, stability: { ...s.stability, repeatPayers: [{ sender: "BigCorp", months: 12 }] } })],
    ["a month's total", (s) => ({ ...s, months: s.months.map((m, i) => (i === 0 ? { ...m, verifiedMinor: m.verifiedMinor + 1 } : m)) })],
    ["warnings deleted", (s) => ({ ...s, warnings: [] })],
    ["token renamed", (s) => ({ ...s, lines: s.lines.map((l, i) => (i === 0 ? { ...l, symbol: "BTC" } : l)) })],
    ["note rewritten", (s) => ({ ...s, lines: s.lines.map((l, i) => (i === 0 ? { ...l, note: "Salary." } : l)) })],
    ["total", (s) => ({ ...s, totals: { ...s.totals, verifiedMinor: s.totals.verifiedMinor + 1 } })],
    ["period", (s) => ({ ...s, period: { ...s.period, from: "2020-01-01" } })],
  ];

  it("passes an untouched statement", async () => {
    const s = await buildStatement(warned);
    expect(s.version).toBe(2);
    expect((await checkDocument(s, null)).ok).toBe(true);
    expect((await checkDocument(s, s)).ok).toBe(true);
  });

  it.each(edits)("fails when the %s is edited", async (_name, edit) => {
    const s = await buildStatement(warned);
    expect((await checkDocument(edit(s) as typeof s, null)).ok).toBe(false);
  });

  it("still accepts a statement stamped before version 2, and catches edits to it", async () => {
    const made = await buildStatement(warned);
    const { fingerprint: _drop, ...rest } = { ...made, version: 1 as const };
    const old = { ...rest, fingerprint: await fingerprintOf(rest) };
    expect((await checkDocument(old, old)).ok).toBe(true);
    // Monthly figures are recomputed from the payments, whatever the version.
    expect((await checkDocument({ ...old, stability: { ...old.stability, averageMonthMinor: 1 } }, null)).ok).toBe(false);
    // Names and warnings were outside the old fingerprint: the kept copy catches those.
    const renamed = { ...old, lines: old.lines.map((l, i) => (i === 0 ? { ...l, symbol: "BTC" } : l)) };
    expect((await checkDocument(renamed, old)).ok).toBe(false);
    expect((await checkDocument({ ...old, warnings: [] }, old)).ok).toBe(false);
  });

  it("averages a partly read period over the months that were read", async () => {
    const full = await buildStatement(input);
    const part = await buildStatement({ ...input, coveredFrom: "2026-11-01" });
    expect(part.covered).toEqual({ from: "2026-11-01" });
    expect(part.stability.monthsInPeriod).toBeLessThan(full.stability.monthsInPeriod);
    expect(part.months[0]!.month).toBe("2026-11");
    expect((await checkDocument(part, null)).ok).toBe(true);
    expect((await checkDocument({ ...part, covered: undefined } as typeof part, null)).ok).toBe(false);
  });
});

describe("third-round loopholes", () => {
  it("applies the share-of-trading rule to everything received in a coin that day, so splitting does not help", async () => {
    // Twenty payments of 4,900 on a day the listed coin traded 50,000: each is under 10%, together they are 196%.
    const thinDay: PriceBook = { meta: () => coin, usdRate: () => 1, quote: (_m, day) => ({ unitPrice: 1, unitPriceUsd: null, dayVolumeUsd: 50_000, source: { kind: "coin", ref: "some-coin", day, exactDay: true } }) };
    const split: Payment[] = Array.from({ length: 20 }, (_, i) => p(`sp${i}`, `2026-10-05T10:${String(i).padStart(2, "0")}:00Z`, "C", "4900000000"));
    const s = await buildStatement({ ...input, payments: split, book: thinDay });
    expect(s.lines.every((l) => l.confidence === "thin")).toBe(true);
    expect(s.totals.verifiedMinor).toBe(0);
    const one = await buildStatement({ ...input, payments: split.slice(0, 1), book: thinDay });
    expect(one.lines[0]!.confidence).toBe("solid");
  });

  it("refuses an older statement that arrives without the copy Prosodos kept", async () => {
    const made = await buildStatement(input);
    const { fingerprint: _drop, ...rest } = { ...made, version: 1 as const };
    const old = { ...rest, fingerprint: await fingerprintOf(rest) };
    const renamed = { ...old, lines: old.lines.map((l, i) => (i === 0 ? { ...l, symbol: "BTC" } : l)) };
    expect((await checkDocument(renamed, null)).ok).toBe(false);
    expect((await checkDocument(old, null)).ok).toBe(false);
    expect((await checkDocument(old, old)).ok).toBe(true);
  });

  it("keeps a statement checkable after it travels inside a long link", async () => {
    const { pack, unpack } = await import("@/lib/share");
    const s = await buildStatement({ ...input, warnings: ["Partly read."] });
    const back = await unpack(await pack({ statement: s, tx: "x" }));
    expect((await checkDocument(back.statement, null)).ok).toBe(true);
    const sample = await sampleStatement([]);
    expect((await checkDocument((await unpack(await pack({ statement: sample, tx: "x" }))).statement, null)).ok).toBe(true);
  });

  it("still tells the reader about own-money payments the owner unticked", async () => {
    const back: Payment[] = [p("o1", "2026-10-05T10:00:00Z", "C", "1000000000", "received", "Friend")];
    const s = await buildStatement({ ...input, payments: back, paidOut: ["Friend"], excluded: ["o1:C"] });
    expect(s.lines[0]!.included).toBe(false);
    expect(s.totals.linkedCount).toBe(1);
  });
});

describe("fourth-round fixes", () => {
  it("says so when the day's trading volume was not available, instead of passing silently", async () => {
    const s = await buildStatement(input);
    expect(s.warnings.some((w) => w.includes("trading volume was not available"))).toBe(true);
    const sample = await sampleStatement([]);
    expect(sample.warnings.some((w) => w.includes("trading volume"))).toBe(false);
  });

  it("gives no such note when the volume is known", async () => {
    const known: PriceBook = { meta: () => coin, usdRate: () => 1, quote: (_m, day) => ({ unitPrice: 1, unitPriceUsd: null, dayVolumeUsd: 9_000_000, source: { kind: "coin", ref: "usd-coin", day, exactDay: true } }) };
    const s = await buildStatement({ ...input, book: known });
    expect(s.warnings).toEqual([]);
  });
});
