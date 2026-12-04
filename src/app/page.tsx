"use client";

import { Logo } from "@/components/Logo";
import { useRef, useState } from "react";
import { HeroArt } from "@/components/HeroArt";
import { Reveal } from "@/components/Reveal";
import { StatementView } from "@/components/StatementView";
import { Destinations, KeyCity, PriceBand, Whirl, type StepId } from "@/components/Story";
import { Tally } from "@/components/Tally";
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
  ["TRY", "Turkish lira (TRY)"],
  ["IDR", "Indonesian rupiah (IDR)"],
  ["PKR", "Pakistani rupee (PKR)"],
  ["MXN", "Mexican peso (MXN)"],
  ["ARS", "Argentine peso (ARS)"],
  ["AED", "UAE dirham (AED)"],
  ["INR", "Indian rupee (INR)"],
  ["BRL", "Brazilian real (BRL)"],
  ["ZAR", "South African rand (ZAR)"],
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
    else shown ? scrollToId("prove") : void load("sample=1", "prove");
  }

  return (
    <>
      <header className="topbar">
        <a className="brand" href="#top" aria-label="Prosodos, back to top">
          <Logo />
          Prosodos
        </a>
        <nav aria-label="Sections">
          <a href="#why">Why</a>
          <a href="#how">How</a>
          <a href="#prices" className="nav-wide">
            Prices
          </a>
          <a href="#make" className="nav-cta">
            Make yours
          </a>
        </nav>
      </header>

      <main id="top">
        {/* 1. The promise: a machine pours out your payments as one ribbon */}
        <section className="hero">
          <div className="wrap hero-grid">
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
              <p className="hero-hint">Follow the ribbon. Every frame is a step, and you can press it.</p>
            </div>
            <HeroArt />
          </div>
        </section>

        {/* 2. The problem: a whirl of papers */}
        <section id="why" className="why">
          <div className="wrap why-grid">
            <Reveal>
              <Whirl />
            </Reveal>
            <Reveal className="why-copy" delay={120}>
              <p className="caption">Why · No. 002</p>
              <h2>You did the work. You got paid. Then someone asks for a payslip.</h2>
              <p>Clients, bounties and DAOs pay in crypto. Landlords, banks and embassies want paper. In between you are left with screenshots, a spreadsheet and guesses about old prices.</p>
              <p>
                <strong>Prosodos turns that whirl into one page you can hand over.</strong>
              </p>
            </Reveal>
          </div>
        </section>

        {/* 3. The steps: a little city of keys */}
        <section id="how" className="how">
          <div className="wrap">
            <Reveal>
              <p className="caption">How · No. 003</p>
              <h2>Four keys. Press one to go there.</h2>
            </Reveal>
            <Reveal delay={100}>
              <KeyCity onStep={onStep} />
            </Reveal>
          </div>
        </section>

        {/* 4. Where the numbers come from */}
        <section id="prices" className="prices">
          <div className="wrap">
            <Reveal>
              <p className="caption">Prices</p>
              <h2>Every number comes from CoinGecko.</h2>
              <p className="prices-lede">You were paid in tokens. The person reading your statement thinks in their own currency. CoinGecko&apos;s market data is the bridge, and it answers three questions for every single payment.</p>
            </Reveal>
            <Reveal delay={100}>
              <PriceBand />
            </Reveal>
          </div>
        </section>

        {/* 5. Your turn: the form on a clipboard */}
        <section id="make" className="make">
          <div className="wrap">
            <Reveal>
              <p className="caption">Make yours</p>
              <h2>Start with the address you get paid to.</h2>
            </Reveal>
            <Reveal delay={80}>
              <div className="desk">
                <div className="snap" aria-hidden="true">
                  <div className="snap-photo">
                    <Tally mood="sure" />
                  </div>
                  <span className="snap-note">you, with proof</span>
                </div>
                <form
                  className="ask"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const p = lastMonths(months);
                    void load(`wallet=${encodeURIComponent(wallet.trim())}&currency=${currency}&from=${p.from}&to=${p.to}`);
                  }}
                >
                  <span className="clip" aria-hidden="true" />
                  <p className="form-title">
                    <span>Statement request</span>
                    <span>Form P-1</span>
                  </p>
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
                        <option value={24}>Last 24 months</option>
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
              </div>
            </Reveal>
          </div>
        </section>

        {/* 6. The result: your statement as a passport */}
        <section id="result" className="result">
          <div className="wrap">
            {busy && (
              <div className="working" role="status">
                <span className="printing" aria-hidden="true" />
                Reading your payments and asking CoinGecko for the price on each day. Busy wallets can take up to a minute.
              </div>
            )}
            {error && (
              <p className="notice error" role="alert">
                {error}
              </p>
            )}
            {shown && <StatementView statement={shown} onToggle={(id) => void toggle(id)} />}
          </div>
        </section>

        {/* 7. Where it goes */}
        <section id="hand" className="hand">
          <div className="wrap hand-grid">
            <Reveal>
              <Destinations />
            </Reveal>
            <Reveal className="hand-copy" delay={120}>
              <p className="caption">Prove</p>
              <h2>Hand it to whoever is asking.</h2>
              <p>A landlord, a bank officer or a visa desk should not need to understand crypto. They get one page, in their currency, and a check that catches it if a single figure is edited.</p>
              <p className="soon-note">Press key 4 on any statement to stamp it on Solana and get a link. Whoever opens the link sees four plain checks and a verdict. They need no wallet and no account.</p>
            </Reveal>
          </div>
        </section>
      </main>

      <footer className="site-foot wrap">
        <p className="caption plain">
          Prosodos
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
