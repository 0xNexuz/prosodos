import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import qrcode from "qrcode-generator";
import { longDate, monthName, shortAddress, tokenAmount } from "@/lib/format";
import type { Shared } from "@/lib/share";
import type { StatementLine } from "@/lib/types";

/**
 * The statement as a real PDF file, built on the server so it downloads the
 * same way on a phone, inside a wallet app, or on a laptop. Built-in fonts
 * only, so amounts carry the currency code (NGN) rather than a symbol.
 */
const W = 595.28;
const H = 841.89;
const M = 42;
const INK = rgb(0.086, 0.082, 0.078);
const SOFT = rgb(0.36, 0.34, 0.32);
const LINE = rgb(0.8, 0.78, 0.74);
const GREEN = rgb(0.16, 0.37, 0.24);
const RED = rgb(0.76, 0.15, 0.13);
const NAVY = rgb(0.13, 0.22, 0.44);

/** Built-in PDF fonts know Western European letters only; anything else becomes "?". */
const plain = (text: string) => [...text].map((ch) => (ch >= " " && ch <= "~") || (ch >= "¡" && ch <= "ÿ") ? ch : ch === "’" ? "'" : "?").join("");
const amount = (minor: number | null, currency: string) => (minor == null ? "No price" : `${currency} ${Math.round(minor / 100).toLocaleString("en-US")}`);

function tagOf(l: StatementLine): { text: string; counted: boolean } {
  if (l.selfLinked) return { text: "Not counted: own money", counted: false };
  if (l.confidence === "solid") return { text: l.payerNew ? "Counted (new payer wallet)" : l.payerBusy ? "Counted (exchange-like wallet)" : "Counted", counted: true };
  if (l.confidence === "market") return { text: "Kept separate: smaller token", counted: false };
  if (l.confidence === "thin") return { text: "Not counted: thin market", counted: false };
  return { text: "Not counted: no price", counted: false };
}

