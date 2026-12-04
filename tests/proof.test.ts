import { describe, expect, it } from "vitest";
import { base58Decode, base58Encode } from "@/lib/base58";
import { memoText, ownershipMessage, parseMemo } from "@/lib/proof";
import { publicKeyFromSeed, signDetached, verifyDetached } from "@/lib/server/ed25519";
import { pack, unpack } from "@/lib/share";
import { sampleStatement } from "@/lib/sample";
import { extractPaidOut, type ParsedTx } from "@/lib/solana/incoming";
import { MEMO_PROGRAM, memoMessage, signedTransaction } from "@/lib/solana/memo";

const hex = (s: string) => Uint8Array.from(Buffer.from(s, "hex"));

describe("ed25519", () => {
  // RFC 8032, section 7.1, test 1 and test 2.
  it("matches the published test vectors", () => {
    const seed1 = hex("9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60");
    expect(Buffer.from(publicKeyFromSeed(seed1)).toString("hex")).toBe("d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a");
    expect(Buffer.from(signDetached(seed1, new Uint8Array())).toString("hex")).toBe(
      "e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e065224901555fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b",
    );
    const seed2 = hex("4ccd089b28ff96da9db6c346ec114e0f5b8a319f35aba624da8cf6ed4fb8a6fb");
    const pub2 = publicKeyFromSeed(seed2);
    const sig2 = signDetached(seed2, hex("72"));
    expect(Buffer.from(sig2).toString("hex").slice(0, 32)).toBe("92a009a9f0d4cab8720e820b5f642540");
    expect(verifyDetached(pub2, hex("72"), sig2)).toBe(true);
    expect(verifyDetached(pub2, hex("73"), sig2)).toBe(false);
    expect(verifyDetached(publicKeyFromSeed(seed1), hex("72"), sig2)).toBe(false);
    expect(verifyDetached(pub2, hex("72"), sig2.slice(0, 63))).toBe(false);
  });

  it("rejects an ownership signature made for a different statement or wallet", () => {
    const seed = hex("4ccd089b28ff96da9db6c346ec114e0f5b8a319f35aba624da8cf6ed4fb8a6fb");
    const wallet = base58Encode(publicKeyFromSeed(seed));
    const enc = (s: string) => new TextEncoder().encode(s);
    const sig = signDetached(seed, enc(ownershipMessage(wallet, "a".repeat(64))));
    expect(verifyDetached(base58Decode(wallet)!, enc(ownershipMessage(wallet, "a".repeat(64))), sig)).toBe(true);
    expect(verifyDetached(base58Decode(wallet)!, enc(ownershipMessage(wallet, "b".repeat(64))), sig)).toBe(false);
  });
});

describe("base58", () => {
  it("round-trips, including leading zeros", () => {
    for (const s of [MEMO_PROGRAM, "11111111111111111111111111111111", "So11111111111111111111111111111111111111112"]) expect(base58Encode(base58Decode(s)!)).toBe(s);
  });
});

describe("memo transaction", () => {
  it("lays out a one-instruction legacy message exactly", () => {
    const payer = new Uint8Array(32).fill(7);
    const blockhash = new Uint8Array(32).fill(9);
    const msg = memoMessage(payer, blockhash, "hi");
    expect([...msg.subarray(0, 4)]).toEqual([1, 0, 1, 2]); // header + two account keys
    expect([...msg.subarray(4, 36)]).toEqual([...payer]);
    expect(base58Encode(msg.subarray(36, 68))).toBe(MEMO_PROGRAM);
    expect([...msg.subarray(68, 100)]).toEqual([...blockhash]);
    expect([...msg.subarray(100)]).toEqual([1, 1, 0, 2, 104, 105]); // 1 instruction, program #1, 0 accounts, 2 bytes "hi"
    const tx = signedTransaction(new Uint8Array(64).fill(1), msg);
    expect(tx.length).toBe(1 + 64 + msg.length);
    expect(tx[0]).toBe(1);
  });
  it("uses two length bytes for memos of 128 bytes or more", () => {
    const msg = memoMessage(new Uint8Array(32), new Uint8Array(32), "x".repeat(130));
    expect([...msg.subarray(103, 105)]).toEqual([0x82, 0x01]);
    expect(() => memoMessage(new Uint8Array(32), new Uint8Array(32), "x".repeat(501))).toThrow();
  });
});

describe("stamp text", () => {
  it("round-trips and rejects anything else", () => {
    const fp = "ab".repeat(32);
    expect(parseMemo(memoText({ wallet: "So11111111111111111111111111111111111111112", fingerprint: fp, sample: false }))).toEqual({ kind: "owner", wallet: "So11111111111111111111111111111111111111112", fingerprint: fp });
    expect(parseMemo(memoText({ wallet: "sample-wallet", fingerprint: fp, sample: true }))?.kind).toBe("sample");
    expect(parseMemo(`prosodos:1:owner:W:${fp}:extra`)).toBeNull();
    expect(parseMemo("hello")).toBeNull();
  });
});

describe("share link", () => {
  it("carries the whole statement and stays small", async () => {
    const statement = await sampleStatement();
    const packed = await pack({ statement, tx: "T".repeat(88) });
    expect(packed).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(packed.length).toBeLessThan(2500);
    const back = await unpack(packed);
    expect(back.tx).toBe("T".repeat(88));
    expect(back.statement.fingerprint).toBe(statement.fingerprint);
    expect(back.statement.totals).toEqual(statement.totals);
    expect(back.statement.lines.length).toBe(statement.lines.length);
  });
});

describe("extractPaidOut", () => {
  const tx = (signerIsWallet: boolean): ParsedTx => ({
    blockTime: 1,
    transaction: { signatures: ["s"], message: { accountKeys: [{ pubkey: "W", signer: signerIsWallet }, { pubkey: "Friend", signer: !signerIsWallet }, { pubkey: "a1", signer: false }, { pubkey: "a2", signer: false }] } },
    meta: {
      err: null,
      preBalances: [10_000_000, 0, 0, 0],
      postBalances: [9_995_000, 0, 0, 0],
      preTokenBalances: [{ accountIndex: 2, mint: "M", owner: "W", uiTokenAmount: { amount: "900", decimals: 6 } }],
      postTokenBalances: [{ accountIndex: 2, mint: "M", owner: "W", uiTokenAmount: { amount: "100", decimals: 6 } }, { accountIndex: 3, mint: "M", owner: "Second", uiTokenAmount: { amount: "800", decimals: 6 } }],
    },
  });
  it("names who the wallet paid, and only in transactions it signed", () => {
    expect(extractPaidOut(tx(true), "W")).toEqual(["Second"]);
    expect(extractPaidOut(tx(false), "W")).toEqual([]);
  });
  it("sees SOL payments but ignores plain network fees", () => {
    const t = tx(true);
    t.meta!.preTokenBalances = [];
    t.meta!.postTokenBalances = [];
    expect(extractPaidOut(t, "W")).toEqual([]);
    t.meta!.postBalances = [4_995_000, 5_000_000, 0, 0];
    expect(extractPaidOut(t, "W")).toEqual(["Friend"]);
  });
});
