"use client";

import { longDate, money, monthName, shortAddress, tokenAmount } from "@/lib/format";
import type { Confidence, Statement, StatementLine } from "@/lib/types";
import { ProvePanel } from "./ProvePanel";

const TAG: Record<Confidence, string> = {
  solid: "Counted",
  market: "Kept separate: smaller token",
  thin: "Not counted: thin market",
  unpriced: "Not counted: no price",
};

function sourceText(line: StatementLine): string {
  if (!line.source) return "No price source.";
  const where = line.source.kind === "coin" ? "CoinGecko daily price" : "CoinGecko data for its most active Solana market";
  return `${where}, ${longDate(line.source.day)}.`;
}

/** A small picture made from the wallet address, so the same wallet always looks the same. */
function Portrait({ seed }: { seed: string }) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619) >>> 0;
  const inks = ["var(--green)", "var(--rust)", "var(--slate)", "var(--blue-ink)"];
  const cells: [number, number][] = [];
  for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) if ((h >> (y * 3 + x)) & 1) cells.push([x, y], [4 - x, y]);
  return (
    <svg viewBox="0 0 50 50" className="portrait" aria-hidden="true">
      <rect width="50" height="50" fill="var(--sheet)" />
      {cells.map(([x, y], i) => (
        <rect key={i} x={x * 10} y={y * 10} width="10" height="10" fill={inks[h % 4]} />
      ))}
    </svg>
  );
}

/** The fingerprint drawn as a barcode. Any change to the statement changes the bars. */
function Barcode({ hex }: { hex: string }) {
  let x = 0;
  const bars: [number, number][] = [];
  for (let i = 0; i < hex.length; i++) {
    const w = 1 + (parseInt(hex[i]!, 16) % 3);
    if (i % 2 === 0) bars.push([x, w]);
    x += w;
  }
  return (
    <svg viewBox={`0 0 ${x} 24`} preserveAspectRatio="none" className="barcode" aria-hidden="true">
      {bars.map(([bx, w], i) => (
        <rect key={i} x={bx} width={w} height="24" />
      ))}
    </svg>
  );
}

