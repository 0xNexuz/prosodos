"use client";

import { Tally } from "./Tally";

/* ------------------------------------------------------------------ */
/* WHY: a whirl of loose papers around a lost little receipt           */
/* ------------------------------------------------------------------ */

const OUTER = [
  { t: "letter", text: "Please send six months of payslips." },
  { t: "math", text: "2.5 × 142 × 1,500 = ?" },
  { t: "grid", text: "3 Jun   1,200 USDC   = ?" },
  { t: "note", text: "SOL on 19 June??" },
  { t: "letter", text: "Proof of income required." },
  { t: "math", text: "6,000 BUILD → ₦ ???" },
  { t: "grid", text: "21 Jul   #####   ??" },
  { t: "note", text: "which price do I use?" },
  { t: "letter", text: "We could not verify your income." },
  { t: "math", text: "≈ 532,500 … I think" },
];
const INNER = [
  { t: "note", text: "screenshot_0412.png" },
  { t: "grid", text: "income_v7_FINAL.xlsx" },
  { t: "math", text: "÷ 1,500? × 1,500?" },
  { t: "letter", text: "Application on hold." },
  { t: "note", text: "payslip??" },
  { t: "math", text: "= ₦ ?" },
];

function Ring({ items, radius, className }: { items: { t: string; text: string }[]; radius: number; className: string }) {
  return (
    <div className={`ring ${className}`}>
      {items.map((p, i) => {
        const a = (i / items.length) * 360;
        const rad = (a * Math.PI) / 180;
        const left = Math.round((50 + Math.cos(rad) * radius) * 100) / 100;
        const top = Math.round((50 + Math.sin(rad) * radius) * 100) / 100;
        return (
          <span key={i} className={`leaf ${p.t}`} style={{ left: `${left}%`, top: `${top}%`, ["--a" as string]: `${a + 90}deg` }}>
            {p.text}
          </span>
        );
      })}
    </div>
  );
}

