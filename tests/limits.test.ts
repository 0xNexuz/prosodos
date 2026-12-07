import { beforeAll, describe, expect, it } from "vitest";
import { memoText } from "@/lib/proof";
import { judgePayers, profileFrom, type PayerProfile } from "@/lib/solana/payers";
import type { ParsedTx } from "@/lib/solana/incoming";

const DAY = 86_400;
const sig = (n: number, t: number) => ({ signature: `s${n}`, blockTime: t, err: null });
/** A transaction in which `from` sends SOL to `to`. */
const fund = (from: string, to: string): ParsedTx => ({
  blockTime: 1000,
  transaction: { signatures: ["f"], message: { accountKeys: [{ pubkey: from, signer: true }, { pubkey: to, signer: false }] } },
  meta: { err: null, preBalances: [5_000_000_000, 0], postBalances: [3_999_995_000, 1_000_000_000], preTokenBalances: [], postTokenBalances: [] },
});

describe("payer profile", () => {
  it("treats a wallet with a long history as established, without tracing it", () => {
    const p = profileFrom("Client", Array.from({ length: 25 }, (_, i) => sig(i, 90 * DAY - i * DAY)), 25, []);
    expect(p).toEqual({ established: true, firstSeen: null, fundedBy: [], busy: false });
  });
  it("spots an exchange-like wallet: its latest 25 transactions all happened within the hour", () => {
    const p = profileFrom("Exchange", Array.from({ length: 25 }, (_, i) => sig(i, 90 * DAY - i * 20)), 25, []);
    expect(p.busy).toBe(true);
    expect(p.established).toBe(true);
  });

  it("finds when a short-lived wallet was first used and who funded it", () => {
    const p = profileFrom("Middle", [sig(3, 3000), sig(2, 2000), sig(1, 1000)], 25, [fund("Me", "Middle")]);
    expect(p).toEqual({ established: false, firstSeen: 1000, fundedBy: ["Me"], busy: false });
  });
});

describe("judging payers", () => {
  const start = 100 * DAY;
  const profiles = new Map<string, PayerProfile>([
    ["LongClient", { established: true, firstSeen: null, fundedBy: [], busy: false }],
    ["FundedByMe", { established: false, firstSeen: start, fundedBy: ["Me"], busy: false }],
    ["FundedByMyOtherWallet", { established: false, firstSeen: start, fundedBy: ["Second"], busy: false }], // Me -> Second -> this -> Me
    ["BrandNew", { established: false, firstSeen: start, fundedBy: ["Stranger"], busy: false }],
    ["QuietButOld", { established: false, firstSeen: start - 400 * DAY, fundedBy: ["Stranger"], busy: false }],
  ]);
  const firstPaid = new Map([...profiles.keys()].map((k) => [k, start + 5 * DAY] as const));

  it("stops money that went out and came back through a middle wallet", () => {
    const { linked } = judgePayers(profiles, firstPaid, new Set(["Me", "Second"]));
    expect(linked.sort()).toEqual(["FundedByMe", "FundedByMyOtherWallet"]);
  });
  it("flags only wallets created shortly before paying", () => {
    const { newPayers } = judgePayers(profiles, firstPaid, new Set(["Me", "Second"]));
    expect(newPayers).toEqual(["BrandNew"]);
  });
  it("does not call a wallet new once it is past the window", () => {
    const later = new Map([["BrandNew", start + 31 * DAY]]);
    expect(judgePayers(new Map([["BrandNew", profiles.get("BrandNew")!]]), later, new Set()).newPayers).toEqual([]);
  });
});

describe("seal", () => {
  beforeAll(() => {
    process.env.ANCHOR_SECRET_KEY = "unit-test-secret";
  });
  it("is valid only for the exact figures it was made for", async () => {
    const { seal, sealIsValid } = await import("@/lib/server/anchor");
    const memo = memoText({ wallet: "W", fingerprint: "a".repeat(64), sample: false });
    const s = seal(memo);
    expect(sealIsValid(memo, s)).toBe(true);
    expect(sealIsValid(memoText({ wallet: "W", fingerprint: "b".repeat(64), sample: false }), s)).toBe(false);
    expect(sealIsValid(memoText({ wallet: "W", fingerprint: "a".repeat(64), sample: true }), s)).toBe(false);
    expect(sealIsValid(memo, "not-a-seal")).toBe(false);
  });
  it("cannot be made by anyone holding a different secret", async () => {
    const { seal, sealIsValid } = await import("@/lib/server/anchor");
    const memo = memoText({ wallet: "W", fingerprint: "c".repeat(64), sample: false });
    const real = seal(memo);
    process.env.ANCHOR_SECRET_KEY = "an-attacker-guess";
    const forged = seal(memo);
    process.env.ANCHOR_SECRET_KEY = "unit-test-secret";
    expect(forged).not.toBe(real);
    expect(sealIsValid(memo, forged)).toBe(false);
    expect(sealIsValid(memo, real)).toBe(true);
  });
});

describe("short links", () => {
  it("gives one stamp one short name, in the shape the routes accept", async () => {
    const { ID_RE, shortId } = await import("@/lib/server/store");
    const a = shortId("5rVJF8952NcpqzuGGTTWJtQchs6hbmwbU6JnWRJYRoV7");
    expect(a).toBe(shortId("5rVJF8952NcpqzuGGTTWJtQchs6hbmwbU6JnWRJYRoV7"));
    expect(a).not.toBe(shortId("5rVJF8952NcpqzuGGTTWJtQchs6hbmwbU6JnWRJYRoV8"));
    expect(ID_RE.test(a)).toBe(true);
    expect(ID_RE.test("../health/probe")).toBe(false);
  });
});

describe("exchange-like payers", () => {
  it("reports busy payers separately from new and linked ones", () => {
    const profiles = new Map<string, PayerProfile>([
      ["Exchange", { established: true, firstSeen: null, fundedBy: [], busy: true }],
      ["Client", { established: true, firstSeen: null, fundedBy: [], busy: false }],
    ]);
    const j = judgePayers(profiles, new Map([["Exchange", 200 * DAY], ["Client", 200 * DAY]]), new Set(["Me"]));
    expect(j.busyPayers).toEqual(["Exchange"]);
    expect(j.linked).toEqual([]);
    expect(j.newPayers).toEqual([]);
  });
});
