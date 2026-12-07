/**
 * Statements stamped in this browser, so their link and PDF can be found again.
 * Kept on the device only: there are no accounts, and nothing here is sent anywhere.
 */
export interface RecentStatement {
  /** Short name of the stamped statement: the part after /s/ in its link. */
  id: string;
  wallet: string;
  currency: string;
  /** Income received, in minor units of the currency. */
  totalMinor: number | null;
  from: string;
  to: string;
  /** When it was stamped, as an ISO time. */
  at: string;
  sample: boolean;
}

export const RECENT_KEY = "prosodos:recent:v1";
export const RECENT_MAX = 12;
/** Same shape the server accepts for a short link name. */
const ID_RE = /^[1-9A-HJ-NP-Za-km-z]{8,16}$/;

function isEntry(v: unknown): v is RecentStatement {
  if (!v || typeof v !== "object") return false;
  const e = v as Record<string, unknown>;
  return (
    typeof e.id === "string" &&
    ID_RE.test(e.id) &&
    typeof e.wallet === "string" &&
    typeof e.currency === "string" &&
    (e.totalMinor === null || typeof e.totalMinor === "number") &&
    typeof e.from === "string" &&
    typeof e.to === "string" &&
    typeof e.at === "string" &&
    typeof e.sample === "boolean"
  );
}

/** Reads a saved list, dropping anything that is not a well-formed entry. */
export function parseRecent(raw: string | null): RecentStatement[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? v.filter(isEntry).slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

/** Newest first, one entry per statement, at most RECENT_MAX. */
export function addRecent(list: RecentStatement[], entry: RecentStatement): RecentStatement[] {
  if (!isEntry(entry)) return list;
  return [entry, ...list.filter((e) => e.id !== entry.id)].slice(0, RECENT_MAX);
}

export function removeRecent(list: RecentStatement[], id: string): RecentStatement[] {
  return list.filter((e) => e.id !== id);
}

/** Browser storage can be switched off or full; the list is a convenience, so failures are silent. */
export function readRecent(): RecentStatement[] {
  try {
    return parseRecent(window.localStorage.getItem(RECENT_KEY));
  } catch {
    return [];
  }
}

export function writeRecent(list: RecentStatement[]): void {
  try {
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(list));
    window.dispatchEvent(new Event("prosodos:recent"));
  } catch {
    /* nothing to do */
  }
}
