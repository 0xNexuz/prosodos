import { NextResponse } from "next/server";
import { base58Decode } from "@/lib/base58";
import { ownershipMessage } from "@/lib/proof";
import { readStamp } from "@/lib/server/anchor";
import { checkRate, failure, mainnetRpc, UserError } from "@/lib/server/compute";
import { verifyDetached } from "@/lib/server/ed25519";
import { extractIncoming, type ParsedTx } from "@/lib/solana/incoming";
import { fingerprintOf, formatAmount, summarize } from "@/lib/statement";
import type { Statement } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_LINES = 500;
const MAX_CHAIN_CHECKS = 40;

type Check = { ok: boolean | null; detail: string };

function looksLikeStatement(s: unknown): s is Statement {
  const x = s as Statement;
  return !!x && typeof x === "object" && typeof x.wallet === "string" && typeof x.currency === "string" && typeof x.fingerprint === "string" && !!x.period && !!x.totals && Array.isArray(x.lines) && x.lines.length <= MAX_LINES;
}

/**
 * Check a shared statement. Four independent questions:
 *  1. document  - do the figures add up, and do they match their own fingerprint?
 *  2. stamp     - was exactly this fingerprint stamped on Solana by Prosodos?
 *  3. owner     - did the wallet's owner sign for it?
 *  4. payments  - do the listed payments really exist on Solana, with these amounts?
 */
export async function POST(req: Request) {
  try {
    checkRate(req, "light");
    const body = (await req.json().catch(() => null)) as { statement?: unknown; tx?: unknown; ownerSig?: unknown } | null;
    if (!body || !looksLikeStatement(body.statement)) throw new UserError("This link does not contain a statement.");
    const s = body.statement;
    const tx = typeof body.tx === "string" ? body.tx : "";

    // 1. document
    const { fingerprint: claimed, ...rest } = s;
    const recomputed = await fingerprintOf(rest);
    const sums = summarize(s.lines, s.period);
    const totalsAgree = JSON.stringify(sums.totals) === JSON.stringify(s.totals);
    const document: Check =
      recomputed !== claimed
        ? { ok: false, detail: "The figures do not match the statement's fingerprint. Something was changed after it was made." }
        : !totalsAgree
          ? { ok: false, detail: "The total does not equal the sum of the payments listed." }
          : { ok: true, detail: "The figures are exactly as they were when the statement was made, and the total adds up." };

    // 2. stamp
    let stamp: Check;
    let stampedAt: number | null = null;
    const record = /^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(tx) ? await readStamp(tx).catch(() => undefined) : null;
    if (record === undefined) stamp = { ok: null, detail: "The Solana test network could not be reached to read the stamp. Try again shortly." };
    else if (!record) stamp = { ok: false, detail: "No Prosodos stamp was found for this statement." };
    else if (!record.byProsodos) stamp = { ok: false, detail: "A stamp exists, but it was not made by Prosodos." };
    else if (record.fingerprint !== recomputed || record.wallet !== s.wallet) stamp = { ok: false, detail: "The stamp on Solana is for different figures than the ones shown here." };
    else {
      stampedAt = record.stampedAt;
      stamp = { ok: true, detail: "Prosodos worked out these exact figures from Solana and CoinGecko data, and recorded them on Solana (test network)." };
    }

    // 3. owner
    let owner: Check;
    if (s.sample) owner = { ok: null, detail: "This is a sample with invented data, so there is no real wallet owner." };
    else {
      const sig = base58Decode(typeof body.ownerSig === "string" ? body.ownerSig : "");
      const pub = base58Decode(s.wallet);
      const ok = !!sig && !!pub && verifyDetached(pub, new TextEncoder().encode(ownershipMessage(s.wallet, recomputed)), sig);
      owner = ok ? { ok: true, detail: "The person who shared this controls the wallet: they signed for this statement with it." } : { ok: false, detail: "There is no valid signature from this wallet for this statement." };
    }

    // 4. payments
    let payments: Check;
    const counted = s.lines.filter((l) => l.included && !l.selfLinked);
    if (s.sample) payments = { ok: null, detail: "Sample payments are invented, so they are not on Solana." };
    else if (counted.length === 0) payments = { ok: null, detail: "There are no payments to check." };
    else {
      const rpc = mainnetRpc();
      const sample = counted.slice(0, MAX_CHAIN_CHECKS);
      let found = 0;
      let unreachable = false;
      let cursor = 0;
      const worker = async () => {
        for (;;) {
          const line = sample[cursor++];
          if (!line) return;
          try {
            const t = await rpc.call<ParsedTx | null>("getTransaction", [line.signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "finalized" }]);
            const match = t && extractIncoming(t, s.wallet).some((p) => p.kind === "received" && p.mint === line.mint && formatAmount(p.rawAmount, p.decimals) === line.amount);
            if (match) found++;
          } catch {
            unreachable = true;
          }
        }
      };
      await Promise.all(Array.from({ length: 4 }, worker));
      const of = `${found} of ${sample.length}`;
      const partial = counted.length > sample.length ? ` (the first ${sample.length} of ${counted.length} were checked)` : "";
      payments = unreachable && found < sample.length ? { ok: null, detail: `Solana could not be fully reached. ${of} payments were confirmed so far.` } : found === sample.length ? { ok: true, detail: `${of} payments were found on Solana with exactly these amounts${partial}.` } : { ok: false, detail: `Only ${of} payments could be found on Solana with these amounts${partial}.` };
    }

    const checks = { document, stamp, owner, payments };
    const anyFail = Object.values(checks).some((c) => c.ok === false);
    const incomplete = stamp.ok === null || payments.ok === null && !s.sample;
    const verdict = anyFail ? "problem" : incomplete ? "incomplete" : s.sample ? "sample" : "genuine";
    return NextResponse.json({ verdict, checks, stampedAt, fingerprint: recomputed });
  } catch (err) {
    const f = failure(err, "verify");
    return NextResponse.json({ error: f.message }, { status: f.status });
  }
}
