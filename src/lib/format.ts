export function money(minor: number | null, currency: string): string {
  if (minor == null) return "No price";
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency, currencyDisplay: "narrowSymbol", maximumFractionDigits: 0 }).format(minor / 100);
  } catch {
    return `${Math.round(minor / 100).toLocaleString("en")} ${currency}`;
  }
}

export function longDate(isoDay: string): string {
  return new Date(`${isoDay.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export function monthName(yyyyMm: string): string {
  return new Date(`${yyyyMm}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
}

/** Long addresses are shortened for reading; real names (sample data) pass through. */
export function shortAddress(value: string | null): string {
  if (!value) return "Unknown sender";
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value) ? `${value.slice(0, 4)}…${value.slice(-4)}` : value;
}

export function tokenAmount(amount: string): string {
  const n = Number(amount);
  if (!Number.isFinite(n)) return amount;
  return n.toLocaleString("en", { maximumFractionDigits: n >= 100 ? 2 : 6 });
}

/** Inclusive UTC day range ending today and reaching back `months` calendar months. */
export function lastMonths(months: number, now = new Date()): { from: string; to: string } {
  const to = now.toISOString().slice(0, 10);
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - months, now.getUTCDate() + 1));
  return { from: start.toISOString().slice(0, 10), to };
}
