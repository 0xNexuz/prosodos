import { describe, expect, it } from "vitest";
import { isSolanaAddress } from "@/lib/base58";
import { extractIncoming, type ParsedTx } from "@/lib/solana/incoming";
import { SOL_MINT } from "@/lib/types";

const WALLET = "WalletOwner";
const CLIENT = "ClientOwner";
const MINT = "MintA";

const bal = (accountIndex: number, owner: string, amount: string, mint = MINT) => ({ accountIndex, mint, owner, uiTokenAmount: { amount, decimals: 6 } });

function tx(over: Partial<ParsedTx["meta"] & object> = {}, signer = CLIENT, err: unknown = null): ParsedTx {
  return {
    blockTime: 1_780_000_000,
    transaction: {
      signatures: ["sig1"],
      message: {
        accountKeys: [
          { pubkey: CLIENT, signer: signer === CLIENT },
          { pubkey: WALLET, signer: signer === WALLET },
          { pubkey: "ata-client", signer: false },
          { pubkey: "ata-wallet", signer: false },
        ],
      },
    },
    meta: { err, preBalances: [5_000_000, 1_000_000, 0, 0], postBalances: [4_995_000, 1_000_000, 0, 0], preTokenBalances: [], postTokenBalances: [], ...over },
  };
}

describe("extractIncoming", () => {
  it("finds a token payment someone else sent, with its sender", () => {
    const out = extractIncoming(
      tx({ preTokenBalances: [bal(2, CLIENT, "9000000"), bal(3, WALLET, "1000000")], postTokenBalances: [bal(2, CLIENT, "7800000"), bal(3, WALLET, "2200000")] }),
      WALLET,
    );
    expect(out).toEqual([{ signature: "sig1", blockTime: 1_780_000_000, mint: MINT, rawAmount: "1200000", decimals: 6, sender: CLIENT, kind: "received" }]);
  });

  it("handles a first payment into a brand-new token account", () => {
    const out = extractIncoming(tx({ preTokenBalances: [bal(2, CLIENT, "500")], postTokenBalances: [bal(2, CLIENT, "0"), bal(3, WALLET, "500")] }), WALLET);
    expect(out).toHaveLength(1);
    expect(out[0]!.rawAmount).toBe("500");
  });

  it("marks transactions the wallet signed as self, so swaps are not income", () => {
    const out = extractIncoming(
      tx({ preTokenBalances: [bal(2, "PoolOwner", "100"), bal(3, WALLET, "0")], postTokenBalances: [bal(2, "PoolOwner", "40"), bal(3, WALLET, "60")] }, WALLET),
      WALLET,
    );
    expect(out[0]!.kind).toBe("self");
  });

  it("finds native SOL payments", () => {
    const out = extractIncoming(tx({ preBalances: [9_000_000_000, 1_000_000, 0, 0], postBalances: [6_499_995_000, 2_501_000_000, 0, 0] }), WALLET);
    expect(out).toEqual([{ signature: "sig1", blockTime: 1_780_000_000, mint: SOL_MINT, rawAmount: "2500000000", decimals: 9, sender: CLIENT, kind: "received" }]);
  });

  it("ignores outgoing transfers, failed transactions and other people's balances", () => {
    expect(extractIncoming(tx({ preTokenBalances: [bal(3, WALLET, "900")], postTokenBalances: [bal(3, WALLET, "100")] }), WALLET)).toEqual([]);
    expect(extractIncoming(tx({ preTokenBalances: [bal(3, WALLET, "0")], postTokenBalances: [bal(3, WALLET, "100")] }, CLIENT, { InstructionError: [0, "Custom"] }), WALLET)).toEqual([]);
    expect(extractIncoming(tx({ preTokenBalances: [bal(2, CLIENT, "0")], postTokenBalances: [bal(2, CLIENT, "100")] }), WALLET)).toEqual([]);
  });

  it("nets several token accounts of the same owner", () => {
    const out = extractIncoming(
      tx({ preTokenBalances: [bal(2, WALLET, "100"), bal(3, WALLET, "0")], postTokenBalances: [bal(2, WALLET, "0"), bal(3, WALLET, "100")] }, WALLET),
      WALLET,
    );
    expect(out).toEqual([]);
  });
});

describe("isSolanaAddress", () => {
  it("accepts real-shaped addresses and rejects everything else", () => {
    expect(isSolanaAddress("So11111111111111111111111111111111111111112")).toBe(true);
    expect(isSolanaAddress("11111111111111111111111111111111")).toBe(true);
    expect(isSolanaAddress("0x06da0fd433c1a5d7a4faa01111c044910a184553")).toBe(false);
    expect(isSolanaAddress("So1111111111111111111111111111111111111111O")).toBe(false);
    expect(isSolanaAddress("short")).toBe(false);
    expect(isSolanaAddress("")).toBe(false);
  });
});
