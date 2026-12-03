"use client";

import { longDate, money, monthName, shortAddress, tokenAmount } from "@/lib/format";
import type { Confidence, Statement, StatementLine } from "@/lib/types";

const TAG: Record<Confidence, string> = {
  solid: "Counted",
  thin: "Not counted: thin market",
  unpriced: "Not counted: no price",
};

function sourceText(line: StatementLine): string {
  if (!line.source) return "No price source.";
  const where = line.source.kind === "coin" ? "CoinGecko daily price" : "CoinGecko data for its most active Solana market";
  return `${where}, ${longDate(line.source.day)}.`;
}

function Line({ line, currency, sample, onToggle }: { line: StatementLine; currency: string; sample: boolean; onToggle: (id: string) => void }) {
  const what = `${tokenAmount(line.amount)} ${line.symbol}`;
  const day = longDate(line.receivedAt);
  return (
    <li className={`line${line.included ? "" : " off"}`}>
      <div className="line-main">
        <label className="line-check">
          <input type="checkbox" checked={line.included} onChange={() => onToggle(line.id)} />
          <span className="sr-only">
            Include {what} received {day}
          </span>
        </label>
        <div className="line-cells">
          <span className="line-what">{what}</span>
          <span className={`line-value${line.included && line.confidence === "solid" ? "" : " muted"}`}>{money(line.valueMinor, currency)}</span>
          <span className="line-sub">
            {day} · from {shortAddress(line.sender)}
          </span>
          <span className={`pill ${line.confidence}`}>{line.included ? TAG[line.confidence] : "Left out by you"}</span>
        </div>
      </div>
      <details>
        <summary>Why this value?</summary>
        <p>{line.note}</p>
        <p>Price source: {sourceText(line)}</p>
        {line.unitPrice != null && (
          <p>
            One {line.symbol} was worth {new Intl.NumberFormat("en", { maximumSignificantDigits: 6 }).format(line.unitPrice)} {currency} that day.
          </p>
        )}
        {!sample && (
          <p>
            <a href={`https://solscan.io/tx/${line.signature}`} target="_blank" rel="noreferrer">
              See this payment on Solana
            </a>
          </p>
        )}
      </details>
    </li>
  );
}

export function StatementView({ statement, onToggle }: { statement: Statement; onToggle: (id: string) => void }) {
  const { currency, totals, stability, months, lines } = statement;
  const top = Math.max(1, ...months.map((m) => m.verifiedMinor));
  const counted = lines.filter((l) => l.included && l.confidence === "solid").length;
  const thin = lines.filter((l) => l.included && l.confidence === "thin").length;

  return (
    <article className="sheet" aria-label="Income statement">
      <header className="sheet-head">
        <div>
          <p className="eyebrow">Income statement</p>
          <p className="meta">
            {longDate(statement.period.from)} to {longDate(statement.period.to)} · Wallet {shortAddress(statement.wallet)}
          </p>
        </div>
        <span className="badge">{statement.sample ? "Sample: invented data" : "Preview: owner not confirmed yet"}</span>
      </header>

      <div className="sheet-body">
        {statement.warnings.map((w) => (
          <p key={w} className="notice" style={{ marginTop: 0, marginBottom: 16 }}>
            {w}
          </p>
        ))}

        <p className="eyebrow">Income received</p>
        <p className="total" aria-live="polite">
          {money(totals.verifiedMinor, currency)}
        </p>
        <p className="total-note">
          From {counted} {counted === 1 ? "payment" : "payments"} sent by other people, each valued at the price on the day it arrived.
          {thin + totals.unpricedCount > 0 && ` ${thin + totals.unpricedCount} more ${thin + totals.unpricedCount === 1 ? "was" : "were"} received but not counted, because the price was not dependable.`}
        </p>

        <dl className="stats">
          <div>
            <dt>Months with income</dt>
            <dd>
              {stability.monthsWithIncome} of {stability.monthsInPeriod}
            </dd>
          </div>
          <div>
            <dt>Average month</dt>
            <dd>{money(stability.averageMonthMinor, currency)}</dd>
          </div>
          <div>
            <dt>Lowest month</dt>
            <dd>{money(stability.lowestMonthMinor, currency)}</dd>
          </div>
        </dl>

        <h2 className="section-title">Month by month</h2>
        <ul className="months">
          {months.map((m) => (
            <li key={m.month}>
              <span>{monthName(m.month)}</span>
              <span className="track" aria-hidden="true">
                <span className={`fill${m.verifiedMinor === 0 ? " zero" : ""}`} style={{ display: "block", width: `${(m.verifiedMinor / top) * 100}%` }} />
              </span>
              <span className="amt">{money(m.verifiedMinor, currency)}</span>
            </li>
          ))}
        </ul>

        {stability.repeatPayers.length > 0 && (
          <>
            <h2 className="section-title">Regular payers</h2>
            <ul className="payers">
              {stability.repeatPayers.map((p) => (
                <li key={p.sender}>
                  {shortAddress(p.sender)} paid in {p.months} different months
                </li>
              ))}
            </ul>
          </>
        )}

        <h2 className="section-title">Payments</h2>
        <p className="section-help">Untick anything that was not income, such as a gift or money you moved between your own wallets.</p>
        {lines.length === 0 ? (
          <p className="notice">No payments from other people were found in this period. Try a longer period.</p>
        ) : (
          <ul className="lines">
            {lines.map((l) => (
              <Line key={l.id} line={l} currency={currency} sample={statement.sample} onToggle={onToggle} />
            ))}
          </ul>
        )}

        <ul className="legend" aria-label="What the labels mean">
          <li>
            <span className="pill solid">{TAG.solid}</span>
            <span>A well-known coin, or a token that traded enough that day for this payment to be sold at this price.</span>
          </li>
          <li>
            <span className="pill thin">{TAG.thin}</span>
            <span>Too little of this token was trading to trust the price. Shown for the record, never added to the total.</span>
          </li>
          <li>
            <span className="pill unpriced">{TAG.unpriced}</span>
            <span>No dependable price exists for that day. Unknown tokens sent to you for free usually land here.</span>
          </li>
        </ul>
      </div>

      <footer className="sheet-foot">
        <p>
          Statement fingerprint: <span className="mono">{statement.fingerprint}</span>
        </p>
        <p>This code changes if any figure above is changed. Payments read from Solana. Price data by CoinGecko.</p>
        <p>This statement lists payments received. It is not a tax document.</p>
      </footer>
    </article>
  );
}
