import { extractIncoming, type ParsedTx } from "./incoming";
import type { SolanaRpc } from "./rpc";

export interface PayerProfile {
  /** True when the payer wallet has a long history, so it was clearly not made just to pay this wallet. */
  established: boolean;
  /** Unix seconds of the payer wallet's first ever transaction, when its whole history was short enough to read. */
  firstSeen: number | null;
  /** Who put money into the payer wallet in its earliest transactions. */
  fundedBy: string[];
  /** True when the wallet's latest transactions all fall within one hour: an exchange, a payment service or a bot. */
  busy: boolean;
}

interface SigInfo {
  signature: string;
  blockTime: number | null;
  err: unknown;
}

/** A wallet whose latest 25 transactions fit inside this window is far busier than any person. */
export const BUSY_WINDOW_SEC = 3600;

/** Pure: read a payer's profile from its signature list (newest first) and its earliest transactions. */
export function profileFrom(payer: string, sigs: SigInfo[], depth: number, earliest: ParsedTx[]): PayerProfile {
  const times = sigs.map((s) => s.blockTime).filter((t): t is number => t != null);
  if (sigs.length >= depth) {
    const busy = times.length >= depth && Math.max(...times) - Math.min(...times) < BUSY_WINDOW_SEC;
    return { established: true, firstSeen: null, fundedBy: [], busy };
  }
  const fundedBy = new Set<string>();
  for (const tx of earliest) for (const p of extractIncoming(tx, payer)) if (p.sender) fundedBy.add(p.sender);
  return { established: false, firstSeen: times.length ? Math.min(...times) : null, fundedBy: [...fundedBy], busy: false };
}

/**
 * Look at who is paying. A wallet with a long history is an ordinary payer.
 * A wallet with only a handful of transactions gets its origin traced: when
 * was it first used, and who funded it. That is how money sent round a circle
 * through a middle wallet shows up.
 *
 * One call per payer, plus up to `trace` more for short-lived ones.
 */
export async function profilePayers(rpc: SolanaRpc, payers: string[], opts: { max?: number; depth?: number; trace?: number; workers?: number; deadline?: number } = {}): Promise<{ profiles: Map<string, PayerProfile>; skipped: number }> {
  const max = opts.max ?? 12;
  const depth = opts.depth ?? 25;
  const trace = opts.trace ?? 3;
  const chosen = payers.slice(0, max);
  const profiles = new Map<string, PayerProfile>();
  let cursor = 0;
  const worker = async () => {
    for (;;) {
      if (opts.deadline != null && Date.now() > opts.deadline) return;
      const payer = chosen[cursor++];
      if (!payer) return;
      try {
        const sigs = await rpc.call<SigInfo[]>("getSignaturesForAddress", [payer, { limit: depth }]);
        const earliest: ParsedTx[] = [];
        if (sigs.length < depth) {
          for (const s of sigs.filter((x) => !x.err).slice(-trace)) {
            const tx = await rpc.call<ParsedTx | null>("getTransaction", [s.signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "finalized" }]);
            if (tx) earliest.push(tx);
          }
        }
        profiles.set(payer, profileFrom(payer, sigs, depth, earliest));
      } catch {
        // A payer we could not look up is simply left unprofiled; the statement says how many.
      }
    }
  };
  await Promise.all(Array.from({ length: opts.workers ?? 4 }, worker));
  return { profiles, skipped: payers.length - profiles.size };
}

/** How recently a payer wallet must have been created, before its first payment, to be called new. */
export const NEW_PAYER_DAYS = 30;

/**
 * Pure: decide what each payer profile means for the statement.
 * `own` is the wallet itself plus everyone it paid in the period.
 */
export function judgePayers(profiles: Map<string, PayerProfile>, firstPaid: Map<string, number>, own: Set<string>): { linked: string[]; newPayers: string[]; busyPayers: string[] } {
  const linked: string[] = [];
  const newPayers: string[] = [];
  const busyPayers: string[] = [];
  for (const [payer, profile] of profiles) {
    if (profile.busy) busyPayers.push(payer);
    if (profile.fundedBy.some((f) => own.has(f))) linked.push(payer);
    else if (!profile.established && profile.firstSeen != null && (firstPaid.get(payer) ?? 0) - profile.firstSeen < NEW_PAYER_DAYS * 86_400) newPayers.push(payer);
  }
  return { linked, newPayers, busyPayers };
}
