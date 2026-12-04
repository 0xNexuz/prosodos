"use client";

import { useRef, useState } from "react";
import { HeroArt } from "@/components/HeroArt";
import { Reveal } from "@/components/Reveal";
import { StatementView } from "@/components/StatementView";
import { StepKeys, WhyPapers, type StepId } from "@/components/Story";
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

const scrollToId = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }));

export default function Home() {
  const [wallet, setWallet] = useState("");
  const [currency, setCurrency] = useState("NGN");
  const [months, setMonths] = useState(6);
  const [base, setBase] = useState<Statement | null>(null);
  const [shown, setShown] = useState<Statement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const excluded = useRef(new Set<string>());
  const walletRef = useRef<HTMLInputElement>(null);

  async function load(query: string, then = "result") {
    setBusy(true);
    setError(null);
    setBase(null);
    setShown(null);
    excluded.current = new Set();
    scrollToId("result");
    try {
      const res = await fetch(`/api/statement?${query}`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Something went wrong. Please try again.");
      setBase(body as Statement);
      setShown(body as Statement);
      scrollToId(then);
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

  function goMake() {
    scrollToId("make");
    setTimeout(() => walletRef.current?.focus({ preventScroll: true }), 450);
  }

  function onStep(id: StepId) {
    if (busy) return;
    if (id === "paste") goMake();
    else if (id === "price") shown ? scrollToId("result") : void load("sample=1", "result");
    else if (id === "pick") shown ? scrollToId("payments") : void load("sample=1", "payments");
  }

  return (
    <>
      <header className="topbar">
        <a className="brand" href="#top" aria-label="Prosodos, back to top">
          <span className="brand-mark" aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path d="M2 11V3h5.2a2.8 2.8 0 0 1 0 5.6H2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          Prosodos
        </a>
        <nav aria-label="Sections">
          <a href="#why">Why</a>
          <a href="#how">How</a>
          <a href="#make" className="nav-cta">
            Make yours
          </a>
        </nav>
      </header>

      <main id="top">
        <section className="hero wrap">
          <div className="hero-copy">
            <p className="caption">Proof of income · No. 001 · for people paid onchain</p>
            <h1>
              Paid in crypto? <span className="red">Prove</span> what you earn.
            </h1>
            <p className="lede">An income statement in your own currency that a landlord, bank or embassy can check for themselves. Nothing to install, and we never ask for access to your money.</p>
            <div className="hero-cta">
              <button type="button" className="btn" onClick={goMake}>
                Make my statement
              </button>
              <button type="button" className="btn ghost" onClick={() => void load("sample=1")} disabled={busy}>
                See a sample
              </button>
            </div>
          </div>
          <HeroArt />
        </section>

        <section id="why" className="why">
          <div className="wrap why-grid">
            <Reveal className="why-copy">
              <p className="caption">Why</p>
              <h2>You did the work. You got paid. Then someone asks for a payslip.</h2>
              <p>Clients, bounties and DAOs pay in crypto. Landlords, banks and embassies want paper. In between, you are left with screenshots, a spreadsheet and guesses about old prices.</p>
              <p>
                <strong>Prosodos turns that pile into one page you can hand over.</strong>
              </p>
            </Reveal>
            <Reveal delay={120}>
              <WhyPapers />
            </Reveal>
          </div>
        </section>

        <section id="how" className="how wrap">
          <Reveal>
            <p className="caption">How</p>
            <h2>Four keys. Press one to go there.</h2>
          </Reveal>
          <StepKeys onStep={onStep} />
        </section>

        <section id="make" className="make wrap">
          <Reveal>
            <p className="caption">Make yours</p>
            <h2>Start with the address you get paid to.</h2>
          </Reveal>
          <Reveal delay={80}>
            <form
              className="ask"
              onSubmit={(e) => {
                e.preventDefault();
                const p = lastMonths(months);
                void load(`wallet=${encodeURIComponent(wallet.trim())}&currency=${currency}&from=${p.from}&to=${p.to}`);
              }}
            >
              <span className="clip" aria-hidden="true" />
              <div className="field">
                <label htmlFor="wallet">Your Solana wallet address</label>
                <input id="wallet" ref={walletRef} value={wallet} onChange={(e) => setWallet(e.target.value)} placeholder="Paste the address you get paid to" autoComplete="off" spellCheck={false} required />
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
          </Reveal>
        </section>

        <section id="result" className="result wrap">
          {busy && (
            <div className="working" role="status">
              <span className="printing" aria-hidden="true" />
              Reading your payments and looking up the price for each day. Busy wallets can take up to a minute.
            </div>
          )}
          {error && (
            <p className="notice error" role="alert">
              {error}
            </p>
          )}
          {shown && <StatementView statement={shown} onToggle={(id) => void toggle(id)} />}
        </section>
      </main>

      <footer className="site-foot wrap">
        <p className="caption">
          Prosodos
          <br />
          No. 001
          <br />
          paid onchain / priced fairly / proven
          <br />
          2026
        </p>
        <p>Price data by CoinGecko. Payments read from the Solana network.</p>
      </footer>
    </>
  );
}
