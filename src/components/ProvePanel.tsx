"use client";

import { useEffect, useState } from "react";
import { base58Encode } from "@/lib/base58";
import { explorerTx, networkLabel, ownershipMessage, type StampNetwork } from "@/lib/proof";
import { addRecent, readRecent, writeRecent } from "@/lib/recent";
import { pack } from "@/lib/share";
import type { Statement } from "@/lib/types";
import { QrCode } from "./QrCode";

/** The few things every Solana browser wallet offers. */
interface InjectedWallet {
  connect(): Promise<{ publicKey?: { toString(): string } } | void>;
  publicKey?: { toString(): string } | null;
  signMessage(message: Uint8Array, display?: string): Promise<{ signature: Uint8Array } | Uint8Array>;
}

function findWallet(): InjectedWallet | null {
  const w = window as unknown as { phantom?: { solana?: InjectedWallet }; solflare?: InjectedWallet; backpack?: { solana?: InjectedWallet } | InjectedWallet; solana?: InjectedWallet };
  const backpack = w.backpack && "solana" in w.backpack ? w.backpack.solana : (w.backpack as InjectedWallet | undefined);
  return w.phantom?.solana ?? w.solflare ?? backpack ?? w.solana ?? null;
}

type Done = { link: string; short: boolean; tx: string; network: StampNetwork };

/** Step 4. Stamp the statement on Solana and get a link anyone can check. */
export function ProvePanel({ statement }: { statement: Statement }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [copied, setCopied] = useState(false);

  // Any change to the figures makes an earlier stamp out of date.
  useEffect(() => {
    setDone(null);
    setError(null);
  }, [statement.fingerprint]);

  async function go() {
    setBusy(true);
    setError(null);
    try {
      const excluded = statement.lines.filter((l) => !l.included).map((l) => l.id);
      let payload: Record<string, unknown>;
      if (statement.sample) payload = { sample: true, excluded };
      else {
        const wallet = findWallet();
        if (!wallet) throw new Error("No Solana wallet was found in this browser. Open this page in the browser where your wallet is installed, or inside your wallet app.");
        const connected = await wallet.connect();
        const address = (connected && connected.publicKey ? connected.publicKey : wallet.publicKey)?.toString();
        if (address !== statement.wallet) throw new Error("The wallet you connected is a different one from the wallet on this statement. Switch to the right wallet and try again.");
        const signed = await wallet.signMessage(new TextEncoder().encode(ownershipMessage(statement.wallet, statement.fingerprint)), "utf8");
        const signature = signed instanceof Uint8Array ? signed : signed.signature;
        payload = { wallet: statement.wallet, currency: statement.currency, from: statement.period.from, to: statement.period.to, excluded, fingerprint: statement.fingerprint, ownerSig: base58Encode(signature) };
      }
      const res = await fetch("/api/stamp", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "The statement could not be stamped. Please try again.");
      const network = (body.network === "mainnet" ? "mainnet" : "devnet") as StampNetwork;
      if (typeof body.short === "string" && body.short) {
        setDone({ link: `${window.location.origin}/s/${body.short}`, short: true, tx: body.tx as string, network });
        // Remembered on this device so the link and PDF can be found again later.
        writeRecent(addRecent(readRecent(), { id: body.short, wallet: statement.wallet, currency: statement.currency, totalMinor: statement.totals.verifiedMinor, from: statement.period.from, to: statement.period.to, at: new Date().toISOString(), sample: statement.sample }));
      }
      else {
        // Storage was unavailable, so the statement travels inside the link instead.
        const packed = await pack({ statement: body.statement as Statement, tx: body.tx as string, network, seal: body.seal as string | undefined, ownerSig: body.ownerSig as string | undefined });
        setDone({ link: `${window.location.origin}/verify#${packed}`, short: false, tx: body.tx as string, network });
      }
    } catch (e) {
      const m = e instanceof Error ? e.message : "";
      setError(/reject|denied|cancel/i.test(m) ? "You cancelled the request in your wallet. Nothing was stamped." : m || "The statement could not be stamped. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="prove" id="prove" aria-label="Prove it">
      <div className="prove-head">
        <span className="city-n">4</span>
        <h2 className="section-title first">Prove it</h2>
      </div>

      {!done ? (
        <>
          <p className="section-help">
            {statement.sample
              ? "Stamp this sample to see what a landlord or bank officer would see when they check it."
              : "Confirm the wallet is yours, and we stamp these exact figures on Solana."}
          </p>
          {!statement.sample && (
            <div className="why-wallet">
              <p className="why-wallet-title">Why your wallet opens next</p>
              <ul>
                <li>
                  <strong>To prove the wallet is yours.</strong> Anyone can paste any address. Only its owner can sign for it, and the checker is told you did.
                </li>
                <li>
                  <strong>You sign a short message, not a payment.</strong> No money moves, nothing can be spent, and your wallet shows the exact words before you approve.
                </li>
                <li>
                  <strong>The stamp costs you nothing.</strong> Prosodos pays the small network fee from its own wallet.
                </li>
              </ul>
            </div>
          )}
          <button type="button" className="btn" onClick={() => void go()} disabled={busy}>
            {busy ? "Stamping…" : statement.sample ? "Stamp this sample" : "Confirm it is mine and stamp it"}
          </button>
          {busy && <p className="prove-wait" role="status">Writing the stamp to Solana. This takes a few seconds.</p>}
          {error && (
            <p className="notice error" role="alert">
              {error}
            </p>
          )}
        </>
      ) : (
        <div className="prove-done" role="status">
          <span className="ink-stamp green" aria-hidden="true">
            Stamped
          </span>
          <p className="section-help">
            {done.short
              ? "Send this link, or download the statement as a PDF: the link and the square are printed on it. Whoever is asking needs no wallet and no account. We keep a copy of this stamped statement so the link works, and this browser remembers it under Your recent statements."
              : "Send this link to whoever is asking. They need no wallet and no account. Everything they check is inside the link."}
          </p>
          <div className="share-row">
            <input readOnly value={done.link} aria-label="Link to share" onFocus={(e) => e.currentTarget.select()} />
            <button
              type="button"
              className="btn ghost"
              onClick={() => {
                void navigator.clipboard?.writeText(done.link).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1800);
                });
              }}
            >
              {copied ? "Copied" : "Copy link"}
            </button>
            <a className="btn" href={done.link} target="_blank" rel="noreferrer">
              Open as the checker
            </a>
          </div>
          <div className="share-actions">
            {done.short ? (
              <a className="btn" href={`/api/pdf/${done.link.split("/s/")[1]}`} download>
                Download PDF
              </a>
            ) : (
              <button type="button" className="btn" onClick={() => window.print()}>
                Save as PDF
              </button>
            )}
          </div>
          {done.short && (
            <div className="check-card">
              <QrCode value={done.link} label="Scan to check this statement" />
              <div>
                <p className="check-card-title">Check this statement</p>
                <p className="mono check-card-link">{done.link.replace(/^https?:\/\//, "")}</p>
                <p className="check-card-help">Scan the square or type the address. The check is free and needs no account.</p>
              </div>
            </div>
          )}
          <p className="prove-small">
            <a href={explorerTx(done.tx, done.network)} target="_blank" rel="noreferrer">
              See the stamp on the {networkLabel(done.network)}
            </a>
            .
          </p>
        </div>
      )}
    </section>
  );
}
