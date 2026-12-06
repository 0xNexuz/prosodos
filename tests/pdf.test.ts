import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { sampleStatement } from "@/lib/sample";
import { statementPdf } from "@/lib/server/pdf";

describe("statement PDF", () => {
  it("builds a readable PDF, even when a token name has letters the built-in fonts lack", async () => {
    const statement = await sampleStatement([]);
    statement.lines[0] = { ...statement.lines[0]!, symbol: "USⅮΤ ₦" };
    const bytes = await statementPdf({ statement, tx: "4VoFeTCKwyjfdLRVUYjB2nGqwJ2nVsJzGmYnrWrrdwzN3h2udPGFP9bUbUpBpDZp2ZGSGwbCNDQjRAqd2y82F5rx", network: "devnet" }, "https://prosodos.vercel.app/s/jYeneB7VY9F", "https://explorer.solana.com/tx/abc?cluster=devnet", "Solana test network");
    expect(Buffer.from(bytes.subarray(0, 5)).toString()).toBe("%PDF-");
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(1);
    expect(doc.getPageCount()).toBeLessThanOrEqual(2);
    if (process.env.PDF_OUT) writeFileSync(process.env.PDF_OUT, bytes);
  });
});
