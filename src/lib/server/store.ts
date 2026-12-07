import { createHash } from "node:crypto";
import { get, put } from "@vercel/blob";
import { base58Encode } from "@/lib/base58";
import type { Shared } from "@/lib/share";

/**
 * Stamped statements are kept so a short link can find them. Only statements
 * the owner chose to stamp are kept; the store is private and is read only by
 * this server.
 */
export const ID_RE = /^[1-9A-HJ-NP-Za-km-z]{8,16}$/;
export const storageReady = () => !!process.env.BLOB_READ_WRITE_TOKEN;
const pathOf = (id: string) => `s/${id}.json`;

/** A short name for a stamp, taken from its transaction so stamping twice gives the same link. */
export function shortId(tx: string): string {
  return base58Encode(createHash("sha256").update(`prosodos:link:v1:${tx}`).digest().subarray(0, 8));
}

/** Keep a stamped statement. Returns its short name, or null when storage is not set up or fails. */
export async function saveShared(shared: Shared): Promise<string | null> {
  if (!storageReady()) return null;
  try {
    const id = shortId(shared.tx);
    await put(pathOf(id), JSON.stringify(shared), { access: "private", addRandomSuffix: false, allowOverwrite: true, contentType: "application/json" });
    return id;
  } catch (err) {
    console.error("[store] save failed", err instanceof Error ? err.message : err);
    return null;
  }
}

export async function loadShared(id: string): Promise<Shared | null> {
  if (!storageReady() || !ID_RE.test(id)) return null;
  const found = await get(pathOf(id), { access: "private" });
  if (!found || found.statusCode !== 200) return null;
  return JSON.parse(await new Response(found.stream).text()) as Shared;
}

/** Write and read back a small note, to prove storage works. */
export async function storageProbe(): Promise<string> {
  if (!storageReady()) throw new Error("Storage is not connected, so share links fall back to the long form.");
  const stamp = new Date().toISOString();
  // A different note for every minute of the day: reading back a note that was just overwritten can return the old copy for up to a minute.
  const at = new Date();
  const path = `health/probe-${at.getUTCHours() * 60 + at.getUTCMinutes()}.json`;
  await put(path, JSON.stringify({ stamp }), { access: "private", addRandomSuffix: false, allowOverwrite: true, contentType: "application/json" });
  const back = await get(path, { access: "private" });
  if (!back || back.statusCode !== 200) throw new Error("The note was written but could not be read back.");
  const text = await new Response(back.stream).text();
  if (!text.includes(stamp)) throw new Error("The note read back was not the one just written.");
  return "wrote and read back a note in the private store";
}
