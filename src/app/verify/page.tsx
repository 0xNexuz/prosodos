"use client";

import { RecentStatements } from "@/components/RecentStatements";
import { Logo } from "@/components/Logo";
import { useEffect, useState } from "react";
import { longDate, money, shortAddress, tokenAmount } from "@/lib/format";
import { explorerTx, networkLabel } from "@/lib/proof";
import { unpack, type Shared } from "@/lib/share";
import type { Statement } from "@/lib/types";

type Check = { ok: boolean | null; detail: string };
type Result = { verdict: "genuine" | "sample" | "problem" | "incomplete"; checks: Record<"document" | "stamp" | "owner" | "payments" | "payers", Check>; stampedAt: number | null };

const TITLES: Record<keyof Result["checks"], string> = {
  document: "Nothing has been changed",
  stamp: "Stamped on Solana by Prosodos",
  owner: "Signed by the wallet's owner",
  payments: "Payments found on Solana",
  payers: "Who paid",
};

const VERDICT: Record<Result["verdict"], { word: string; line: string; tone: string }> = {
  genuine: { word: "Genuine", line: "The figures are exactly as Prosodos worked them out, and the wallet's owner signed for them. This shows payments arrived. It does not prove who paid or why, so read the notes below.", tone: "green" },
  sample: { word: "Sample checks out", line: "This is a sample with invented data. It shows what a real check looks like.", tone: "green" },
  problem: { word: "Do not rely on this", line: "At least one check failed. Ask the sender for a fresh link.", tone: "red" },
  incomplete: { word: "Could not finish", line: "Some checks could not be completed just now. Nothing looked wrong. Please try again in a minute.", tone: "blue" },
};

