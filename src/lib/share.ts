import type { Statement } from "./types";

/**
 * Everything a checker needs. A stamped statement is kept in a private store so
 * a short link can find it; the long form carries it inside the link itself.
 */
export interface Shared {
  statement: Statement;
  /** Signature of the Solana transaction that stamped the fingerprint. */
  tx: string;
  /** Which network holds that transaction. */
  network?: "devnet" | "mainnet";
  /**
   * Prosodos's own signature over the stamp text (base58). It can be checked
   * without any network, so the statement still checks out if the public
   * record is ever lost, for example when a test network is cleared.
   */
  seal?: string;
  /** The owner's signature over the ownership message (base58), absent for the sample. */
  ownerSig?: string;
}

const toB64Url = (bytes: Uint8Array) => {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const fromB64Url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream as unknown as ReadableWritablePair<Uint8Array, Uint8Array>);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

export async function pack(shared: Shared): Promise<string> {
  // Notes are explanatory text and not part of the fingerprint, so they stay out of the link.
  const slim = { ...shared, statement: { ...shared.statement, lines: shared.statement.lines.map((l) => ({ ...l, note: "" })) } };
  return toB64Url(await pipe(new TextEncoder().encode(JSON.stringify(slim)), new CompressionStream("deflate-raw")));
}

export async function unpack(packed: string): Promise<Shared> {
  const json = new TextDecoder().decode(await pipe(fromB64Url(packed), new DecompressionStream("deflate-raw")));
  return JSON.parse(json) as Shared;
}
