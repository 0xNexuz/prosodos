"use client";

import { useEffect, useState } from "react";
import { longDate, money, shortAddress } from "@/lib/format";
import { readRecent, removeRecent, writeRecent, type RecentStatement } from "@/lib/recent";

/** Statements stamped in this browser: get the link back, or the PDF again. */
export function RecentStatements() {
  const [list, setList] = useState<RecentStatement[]>([]);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => setList(readRecent());
    sync();
    window.addEventListener("prosodos:recent", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("prosodos:recent", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  if (list.length === 0) return null;

  return (
    <section className="recent" aria-labelledby="recent-title">
      <h2 className="recent-title" id="recent-title">
        Your recent statements
      </h2>
      <p className="recent-help">Stamped in this browser. The list is kept on this device only, so it will not appear on another phone or computer. The links keep working either way.{" "}
        <strong>Anyone who uses this browser can see it</strong>, so clear it on a shared phone or computer.
      </p>
      <ul className="recent-list">
        {list.map((e) => {
          const link = `${window.location.origin}/s/${e.id}`;
          return (
            <li key={e.id} className="recent-item">
              <div className="recent-main">
                <p className="recent-total">{e.sample ? "Sample statement" : money(e.totalMinor, e.currency)}</p>
                <p className="recent-meta">
                  {e.sample ? "" : `Wallet ${shortAddress(e.wallet)} · `}
                  {longDate(e.from)} to {longDate(e.to)}
                </p>
                <p className="recent-meta mono">{link.replace(/^https?:\/\//, "")}</p>
                <p className="recent-meta">Stamped {longDate(e.at.slice(0, 10))}</p>
              </div>
              <div className="recent-actions">
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => {
                    void navigator.clipboard?.writeText(link).then(() => {
                      setCopied(e.id);
                      setTimeout(() => setCopied(null), 1800);
                    });
                  }}
                >
                  {copied === e.id ? "Copied" : "Copy link"}
                </button>
                <a className="btn ghost" href={`/s/${e.id}`} target="_blank" rel="noreferrer">
                  Open check
                </a>
                <a className="btn" href={`/api/pdf/${e.id}`} download>
                  Download PDF
                </a>
                <button type="button" className="link-btn recent-remove" onClick={() => writeRecent(removeRecent(readRecent(), e.id))} aria-label={`Remove this statement from the list on this device`}>
                  Remove from list
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <button type="button" className="link-btn recent-clear" onClick={() => writeRecent([])}>
        Clear this list from this device
      </button>
    </section>
  );
}
