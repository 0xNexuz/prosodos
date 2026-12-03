"use client";

import { useRef, useState } from "react";
import { StatementView } from "@/components/StatementView";
import { lastMonths } from "@/lib/format";
import { withExclusions } from "@/lib/statement";
import type { Statement } from "@/lib/types";

const CURRENCIES: [string, string][] = [
  ["NGN", "Nigerian naira (NGN)"],
  ["USD", "US dollar (USD)"],
  ["EUR", "Euro (EUR)"],
  ["GBP", "British pound (GBP)"],
  ["PHP", "Philippine peso (PHP)"],
  ["MYR", "Malaysian ringgit (MYR)"],
  ["CAD", "Canadian dollar (CAD)"],
  ["AUD", "Australian dollar (AUD)"],
];

export default function Home() {
  const [wallet, setWallet] = useState("");
  const [currency, setCurrency] = useState("NGN");
  const [months, setMonths] = useState(6);
  const [base, setBase] = useState<Statement | null>(null);
  const [shown, setShown] = useState<Statement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const excluded = useRef(new Set<string>());
  const resultRef = useRef<HTMLDivElement>(null);

  async function load(query: string) {
    setBusy(true);
    setError(null);
    setBase(null);
    setShown(null);
    excluded.current = new Set();
    try {
      const res = await fetch(`/api/statement?${query}`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Something went wrong. Please try again.");
      setBase(body as Statement);
      setShown(body as Statement);
      requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function toggle(id: string) {
    if (!base) return;
    if (excluded.current.has(id)) excluded.current.delete(id);
    else excluded.current.add(id);
    setShown(await withExclusions(base, excluded.current));
  }

  return (
    <main className="wrap">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <path d="M2 11V3h5.2a2.8 2.8 0 0 1 0 5.6H2" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        Prosodos
      </div>

      <section className="hero">
        <h1>Paid in crypto? Prove what you earn.</h1>
        <p>Get an income statement in your own currency that a landlord, bank or embassy can check for themselves. Nothing to install, and we never ask for access to your money.</p>
      </section>

      <form
        className="ask"
        onSubmit={(e) => {
          e.preventDefault();
          const p = lastMonths(months);
          void load(`wallet=${encodeURIComponent(wallet.trim())}&currency=${currency}&from=${p.from}&to=${p.to}`);
        }}
      >
        <div className="field">
          <label htmlFor="wallet">Your Solana wallet address</label>
          <input id="wallet" value={wallet} onChange={(e) => setWallet(e.target.value)} placeholder="Paste the address you get paid to" autoComplete="off" spellCheck={false} required />
        </div>
        <div className="row">
          <div className="field">
            <label htmlFor="currency">Show amounts in</label>
            <select id="currency" value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {CURRENCIES.map(([code, name]) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="period">Period</label>
            <select id="period" value={months} onChange={(e) => setMonths(Number(e.target.value))}>
              <option value={3}>Last 3 months</option>
              <option value={6}>Last 6 months</option>
              <option value={12}>Last 12 months</option>
            </select>
          </div>
          <button className="btn" disabled={busy}>
            {busy ? "Reading payments…" : "Create statement"}
          </button>
        </div>
        <button type="button" className="link-btn" onClick={() => void load("sample=1")} disabled={busy}>
          No wallet to hand? See a sample statement
        </button>
      </form>

      {!shown && !busy && (
        <ol className="steps">
          <li>
            <strong>Paste your address</strong>
            We read the payments other people sent you. It is public information, so no password or connection is needed.
          </li>
          <li>
            <strong>See what each was worth</strong>
            Every payment is valued in your currency at the price on the day it arrived.
          </li>
          <li>
            <strong>Keep only your income</strong>
            Untick anything that was not income. The total updates straight away.
          </li>
        </ol>
      )}

      <div ref={resultRef}>
        {busy && (
          <div className="working" role="status">
            Reading your payments and looking up the price for each day. Busy wallets can take up to a minute.
            <div className="bar-load" />
          </div>
        )}
        {error && (
          <p className="notice error" role="alert">
            {error}
          </p>
        )}
        {shown && <StatementView statement={shown} onToggle={(id) => void toggle(id)} />}
      </div>

      <p className="site-foot">Price data by CoinGecko. Payments read from the Solana network.</p>
    </main>
  );
}