export function Whirl() {
  return (
    <div className="whirl" aria-hidden="true">
      <span className="splat s1" />
      <span className="splat s2" />
      <span className="splat s3" />
      <Ring items={OUTER} radius={41} className="outer" />
      <Ring items={INNER} radius={24} className="inner" />
      <div className="whirl-core">
        <span className="qm q1">?</span>
        <span className="qm q2">?</span>
        <span className="qm q3">?</span>
        <Tally mood="lost" />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* HOW: four keycaps laid out like a tiny city. Each one is a link.    */
/* ------------------------------------------------------------------ */

export type StepId = "paste" | "price" | "pick" | "prove";

const W = 120;
const H = 60;
const D = 28;
const STEPS: { id: StepId; n: string; word: string; text: string; cx: number; cy: number; soon?: boolean }[] = [
  { id: "paste", n: "1", word: "PASTE", text: "Your wallet address. It is public, so no password and no connection.", cx: 320, cy: 92 },
  { id: "price", n: "2", word: "PRICE", text: "CoinGecko data values each payment in your currency on the day it arrived.", cx: 484, cy: 174 },
  { id: "pick", n: "3", word: "PICK", text: "Untick anything that was not income. The total follows.", cx: 156, cy: 174 },
  { id: "prove", n: "4", word: "PROVE", text: "Stamp it on Solana and hand over a link anyone can check.", cx: 320, cy: 256 },
];

const pts = (a: number[][]) => a.map((p) => p.join(",")).join(" ");

export function KeyCity({ onStep }: { onStep: (id: StepId) => void }) {
  return (
    <div className="city">
      <svg viewBox="0 0 640 372" role="group" aria-label="Four keys, one for each step. Press a key to go to that step.">
        {/* ground and streets */}
        <polygon points="320,-6 668,168 320,342 -28,168" className="ground" />
        <path d="M150 88 L490 258 M490 88 L150 258" className="street" />
        <path d="M150 88 L490 258 M490 88 L150 258" className="street-line" />

        {/* payments travelling the streets */}
        <g className="coin" aria-hidden="true">
          <circle r="9" />
          <text y="3.5">₦</text>
          <animateMotion dur="7s" repeatCount="indefinite" path="M150 88 L490 258" />
        </g>
        <g className="coin alt" aria-hidden="true">
          <circle r="9" />
          <text y="3.5">$</text>
          <animateMotion dur="9s" repeatCount="indefinite" path="M490 88 L150 258" begin="-3s" />
        </g>
        <g className="coin" aria-hidden="true">
          <circle r="9" />
          <text y="3.5">€</text>
          <animateMotion dur="7s" repeatCount="indefinite" path="M150 88 L490 258" begin="-3.5s" />
        </g>

        {STEPS.map((s, i) => {
          const { cx, cy } = s;
          return (
            <a
              key={s.id}
              href={`#${s.id}`}
              className={`ckey k${i + 1}${s.soon ? " soon" : ""}`}
              aria-label={`Step ${s.n}: ${s.word.toLowerCase()}. ${s.text}`}
              onClick={(e) => {
                e.preventDefault();
                onStep(s.id);
              }}
            >
              <polygon points={pts([[cx - W, cy], [cx, cy + H], [cx, cy + H + D], [cx - W, cy + D]])} className="side-l" />
              <polygon points={pts([[cx, cy + H], [cx + W, cy], [cx + W, cy + D], [cx, cy + H + D]])} className="side-r" />
              <g className="cap">
                <polygon points={pts([[cx - W, cy], [cx, cy - H], [cx + W, cy], [cx, cy + H]])} className="cap-rim" />
                <polygon points={pts([[cx - W * 0.8, cy - 3], [cx, cy - H * 0.8 - 3], [cx + W * 0.8, cy - 3], [cx, cy + H * 0.8 - 3]])} className="cap-top" />
                <g transform={`matrix(0.894 0.447 -0.894 0.447 ${cx} ${cy - 3})`}>
                  <text x="-44" y="-18" className="cap-n">
                    {s.n}
                  </text>
                  <text x="0" y="16" className="cap-word">
                    {s.word}
                  </text>
                </g>
              </g>
            </a>
          );
        })}
      </svg>

      <ol className="city-list">
        {STEPS.map((s) => (
          <li key={s.id}>
            <button type="button" onClick={() => onStep(s.id)} className="city-step">
              <span className="city-n">{s.n}</span>
              <span>
                <strong>{s.word.charAt(0) + s.word.slice(1).toLowerCase()}.</strong> {s.text}
                {s.soon && <em> Sharing and checking arrive next.</em>}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* PRICES: where CoinGecko comes in                                    */
/* ------------------------------------------------------------------ */

const CURRENCIES = ["NGN ₦", "PHP ₱", "EUR €", "GBP £", "MYR RM", "CAD $", "AUD $", "USD $", "INR ₹", "BRL R$", "ZAR R"];

export function PriceBand() {
  return (
    <>
      <ol className="price-cards">
        <li>
          <span className="pc-n">A</span>
          <h3>What is this token?</h3>
          <p>We look up every token you were paid in, including small project tokens that most price sites have never heard of.</p>
          <code>onchain / tokens / multi</code>
        </li>
        <li>
          <span className="pc-n">B</span>
          <h3>What was it worth that day?</h3>
          <p>Daily prices going back years, read straight into naira, pesos, euros or your own currency.</p>
          <code>coins / market_chart / range · pools / ohlcv</code>
        </li>
        <li>
          <span className="pc-n">C</span>
          <h3>Could you really have sold it?</h3>
          <p>That day&apos;s trading decides it. Only well-known listed coins reach the headline. Smaller tokens are priced and shown separately, and thinly traded ones are never counted.</p>
          <code>pool volume · token liquidity</code>
        </li>
      </ol>
      <div className="ticker" aria-label="Some of the currencies you can choose">
        <div className="ticker-track">
          {[...CURRENCIES, ...CURRENCIES].map((c, i) => (
            <span key={i} aria-hidden={i >= CURRENCIES.length}>
              {c}
            </span>
          ))}
        </div>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* HAND IT OVER: a three-ink print of where the statement goes         */
/* ------------------------------------------------------------------ */

export function Destinations() {
  return (
    <figure className="print">
      <svg viewBox="0 0 640 330" role="img" aria-label="A printed picture of a house, a bank and an embassy: the places that ask for proof of income.">
        {/* green ink: hills and trees */}
        <g className="ink green">
          <path d="M0 250 Q110 150 220 235 T430 215 T640 245 V330 H0 Z" />
          <circle cx="42" cy="212" r="24" />
          <circle cx="602" cy="208" r="28" />
          <circle cx="330" cy="150" r="17" />
        </g>
        {/* rust ink: house (landlord) */}
        <g className="ink rust">
          <path d="M60 250 V168 L128 112 L196 168 V250 Z" />
          <rect x="150" y="96" width="18" height="40" />
        </g>
        <g className="cut">
          <rect x="112" y="196" width="32" height="54" />
          <rect x="74" y="180" width="24" height="24" />
          <rect x="158" y="180" width="24" height="24" />
        </g>
        {/* slate ink: bank */}
        <g className="ink slate">
          <path d="M236 128 L326 76 L416 128 Z" />
          <rect x="236" y="134" width="180" height="14" />
          <rect x="248" y="154" width="20" height="86" />
          <rect x="286" y="154" width="20" height="86" />
          <rect x="346" y="154" width="20" height="86" />
          <rect x="384" y="154" width="20" height="86" />
          <rect x="230" y="244" width="192" height="16" />
        </g>
        {/* rust + slate: embassy with flag */}
        <g className="ink rust">
          <rect x="458" y="150" width="140" height="100" />
          <path d="M528 150 V84" className="pole" />
        </g>
        <g className="ink slate">
          <path d="M530 86 H580 L568 101 L580 116 H530 Z" />
        </g>
        <g className="cut">
          <rect x="474" y="168" width="22" height="30" />
          <rect x="517" y="168" width="22" height="30" />
          <rect x="560" y="168" width="22" height="30" />
          <rect x="514" y="212" width="28" height="38" />
        </g>
        {/* misregistered keyline, like a hand-pulled print */}
        <g className="keyline">
          <path d="M60 250 V168 L128 112 L196 168 V250" />
          <path d="M236 128 L326 76 L416 128" />
          <rect x="458" y="150" width="140" height="100" />
        </g>
        <path d="M250 60 q6 -8 12 0 M276 46 q7 -9 14 0 M300 64 q5 -7 10 0" className="birds" />
      </svg>
      <figcaption className="caption plain">
        Hand it over
        <br />
        No. 004
        <br />
        landlord / bank / embassy
        <br />
        2026
      </figcaption>
    </figure>
  );
}
