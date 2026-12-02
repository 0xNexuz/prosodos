"use client";

import { useState } from "react";
import type { Statement } from "@/lib/types";

// Milestone 1 screen: functional and plain. The designed interface, PDF and
// verify page arrive in the next milestones.

const money = (minor: number | null, currency: string) =>
  minor == null ? "No price" : new Intl.NumberFormat("en", { style: "currency", currency, maximumFractionDigits: 0 }).format(minor / 100);

const TAG: Record<string, { label: string; color: string }> = {
  solid: { label: "Counted", color: "#1f7a4d" },
  thin: { label: "Not counted: thin market", color: "#a05a00" },
  unpriced: { label: "Not counted: no price", color: "#8a2c2c" },
};

export default function Home() {
  const [wallet, setWallet] = useState("");
  const [currency, setCurrency] = useState("NGN");
  const [statement, setStatement] = useState<Statement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function load(query: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/statement?${query}`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Something went wrong.");
      setStatement(body as Statement);
    } catch (e) {
      setStatement(null);
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main style={{ maxWidth: 860, margin: "0 auto", padding: "48px 20px 80px" }}>
      <h1 style={{ fontSize: 34, margin: 0 }}>Prosodos</h1>
      <p style={{ fontSize: 18, maxWidth: 620, lineHeight: 1.5 }}>
        Paid in crypto? Get an income statement in your own currency that a landlord, bank or embassy can check for themselves.
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void load(`wallet=${encodeURIComponent(wallet.trim())}&currency=${currency}`);
        }}
        style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 24 }}
      >
        <label style={{ flex: "1 1 320px" }}>
          <span style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Your Solana wallet address</span>
          <input value={wallet} onChange={(e) => setWallet(e.target.value)} placeholder="Paste address" required style={{ width: "100%", padding: 12, fontSize: 15, boxSizing: "border-box", border: "1px solid #c9c6bd", borderRadius: 8 }} />
        </label>
        <label>
          <span style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Currency</span>
          <select value={currency} onChange={(e) => setCurrency(e.target.value)} style={{ padding: 12, fontSize: 15, border: "1px solid #c9c6bd", borderRadius: 8 }}>
            {["NGN", "USD", "EUR", "GBP", "PHP", "MYR", "CAD", "AUD"].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <button disabled={busy} style={{ alignSelf: "end", padding: "12px 18px", fontSize: 15, background: "#16181d", color: "#fff", border: 0, borderRadius: 8, cursor: "pointer" }}>
          {busy ? "Reading payments…" : "Create statement"}
        </button>
      </form>
      <button onClick={() => void load("sample=1")} disabled={busy} style={{ marginTop: 10, background: "none", border: 0, padding: 0, color: "#2b4c9b", textDecoration: "underline", cursor: "pointer", fontSize: 14 }}>
        No wallet handy? See a sample statement
      </button>

      {error && <p role="alert" style={{ marginTop: 24, padding: 14, background: "#fbe9e7", borderRadius: 8 }}>{error}</p>}

      {statement && (
        <section style={{ marginTop: 32, background: "#fff", borderRadius: 12, padding: 24, border: "1px solid #e3e0d7" }}>
          {statement.warnings.map((w) => (
            <p key={w} style={{ margin: "0 0 12px", padding: 10, background: "#fff6dd", borderRadius: 6, fontSize: 14 }}>{w}</p>
          ))}
          <p style={{ margin: 0, fontSize: 13, color: "#5c6068" }}>
            Income received, {statement.period.from} to {statement.period.to}
          </p>
          <p style={{ margin: "4px 0 0", fontSize: 40, fontWeight: 700 }}>{money(statement.totals.verifiedMinor, statement.currency)}</p>
          <p style={{ margin: "8px 0 0", fontSize: 14, color: "#5c6068" }}>
            Income in {statement.stability.monthsWithIncome} of {statement.stability.monthsInPeriod} months · average month {money(statement.stability.averageMonthMinor, statement.currency)} · lowest month {money(statement.stability.lowestMonthMinor, statement.currency)}
          </p>

          <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 24, fontSize: 14 }}>
            <thead>
              <tr style={{ textAlign: "left", borderBottom: "1px solid #e3e0d7" }}>
                <th style={{ padding: "8px 6px" }}>Date</th>
                <th style={{ padding: "8px 6px" }}>Received</th>
                <th style={{ padding: "8px 6px", textAlign: "right" }}>Value that day</th>
                <th style={{ padding: "8px 6px" }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {statement.lines.map((l) => (
                <tr key={l.id} style={{ borderBottom: "1px solid #f0eee7" }} title={l.note}>
                  <td style={{ padding: "8px 6px", whiteSpace: "nowrap" }}>{l.receivedAt.slice(0, 10)}</td>
                  <td style={{ padding: "8px 6px" }}>{Number(l.amount).toLocaleString("en")} {l.symbol}</td>
                  <td style={{ padding: "8px 6px", textAlign: "right" }}>{money(l.valueMinor, statement.currency)}</td>
                  <td style={{ padding: "8px 6px", color: TAG[l.confidence]?.color }}>{TAG[l.confidence]?.label}</td>
                </tr>
              ))}
              {statement.lines.length === 0 && (
                <tr>
                  <td colSpan={4} style={{ padding: 16, color: "#5c6068" }}>No payments from other people were found in this period.</td>
                </tr>
              )}
            </tbody>
          </table>
          <p style={{ marginTop: 16, fontSize: 12, color: "#5c6068", wordBreak: "break-all" }}>Statement fingerprint: {statement.fingerprint}</p>
          <p style={{ margin: 0, fontSize: 12, color: "#5c6068" }}>Price data by CoinGecko. Payments read from Solana.</p>
        </section>
      )}
    </main>
  );
}
