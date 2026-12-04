import { SOL_MINT, type Payment } from "../types";
import type { SolanaRpc } from "./rpc";

const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

interface TokenBalance {
  accountIndex: number;
  mint: string;
  owner?: string;
  uiTokenAmount: { amount: string; decimals: number };
}

/** The subset of a `getTransaction` (jsonParsed) response this module reads. */
export interface ParsedTx {
  blockTime: number | null;
  transaction: {
    signatures: string[];
    message: { accountKeys: { pubkey: string; signer: boolean }[] };
  };
  meta: {
    err: unknown;
    preBalances: number[];
    postBalances: number[];
    preTokenBalances?: TokenBalance[] | null;
    postTokenBalances?: TokenBalance[] | null;
  } | null;
}

/**
 * Pure: every asset whose balance for `wallet` went up in this transaction.
 * Works from the pre/post balances the validator recorded, so it does not
 * depend on which program moved the funds (transfers, streams, multisigs).
 */
export function extractIncoming(tx: ParsedTx, wallet: string): Payment[] {
  if (!tx.meta || tx.meta.err || tx.blockTime == null) return [];
  const signature = tx.transaction.signatures[0];
  if (!signature) return [];
  const keys = tx.transaction.message.accountKeys;
  const walletSigned = keys.some((k) => k.pubkey === wallet && k.signer);
  const kind: Payment["kind"] = walletSigned ? "self" : "received";
  const out: Payment[] = [];

  // Token balances, summed per (owner, mint) so several accounts net out.
  const deltas = new Map<string, { owner: string; mint: string; decimals: number; delta: bigint }>();
  const apply = (list: TokenBalance[] | null | undefined, sign: 1n | -1n) => {
    for (const b of list ?? []) {
      if (!b.owner) continue;
      const key = `${b.owner}|${b.mint}`;
      const cur = deltas.get(key) ?? { owner: b.owner, mint: b.mint, decimals: b.uiTokenAmount.decimals, delta: 0n };
      cur.delta += sign * BigInt(b.uiTokenAmount.amount);
      deltas.set(key, cur);
    }
  };
  apply(tx.meta.postTokenBalances, 1n);
  apply(tx.meta.preTokenBalances, -1n);

  for (const d of deltas.values()) {
    if (d.owner !== wallet || d.delta <= 0n) continue;
    let sender: string | null = null;
    let most = 0n;
    for (const other of deltas.values()) {
      if (other.mint === d.mint && other.owner !== wallet && other.delta < most) {
        most = other.delta;
        sender = other.owner;
      }
    }
    out.push({ signature, blockTime: tx.blockTime, mint: d.mint, rawAmount: d.delta.toString(), decimals: d.decimals, sender, kind });
  }

  // Native SOL.
  const idx = keys.findIndex((k) => k.pubkey === wallet);
  if (idx >= 0) {
    const pre = tx.meta.preBalances[idx];
    const post = tx.meta.postBalances[idx];
    if (pre != null && post != null && post > pre) {
      let sender: string | null = null;
      let most = 0;
      keys.forEach((k, i) => {
        const d = (tx.meta!.postBalances[i] ?? 0) - (tx.meta!.preBalances[i] ?? 0);
        if (i !== idx && d < most) {
          most = d;
          sender = k.pubkey;
        }
      });
      out.push({ signature, blockTime: tx.blockTime, mint: SOL_MINT, rawAmount: String(post - pre), decimals: 9, sender, kind });
    }
  }
  return out;
}

/**
 * Pure: who did the wallet itself pay in this transaction? Used to spot money
 * going round in a circle (you pay a second wallet, it "pays" you back).
 */