export async function statementPdf(shared: Shared, checkUrl: string, explorerUrl: string, networkName: string): Promise<Uint8Array> {
  const s = shared.statement;
  const doc = await PDFDocument.create();
  doc.setTitle(`Income statement ${s.period.from} to ${s.period.to}`);
  doc.setAuthor("Prosodos");
  doc.setSubject("Proof of payments received");
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const mono = await doc.embedFont(StandardFonts.Courier);

  let page: PDFPage = doc.addPage([W, H]);
  let y = H - M;
  const text = (t: string, x: number, size: number, font: PDFFont = regular, color = INK) => page.drawText(plain(t), { x, y, size, font, color });
  const right = (t: string, x: number, size: number, font: PDFFont = regular, color = INK) => page.drawText(plain(t), { x: x - font.widthOfTextAtSize(plain(t), size), y, size, font, color });
  const rule = (weight = 0.6, color = LINE) => page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: weight, color });
  const room = (need: number) => {
    if (y - need > M + 24) return;
    page = doc.addPage([W, H]);
    y = H - M;
  };
  const wrap = (t: string, size: number, width: number, font: PDFFont = regular): string[] => {
    const out: string[] = [];
    let cur = "";
    for (const word of plain(t).split(" ")) {
      const next = cur ? `${cur} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) > width && cur) {
        out.push(cur);
        cur = word;
      } else cur = next;
    }
    if (cur) out.push(cur);
    return out;
  };
  const para = (t: string, size: number, color = SOFT, width = W - M * 2) => {
    for (const row of wrap(t, size, width)) {
      room(size + 4);
      text(row, M, size, regular, color);
      y -= size + 4;
    }
  };

  // Heading
  text("INCOME STATEMENT", M, 9, bold, NAVY);
  right(s.sample ? "SAMPLE: INVENTED DATA" : "PROSODOS", W - M, 9, bold, s.sample ? RED : NAVY);
  y -= 13;
  text("Proof of payments received on Solana", M, 9, regular, SOFT);
  y -= 10;
  rule(1.5, INK);
  y -= 20;

  const cols = [M, M + 250, M + 380];
  text("WALLET", cols[0]!, 7, bold, SOFT);
  text("PERIOD", cols[1]!, 7, bold, SOFT);
  text("CURRENCY", cols[2]!, 7, bold, SOFT);
  y -= 12;
  text(s.sample ? "sample-wallet" : s.wallet, cols[0]!, s.sample ? 10 : 7.5, mono);
  text(`${longDate(s.period.from)} to ${longDate(s.period.to)}`, cols[1]!, 9);
  text(s.currency, cols[2]!, 9, bold);
  y -= 30;

  text("INCOME RECEIVED", M, 7, bold, SOFT);
  y -= 30;
  text(amount(s.totals.verifiedMinor, s.currency), M, 30, bold);
  y -= 18;
  const live = s.lines.filter((l) => l.included && !l.dust);
  const counted = live.filter((l) => !l.selfLinked && l.confidence === "solid");
  para(`From ${counted.length} ${counted.length === 1 ? "payment" : "payments"} in well-known coins, sent by other people, each valued at the price on the day it arrived. Income in ${s.stability.monthsWithIncome} of ${s.stability.monthsInPeriod} months. Average month ${amount(s.stability.averageMonthMinor, s.currency)}, lowest month ${amount(s.stability.lowestMonthMinor, s.currency)}.`, 9);
  if (s.totals.marketMinor > 0) para(`Plus ${amount(s.totals.marketMinor, s.currency)} in smaller tokens, priced from live markets and kept as a separate figure.`, 9);
  if ((s.totals.busyPayerMinor ?? 0) > 0) para(`${amount(s.totals.busyPayerMinor ?? 0, s.currency)} of the total came from exchange-like wallets, which can be the owner's own withdrawals.`, 9);
  if (s.totals.newPayerMinor > 0) para(`${amount(s.totals.newPayerMinor, s.currency)} of the total came from payer wallets created shortly before they paid.`, 9);
  if ((s.totals.linkedCount ?? 0) > 0) para(`${s.totals.linkedCount} ${s.totals.linkedCount === 1 ? "payment" : "payments"} came from a wallet the owner had paid or funded and ${s.totals.linkedCount === 1 ? "is" : "are"} not counted.`, 9);
  if ((s.totals.dustCount ?? 0) > 0) para(`${s.totals.dustCount} tiny ${s.totals.dustCount === 1 ? "transfer" : "transfers"} worth under 10 US cents ${s.totals.dustCount === 1 ? "is" : "are"} left out as spam.`, 9);
  y -= 10;

  for (const w of s.warnings ?? []) para(`Note: ${w}`, 9, RED);
  if ((s.warnings ?? []).length > 0) y -= 4;

  // Check box: QR + link
  const boxH = 92;
  room(boxH + 12);
  const top = y;
  page.drawRectangle({ x: M, y: top - boxH, width: W - M * 2, height: boxH, borderColor: INK, borderWidth: 1.2 });
  const qr = qrcode(0, "M");
  qr.addData(checkUrl);
  qr.make();
  const n = qr.getModuleCount();
  const cell = 72 / (n + 4);
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++)
      if (qr.isDark(r, c)) page.drawRectangle({ x: M + 10 + (c + 2) * cell, y: top - 10 - (r + 3) * cell, width: cell + 0.05, height: cell + 0.05, color: INK });
  y = top - 24;
  text("CHECK THIS STATEMENT", M + 96, 11, bold);
  y -= 16;
  text(checkUrl.replace(/^https?:\/\//, ""), M + 96, 11, mono);
  y -= 15;
  text("Scan the square or type the address. The check is free and needs no account.", M + 96, 8, regular, SOFT);
  y -= 12;
  text(`It confirms the figures are unchanged, the stamp is on ${networkName}, and who shared it.`, M + 96, 8, regular, SOFT);
  doc.getPage(doc.getPageCount() - 1); // links are plain text so they survive printing
  y = top - boxH - 22;

  // Month by month
  const withIncome = s.months.filter((m) => m.payments > 0);
  if (withIncome.length > 0) {
    room(30);
    text("MONTHS WITH PAYMENTS", M, 7, bold, SOFT);
    y -= 6;
    rule(1, INK);
    y -= 13;
    for (const m of withIncome) {
      room(14);
      text(monthName(m.month), M, 9);
      text(`${m.payments} ${m.payments === 1 ? "payment" : "payments"}`, M + 160, 9, regular, SOFT);
      right(amount(m.verifiedMinor, s.currency), W - M, 9, bold);
      y -= 5;
      rule();
      y -= 12;
    }
    y -= 8;
  }

  // Payments
  room(40);
  text("PAYMENTS", M, 7, bold, SOFT);
  y -= 6;
  rule(1, INK);
  y -= 13;
  for (const l of live) {
    room(26);
    const tag = tagOf(l);
    text(`${tokenAmount(l.amount)} ${l.symbol}`.slice(0, 34), M, 9, bold);
    text(longDate(l.receivedAt.slice(0, 10)), M + 170, 8.5, regular, SOFT);
    text(tag.text, M + 262, 8, bold, tag.counted ? GREEN : RED);
    right(amount(l.valueMinor, s.currency), W - M, 9, tag.counted ? bold : regular, tag.counted ? INK : SOFT);
    y -= 10;
    text(`from ${s.sample ? (l.sender ?? "unknown") : shortAddress(l.sender)}   tx ${l.signature.slice(0, 20)}...`, M, 6.5, mono, SOFT);
    y -= 5;
    rule();
    y -= 12;
  }
  if (live.length === 0) {
    text("No payments were received in this period.", M, 9, regular, SOFT);
    y -= 14;
  }

  // Foot
  y -= 6;
  room(74);
  rule(1, INK);
  y -= 13;
  text("STATEMENT FINGERPRINT", M, 7, bold, SOFT);
  y -= 10;
  text(s.fingerprint, M, 7.5, mono);
  y -= 13;
  text(`STAMP ON ${networkName.toUpperCase()}`, M, 7, bold, SOFT);
  y -= 10;
  text(shared.tx, M, 6.2, mono);
  y -= 9;
  text(explorerUrl.replace(/^https?:\/\//, "").slice(0, 110), M, 5.8, mono, SOFT);
  y -= 14;
  para(`${shared.ownerSig ? "Shared by the wallet's owner, who signed for it. " : ""}Payments read from Solana. Data by CoinGecko API (coingecko.com/en/api). The fingerprint changes if any figure above is changed. This statement lists payments received. It is not a tax document.`, 7.5);

  const pages = doc.getPages();
  pages.forEach((p, i) => p.drawText(`Prosodos income statement   page ${i + 1} of ${pages.length}`, { x: M, y: 24, size: 7, font: regular, color: SOFT }));
  return doc.save();
}
