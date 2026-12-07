/** The exact words a wallet owner signs. Free to sign: it is a message, not a transaction. */
export const ownershipMessage = (wallet: string, fingerprint: string) => `Prosodos\n\nI confirm that wallet ${wallet} is mine.\n\nStatement: ${fingerprint}`;

/** What gets written to Solana when a statement is stamped. */
export const memoText = (s: { wallet: string; fingerprint: string; sample: boolean }) => `prosodos:1:${s.sample ? "sample" : "owner"}:${s.wallet}:${s.fingerprint}`;

export function parseMemo(text: string): { kind: "sample" | "owner"; wallet: string; fingerprint: string } | null {
  const m = /^prosodos:1:(sample|owner):([A-Za-z0-9-]{1,64}):([0-9a-f]{64})$/.exec(text.trim());
  return m ? { kind: m[1] as "sample" | "owner", wallet: m[2]!, fingerprint: m[3]! } : null;
}

export type StampNetwork = "devnet" | "mainnet";

export const explorerTx = (signature: string, network: StampNetwork = "devnet") => `https://explorer.solana.com/tx/${signature}${network === "devnet" ? "?cluster=devnet" : ""}`;

/** Words for people: which network the public record sits on. */
export const networkLabel = (network: StampNetwork = "devnet") => (network === "mainnet" ? "Solana main network" : "Solana test network");