function Line({ line, currency, sample, index, onToggle }: { line: StatementLine; currency: string; sample: boolean; index: number; onToggle: (id: string) => void }) {
  const what = `${tokenAmount(line.amount)} ${line.symbol}`;
  const day = longDate(line.receivedAt);
  return (
    <li className={`line${line.included ? "" : " off"}`} style={{ animationDelay: `${Math.min(index, 12) * 45 + 250}ms` }}>
      <div className="line-main">
        <label className="line-check">
          <input type="checkbox" checked={line.included} onChange={() => onToggle(line.id)} />
          <span className="sr-only">
            Include {what} received {day}
          </span>
        </label>
        <div className="line-cells">
          <span className="line-what">{what}</span>
          <span className={`line-value${line.included && !line.selfLinked && line.confidence === "solid" ? "" : " muted"}`}>{money(line.valueMinor, currency)}</span>
          <span className="line-sub">
            {day} · from {shortAddress(line.sender)}
            {line.payerNew && !line.selfLinked && <em className="chip"> New payer wallet</em>}
            {line.payerBusy && !line.selfLinked && <em className="chip"> Exchange-like wallet</em>}
          </span>
          <span className={`pill ${line.selfLinked ? "linked" : line.confidence}`}>{!line.included ? "Left out by you" : line.selfLinked ? "Not counted: your own money" : TAG[line.confidence]}</span>
        </div>
      </div>
      <details>
        <summary>Why this value?</summary>
        {line.selfLinked && <p>This sender was paid or funded by your own wallet, directly or through a wallet you paid, so this looks like your own money coming back. It is never counted.</p>}
        {line.payerNew && !line.selfLinked && <p>The wallet that paid this was first used less than 30 days before it paid you. It is counted, and anyone checking the statement is told, so be ready to say who this payer is.</p>}
        {line.payerBusy && !line.selfLinked && <p>The wallet that sent this is extremely busy, the way an exchange or payment service is. It is counted, but it could also be your own withdrawal, so anyone checking is told. Untick it if it was your own money.</p>}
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

/** The statement as an open passport: identity and summary on the left page, payments on the right. */
export function StatementView({ statement, onToggle }: { statement: Statement; onToggle: (id: string) => void }) {
  const { currency, totals, stability, months, lines } = statement;
  const top = Math.max(1, ...months.map((m) => m.verifiedMinor));
  const counted = lines.filter((l) => l.included && !l.selfLinked && !l.dust && l.confidence === "solid").length;
  const notCounted = lines.filter((l) => !l.dust && l.included && (l.selfLinked || l.confidence === "thin" || l.confidence === "unpriced")).length;
  const code = statement.wallet.replace(/[^A-Za-z0-9]/g, "").toUpperCase();

  return (
    <article className="sheet" aria-label="Income statement">
      <header className="sheet-head">
        <div>
          <p className="eyebrow">Income statement</p>
          <p className="meta">Proof of payments received · Prosodos</p>
        </div>
        <span className="badge">{statement.sample ? "Sample: invented data" : "Preview: owner not confirmed yet"}</span>
      </header>

      <div className="spread">
        <section className="page page-left" aria-label="Summary">
          <div className="idrow">
            <div className="photo">
              <Portrait seed={statement.wallet} />
            </div>
            <dl className="idfields">
              <div>
                <dt>Wallet</dt>
                <dd>{shortAddress(statement.wallet)}</dd>
              </div>
              <div>
                <dt>From</dt>
                <dd>{longDate(statement.period.from)}</dd>
              </div>
              <div>
                <dt>To</dt>
                <dd>{longDate(statement.period.to)}</dd>
              </div>
              <div>
                <dt>Currency</dt>
                <dd>{currency}</dd>
              </div>
            </dl>
          </div>

          {statement.warnings.map((w) => (
            <p key={w} className="notice">
              {w}
            </p>
          ))}

          <div className="total-block">
            <span className={`ink-stamp ${statement.sample ? "red" : "blue"}`} aria-hidden="true">
              {statement.sample ? "Sample" : "Preview"}
            </span>
            <p className="eyebrow">Income received</p>
            <p className="total" aria-live="polite">
              {money(totals.verifiedMinor, currency)}
            </p>
          </div>
          <p className="total-note">
            From {counted} {counted === 1 ? "payment" : "payments"} in well-known coins, sent by other people, each valued at the price on the day it arrived.
            {notCounted > 0 && ` ${notCounted} more ${notCounted === 1 ? "was" : "were"} received but not counted.`}
            {totals.dustCount > 0 && ` ${totals.dustCount} tiny ${totals.dustCount === 1 ? "transfer" : "transfers"} worth under 10 US cents ${totals.dustCount === 1 ? "is" : "are"} left out as spam.`}
          </p>
          {(totals.busyPayerMinor ?? 0) > 0 && (
            <p className="also caution">
              <strong>{money(totals.busyPayerMinor ?? 0, currency)}</strong> of this came from exchange-like wallets. That can be an employer paying from an exchange, or your own withdrawal. Checkers are told.
            </p>
          )}
          {totals.newPayerMinor > 0 && (
            <p className="also caution">
              <strong>{money(totals.newPayerMinor, currency)}</strong> of this came from payer wallets created shortly before they paid. Checkers are told.
            </p>
          )}
          {totals.marketMinor > 0 && (
            <p className="also">
              <strong>Plus {money(totals.marketMinor, currency)}</strong> in smaller tokens, priced from live markets and kept as a separate figure.
            </p>
          )}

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
            {months.map((m, i) => (
              <li key={m.month}>
                <span>{monthName(m.month)}</span>
                <span className="track" aria-hidden="true">
                  <span className={`fill c${i % 3}${m.verifiedMinor === 0 ? " zero" : ""}`} style={{ width: `${(m.verifiedMinor / top) * 100}%`, animationDelay: `${i * 70 + 300}ms` }} />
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

          <div className="seal-row" aria-hidden="true">
            <svg viewBox="0 0 120 120" className="round-stamp">
              <defs>
                <path id="seal-arc" d="M60 60 m-44 0 a44 44 0 1 1 88 0 a44 44 0 1 1 -88 0" />
              </defs>
              <circle cx="60" cy="60" r="56" />
              <circle cx="60" cy="60" r="33" />
              <text>
                <textPath href="#seal-arc" startOffset="0">
                  DATA BY COINGECKO API · READ FROM SOLANA ·
                </textPath>
              </text>
              <path d="M46 61 l9 9 l19 -21" className="seal-tick" />
            </svg>
          </div>
        </section>

        <section className="page page-right" id="payments" aria-label="Payments">
          <Barcode hex={statement.fingerprint} />
          <h2 className="section-title first">Payments</h2>
          <p className="section-help">Untick anything that was not income, such as a gift or money you moved between your own wallets.</p>
          {lines.length === 0 ? (
            <p className="notice">No payments from other people were found in this period. Try a longer period.</p>
          ) : (
            <ul className="lines">
              {lines.filter((l) => !l.dust).map((l, i) => (
                <Line key={l.id} line={l} currency={currency} sample={statement.sample} index={i} onToggle={onToggle} />
              ))}
            </ul>
          )}

          <ul className="legend" aria-label="What the labels mean">
            <li>
              <span className="pill solid">{TAG.solid}</span>
              <span>A well-known coin, or a token that traded enough that day for this payment to be sold at this price.</span>
            </li>
            <li>
              <span className="pill market">{TAG.market}</span>
              <span>A token that is not a listed coin but traded well that day. It is priced and shown, but never added to the headline, because anyone can create a token.</span>
            </li>
            <li>
              <span className="pill linked">Not counted: your own money</span>
              <span>The sender was paid or funded by this wallet, directly or through a wallet it paid, so it is treated as money going round in a circle.</span>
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
        </section>
      </div>

      <ProvePanel statement={statement} />

      <footer className="sheet-foot">
        <p className="mrz" aria-hidden="true">
          P&lt;PROSODOS&lt;&lt;{code.slice(0, 28)}&lt;&lt;{currency}&lt;&lt;&lt;&lt;&lt;&lt;
        </p>
        <p>
          Statement fingerprint: <span className="mono">{statement.fingerprint}</span>
        </p>
        <p>This code and the barcode change if any figure above is changed. Payments read from Solana. <a href="https://www.coingecko.com/en/api" target="_blank" rel="noopener noreferrer">Data by CoinGecko API</a>.</p>
        <p>This statement lists payments received. It is not a tax document.</p>
      </footer>
    </article>
  );
}
