"use client";

import { Reveal } from "./Reveal";

/** "Why": the mess people are left with today, shown as loose papers. */
export function WhyPapers() {
  return (
    <div className="papers" aria-hidden="true">
      <div className="paper p-letter" style={{ ["--r" as string]: "-5deg", ["--d" as string]: "0s" }}>
        <span className="paper-tag">Letting agent</span>
        <p>Please send your last six months of payslips.</p>
      </div>
      <div className="paper p-grid" style={{ ["--r" as string]: "4deg", ["--d" as string]: "-2s" }}>
        <span className="paper-tag">income_v7_FINAL.xlsx</span>
        <table>
          <tbody>
            <tr>
              <td>3 Jun</td>
              <td>1,200 USDC</td>
              <td>= ?</td>
            </tr>
            <tr>
              <td>19 Jun</td>
              <td>2.5 SOL</td>
              <td>#####</td>
            </tr>
            <tr>
              <td>21 Jul</td>
              <td>6,000 BUILD</td>
              <td>??</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div className="paper p-note" style={{ ["--r" as string]: "-8deg", ["--d" as string]: "-4s" }}>
        <p>What was SOL worth on 19 June??</p>
      </div>
      <div className="paper p-math" style={{ ["--r" as string]: "6deg", ["--d" as string]: "-1s" }}>
        <p>2.5 × 142 × 1,500</p>
        <p>= 532,500 … I think</p>
      </div>
      <div className="paper p-shot" style={{ ["--r" as string]: "3deg", ["--d" as string]: "-3s" }}>
        <span className="paper-tag">screenshot_0412.png</span>
        <p className="bubble">sent you 1,200 USDC, thanks!</p>
      </div>
      <div className="paper p-reject" style={{ ["--r" as string]: "-3deg", ["--d" as string]: "-5s" }}>
        <p>Application on hold</p>
        <span className="ink-stamp small">Income not verified</span>
      </div>
    </div>
  );
}

export type StepId = "paste" | "price" | "pick" | "prove";

const STEPS: { id: StepId; n: string; word: string; text: string; soon?: boolean }[] = [
  { id: "paste", n: "1", word: "Paste", text: "Your wallet address. It is public, so no password and no connection." },
  { id: "price", n: "2", word: "Price", text: "Each payment is valued in your currency on the day it arrived." },
  { id: "pick", n: "3", word: "Pick", text: "Untick anything that was not income. The total follows." },
  { id: "prove", n: "4", word: "Prove", text: "Share a statement anyone can check for themselves.", soon: true },
];

/** "How": four keycaps. Pressing one takes you to that part of the page. */
export function StepKeys({ onStep }: { onStep: (id: StepId) => void }) {
  return (
    <ol className="keys">
      {STEPS.map((s, i) => (
        <li key={s.id}>
          <Reveal delay={i * 90}>
            <button type="button" className={`key${s.soon ? " soon" : ""}`} onClick={() => onStep(s.id)} aria-disabled={s.soon || undefined} aria-describedby={`key-${s.id}`}>
              <span className="key-cap">
                <span className="key-n">{s.n}</span>
                <span className="key-word">{s.word}</span>
              </span>
            </button>
            <p id={`key-${s.id}`} className="key-text">
              {s.text}
              {s.soon && <span className="key-soon"> Coming next.</span>}
            </p>
          </Reveal>
        </li>
      ))}
    </ol>
  );
}