export function extractPaidOut(tx: ParsedTx, wallet: string): string[] {
  if (!tx.meta || tx.meta.err) return [];
  const keys = tx.transaction.message.accountKeys;
  if (!keys.some((k) => k.pubkey === wallet && k.signer)) return [];
  const out = new Set<string>();

  const deltas = new Map<string, { owner: string; mint: string; delta: bigint }>();
  const apply = (list: TokenBalance[] | null | undefined, sign: 1n | -1n) => {
    for (const b of list ?? []) {
      if (!b.owner) continue;
      const key = `${b.owner}|${b.mint}`;
      const cur = deltas.get(key) ?? { owner: b.owner, mint: b.mint, delta: 0n };
      cur.delta += sign * BigInt(b.uiTokenAmount.amount);
      deltas.set(key, cur);
    }
  };
  apply(tx.meta.postTokenBalances, 1n);
  apply(tx.meta.preTokenBalances, -1n);
  const sentMints = new Set([...deltas.values()].filter((d) => d.owner === wallet && d.delta < 0n).map((d) => d.mint));
  for (const d of deltas.values()) if (d.owner !== wallet && d.delta > 0n && sentMints.has(d.mint)) out.add(d.owner);

  const idx = keys.findIndex((k) => k.pubkey === wallet);
  const mine = idx >= 0 ? (tx.meta.postBalances[idx] ?? 0) - (tx.meta.preBalances[idx] ?? 0) : 0;
  // More than the network fee left the wallet, so someone was paid in SOL.
  if (mine < -20_000) {
    keys.forEach((k, i) => {
      const d = (tx.meta!.postBalances[i] ?? 0) - (tx.meta!.preBalances[i] ?? 0);
      if (i !== idx && d > 0) out.add(k.pubkey);
    });
  }
  return [...out];
}

export interface CollectOptions {
  /** Hard cap on transactions fetched, to keep one request bounded. */
  maxTransactions?: number;
  concurrency?: number;
}

export interface CollectResult {
  payments: Payment[];
  /** True when the cap was hit and older activity in the period was skipped. */
  truncated: boolean;
  accountsScanned: number;
  /** How many transactions were fetched and read. */
  transactions: number;
  /** Everyone the wallet itself paid in the period. */
  paidOut: string[];
}

interface SigInfo {
  signature: string;
  blockTime: number | null;
  err: unknown;
}

/**
 * Network: find every transaction in [fromTs, toTs] that touched the wallet or
 * one of its token accounts, and extract balance increases.
 *
 * Token transfers address the recipient's token account, not the wallet, so
 * scanning the wallet address alone would miss most token payments.
 * Limitation: token accounts that were later closed are no longer listed, so
 * payments into them are not found.
 */
export async function collectIncoming(
  rpc: SolanaRpc,
  wallet: string,
  fromTs: number,
  toTs: number,
  opts: CollectOptions = {},
): Promise<CollectResult> {
  const maxTransactions = opts.maxTransactions ?? 1000;
  const concurrency = opts.concurrency ?? 4;

  const addresses = new Set<string>([wallet]);
  for (const programId of [TOKEN_PROGRAM, TOKEN_2022_PROGRAM]) {
    const res = await rpc.call<{ value: { pubkey: string }[] }>("getTokenAccountsByOwner", [
      wallet,
      { programId },
      { encoding: "jsonParsed" },
    ]);
    for (const acc of res.value) addresses.add(acc.pubkey);
  }

  const wanted = new Map<string, number>();
  for (const address of addresses) {
    let before: string | undefined;
    for (;;) {
      const page = await rpc.call<SigInfo[]>("getSignaturesForAddress", [address, { limit: 1000, ...(before ? { before } : {}) }]);
      if (page.length === 0) break;
      let reachedStart = false;
      for (const s of page) {
        if (s.blockTime == null) continue;
        if (s.blockTime < fromTs) {
          reachedStart = true;
          break;
        }
        if (s.blockTime <= toTs && !s.err) wanted.set(s.signature, s.blockTime);
      }
      if (reachedStart || page.length < 1000) break;
      before = page[page.length - 1]!.signature;
    }
  }

  // Newest first, then cap.
  const ordered = [...wanted.entries()].sort((a, b) => b[1] - a[1]).map(([sig]) => sig);
  const truncated = ordered.length > maxTransactions;
  const queue = ordered.slice(0, maxTransactions);

  const payments: Payment[] = [];
  const paidOut = new Set<string>();
  let cursor = 0;
  const worker = async () => {
    for (;;) {
      const sig = queue[cursor++];
      if (!sig) return;
      const tx = await rpc.call<ParsedTx | null>("getTransaction", [
        sig,
        { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "finalized" },
      ]);
      if (tx) {
        payments.push(...extractIncoming(tx, wallet));
        for (const who of extractPaidOut(tx, wallet)) paidOut.add(who);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, queue.length || 1) }, worker));

  payments.sort((a, b) => a.blockTime - b.blockTime || a.signature.localeCompare(b.signature));
  return { payments, truncated, accountsScanned: addresses.size, transactions: queue.length, paidOut: [...paidOut] };
}