export default function VerifyPage() {
  const [shared, setShared] = useState<Shared | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tampered, setTampered] = useState(false);
  const [busy, setBusy] = useState(true);
  const [empty, setEmpty] = useState(false);
  const [pasted, setPasted] = useState("");
  /** Set when the statement was opened by its short link, which is what the PDF is filed under. */
  const [shortId, setShortId] = useState<string | null>(null);
  /** The "try to cheat" test is for samples. On a real statement it only shows when the link asks for it (?try=1). */
  const [tryIt, setTryIt] = useState(false);

  async function check(payload: Shared) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "The check could not be run.");
      setResult(body as Result);
    } catch (e) {
      setResult(null);
      setError(e instanceof Error ? e.message : "The check could not be run.");
    } finally {
      setBusy(false);
    }
  }

  function open(packed: string) {
    setEmpty(false);
    setBusy(true);
    setError(null);
    unpack(packed)
      .then((s) => {
        setShared(s);
        return check(s);
      })
      .catch(() => {
        setBusy(false);
        setError("This link is incomplete or damaged. Ask the sender to copy it again.");
      });
  }

  useEffect(() => {
    const short = new URLSearchParams(window.location.search).get("s");
    setTryIt(new URLSearchParams(window.location.search).get("try") === "1");
    const packed = window.location.hash.slice(1);
    if (short) {
      openShort(short);
      return;
    }
    if (!packed) {
      setBusy(false);
      setEmpty(true);
      return;
    }
    open(packed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** A short link: the statement is fetched by its short name. */
  function openShort(id: string) {
    setEmpty(false);
    setBusy(true);
    setError(null);
    fetch(`/api/s/${encodeURIComponent(id)}`)
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(body.error ?? "This link could not be opened.");
        setShared(body as Shared);
        setShortId(id);
        return check(body as Shared);
      })
      .catch((e) => {
        setBusy(false);
        setError(e instanceof Error ? e.message : "This link could not be opened.");
      });
  }

  /** Someone arrived without a link: let them paste the one they were sent. */
  function onPaste(e: React.FormEvent) {
    e.preventDefault();
    const text = pasted.trim();
    const short = text.match(/(?:\/s\/|[?&]s=)([1-9A-HJ-NP-Za-km-z]{8,16})\b/)?.[1];
    if (short) {
      window.history.replaceState(null, "", `/verify?s=${short}`);
      openShort(short);
      return;
    }
    const packed = text.includes("#") ? text.slice(text.indexOf("#") + 1) : text;
    if (!packed) return;
    window.history.replaceState(null, "", `#${packed}`);
    open(packed);
  }

  /** Show what happens when someone edits a figure: add a million to the total and check again. */
  function toggleTamper() {
    if (!shared) return;
    const next = !tampered;
    setTampered(next);
    const s = shared.statement;
    const forged: Statement = next ? { ...s, totals: { ...s.totals, verifiedMinor: s.totals.verifiedMinor + 100_000_000 } } : s;
    void check({ ...shared, statement: forged });
  }

  const s = shared?.statement;
  const shownTotal = s ? s.totals.verifiedMinor + (tampered ? 100_000_000 : 0) : 0;
  const v = result ? VERDICT[result.verdict] : null;

  return (
    <>
      <header className="topbar">
        <a className="brand" href="/" aria-label="Prosodos home">
          <Logo />
          Prosodos
        </a>
        <nav aria-label="Sections">
          <a href="/" className="nav-cta">
            Make your own
          </a>
        </nav>
      </header>

      <main className="wrap verify">
        <p className="caption">Statement check</p>
        <h1 className="verify-title">Is this income statement real?</h1>
        <p className="lede">You were sent a statement of payments received in crypto. This page checks it for you. You do not need a wallet, an account or any knowledge of crypto.</p>

        {busy && (
          <div className="working" role="status">
            <span className="printing" aria-hidden="true" />
            Checking the statement against Solana…
          </div>
        )}
        {empty && (
          <form className="paste-link" onSubmit={onPaste}>
            <label htmlFor="link">Paste the link you were sent</label>
            <div className="share-row">
              <input id="link" value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder="https://prosodos.vercel.app/s/…" autoComplete="off" spellCheck={false} />
              <button type="submit" className="btn" disabled={!pasted.trim()}>
                Check it
              </button>
            </div>
            <p className="prove-small">
              Nobody sent you one? <a href="/#make">Make a sample statement</a>, stamp it, and open its link to see a check in action.
            </p>
          </form>
        )}
        {empty && <RecentStatements />}
        {error && (
          <p className="notice error" role="alert">
            {error}
          </p>
        )}

        {v && result && s && !busy && (
          <section className={`verdict ${v.tone}`} aria-live="polite">
            <span className={`ink-stamp big ${v.tone}`}>{v.word}</span>
            <p className="verdict-line">{v.line}</p>
            <ul className="checks">
              {(Object.keys(TITLES) as (keyof Result["checks"])[]).map((k) => {
                const c = result.checks[k];
                return (
                  <li key={k} className={c.ok === true ? "pass" : c.ok === false ? "fail" : "skip"}>
                    <span className="mark" aria-hidden="true">
                      {c.ok === true ? "✓" : c.ok === false ? "✕" : "–"}
                    </span>
                    <span>
                      <strong>{TITLES[k]}</strong>
                      <span className="sr-only">{c.ok === true ? " (passed)" : c.ok === false ? " (failed)" : " (not applicable)"}</span>
                      <br />
                      {c.detail}
                    </span>
                  </li>
                );
              })}
            </ul>
            {result.stampedAt && shared && (
              <p className="prove-small">
                Stamped {new Date(result.stampedAt * 1000).toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short" })}.{" "}
                <a href={explorerTx(shared.tx, shared.network)} target="_blank" rel="noreferrer">
                  See the stamp on the {networkLabel(shared.network)}
                </a>
                .
              </p>
            )}
            {shortId && !tampered && result.verdict !== "problem" && (
              <div className="share-actions">
                <a className="btn" href={`/api/pdf/${encodeURIComponent(shortId)}`} download>
                  Download PDF
                </a>
                <p className="prove-small">The PDF carries this link and a square to scan, so a printed copy can be checked the same way.</p>
              </div>
            )}
          </section>
        )}

        {s && (
          <article className="sheet verify-sheet" aria-label="The statement being checked">
            <header className="sheet-head">
              <div>
                <p className="eyebrow">Income statement</p>
                <p className="meta">
                  Wallet {shortAddress(s.wallet)} · {longDate(s.period.from)} to {longDate(s.period.to)}
                </p>
              </div>
              {s.sample && <span className="badge">Sample: invented data</span>}
            </header>
            <div className="page">
              <p className="eyebrow">Income received</p>
              <p className={`total${tampered ? " forged" : ""}`}>{money(shownTotal, s.currency)}</p>
              {s.totals.marketMinor > 0 && (
                <p className="also">
                  <strong>Plus {money(s.totals.marketMinor, s.currency)}</strong> in smaller tokens, kept as a separate figure.
                </p>
              )}
              {(s.warnings ?? []).map((w) => (
                <p key={w} className="notice warn-reader">
                  <strong>Note from Prosodos: </strong>
                  {w}
                </p>
              ))}
              <p className="total-note">
                {tampered && <strong className="from-original">From the original statement: </strong>}
                Income in {s.stability.monthsWithIncome} of {s.stability.monthsInPeriod} months. Average month {money(s.stability.averageMonthMinor, s.currency)}, lowest month {money(s.stability.lowestMonthMinor, s.currency)}.
              </p>

              {(s.sample || tryIt) && (
                <div className="tamper">
                  <button type="button" className="btn ghost" onClick={toggleTamper} disabled={busy}>
                    {tampered ? "Put the real total back" : `Try to cheat: add ${money(100_000_000, s.currency)} to the total`}
                  </button>
                  <p className="prove-small">{tampered ? "The total above was edited after stamping. Look at the result: the check catches it." : "Curious whether an edited statement would slip through? Press this and watch the check."}</p>
                </div>
              )}

              <h2 className="section-title">Payments counted</h2>
              <ul className="lines plain">
                {s.lines
                  .filter((l) => l.included && !l.selfLinked && !l.dust && l.confidence === "solid")
                  .map((l) => (
                    <li key={l.id} className="line">
                      <div className="line-cells">
                        <span className="line-what">
                          {tokenAmount(l.amount)} {l.symbol}
                        </span>
                        <span className="line-value">{money(l.valueMinor, s.currency)}</span>
                        <span className="line-sub">
                          {longDate(l.receivedAt)} · from {shortAddress(l.sender)}
                          {l.payerNew && <em className="chip"> New payer wallet</em>}
                          {l.payerBusy && <em className="chip"> Exchange-like wallet</em>}
                        </span>
                      </div>
                    </li>
                  ))}
              </ul>
            </div>
            <footer className="sheet-foot">
              <p>
                Statement fingerprint: <span className="mono">{s.fingerprint}</span>
              </p>
              <p>A statement shows payments a wallet received. It does not say who the payer was or why they paid. Payments read from Solana. <a href="https://www.coingecko.com/en/api" target="_blank" rel="noopener noreferrer">Data by CoinGecko API</a>.</p>
            </footer>
          </article>
        )}
      </main>
    </>
  );
}
