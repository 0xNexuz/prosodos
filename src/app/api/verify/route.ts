import { NextResponse } from "next/server";
import { base58Decode } from "@/lib/base58";
import { memoText, networkLabel, ownershipMessage, type StampNetwork } from "@/lib/proof";
import { readStamp, sealIsValid } from "@/lib/server/anchor";
import { checkRate, failure, mainnetRpc, UserError } from "@/lib/server/compute";
import { verifyDetached } from "@/lib/server/ed25519";
import { ID_RE, loadKept, loadShared } from "@/lib/server/store";
import { extractIncoming, type ParsedTx } from "@/lib/solana/incoming";
import { checkDocument, formatAmount } from "@/lib/statement";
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
    const body = (await req.json().catch(() => null)) as { statement?: unknown; tx?: unknown; ownerSig?: unknown; seal?: unknown; network?: unknown } | null;
    if (!body || !looksLikeStatement(body.statement)) throw new UserError("This link does not contain a statement.");
    const s = body.statement;
    const tx = typeof body.tx === "string" ? body.tx : "";

    // 1. document: fingerprint, sums, and (when we kept the stamped copy) that this is that copy.
    const kept = await loadKept(tx).catch(() => null);
    const doc = await checkDocument(s, kept && kept.tx === tx ? kept.statement : null);
    const recomputed = doc.fingerprint;
    const document: Check = { ok: doc.ok, detail: doc.detail };

    // 2. stamp: the public record on Solana, backed by Prosodos's own signature that needs no network.
    let stamp: Check;
    let stampedAt: number | null = null;
    // The network comes from the copy kept at stamping when there is one, so a link cannot relabel a test stamp as a main-network one.
    const claimedNetwork = kept?.network ?? body.network;
    const network: StampNetwork = claimedNetwork === "mainnet" ? "mainnet" : "devnet";
    const where = networkLabel(network);
    const sealed = typeof body.seal === "string" && sealIsValid(memoText({ wallet: s.wallet, fingerprint: recomputed, sample: s.sample }), body.seal);
    const record = /^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(tx) ? await readStamp(tx, network).catch(() => undefined) : null;
    if (record && record.byProsodos && record.fingerprint === recomputed && record.wallet === s.wallet) {
      stampedAt = record.stampedAt;
      stamp = { ok: true, detail: `Prosodos worked out these exact figures from Solana and CoinGecko data, and recorded them on the ${where}.` };
    } else if (record && !record.byProsodos) stamp = { ok: false, detail: "A stamp exists, but it was not made by Prosodos." };
    else if (record) stamp = { ok: false, detail: "The stamp on Solana is for different figures than the ones shown here." };
    else if (sealed) {
      // No public record could be read, but only Prosodos can produce this signature for these exact figures.
      stamp = { ok: true, detail: `Prosodos signed for these exact figures. The public copy on the ${where} could not be read just now${network === "devnet" ? " (test networks are cleared from time to time)" : ""}, but the signature itself is genuine.` };
    } else if (record === undefined) stamp = { ok: null, detail: `The ${where} could not be reached to read the stamp. Try again shortly.` };
    else stamp = { ok: false, detail: "No Prosodos stamp was found for this statement." };

    // 3. owner
    let owner: Check;
    if (s.sample) owner = { ok: null, detail: "This is a sample with invented data, so there is no real wallet owner." };
    else {
      const sig = base58Decode(typeof body.ownerSig === "string" ? body.ownerSig : "");
      const pub = base58Decode(s.wallet);
      const ok = !!sig && !!pub && verifyDetached(pub, new TextEncoder().encode(ownershipMessage(s.wallet, recomputed)), sig);
      owner = ok ? { ok: true, detail: "The wallet's owner signed for this exact statement. That shows the owner made it. It does not show that whoever sent you the link is the owner, so ask for it from the person directly." } : { ok: false, detail: "There is no valid signature from this wallet for this statement." };
    }

    // 4. payments
    let payments: Check;
    const counted = s.lines.filter((l) => l.included && !l.selfLinked && !l.dust);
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

    // 5. payers: not pass or fail, but something a careful reader should know.
    const headline = counted.filter((l) => l.confidence === "solid");
    const fresh = headline.filter((l) => l.payerNew).length;
    const busy = headline.filter((l) => l.payerBusy).length;
    const payers: Check = s.sample && fresh === 0 ? { ok: null, detail: "Sample payers are invented." } : busy > 0 && fresh === 0 ? { ok: null, detail: `${busy} of ${headline.length} counted payments came from exchange-like wallets. That can be an employer paying from an exchange, or this person's own withdrawal. It is worth asking which.` } : fresh === 0 ? { ok: true, detail: "The biggest payers were looked into. None was a brand-new wallet, an exchange-like wallet, or a wallet this person paid in the period. Payer wallets with a long history are not traced further back, so this does not prove who they belong to." } : { ok: null, detail: `${fresh} of ${headline.length} counted payments came from a payer wallet created less than 30 days before it paid. That can be a new client. It is worth asking who they are.` };

    // Money that looked like the owner's own is never counted, but the reader should know it was there.
    const own = s.totals.linkedCount ?? 0;
    if (own > 0) {
      payers.detail += ` ${own} ${own === 1 ? "payment" : "payments"} came from a wallet this person had paid or funded, and ${own === 1 ? "is" : "are"} not counted.`;
      if (payers.ok === true) payers.ok = null;
    }

    const checks = { document, stamp, owner, payments, payers };
    const anyFail = Object.values(checks).some((c) => c.ok === false);
    const incomplete = stamp.ok === null || (payments.ok === null && !s.sample && counted.length > 0);
    const verdict = anyFail ? "problem" : incomplete ? "incomplete" : s.sample ? "sample" : "genuine";
    return NextResponse.json({ verdict, checks, stampedAt, network, fingerprint: recomputed });
  } catch (err) {
    const f = failure(err, "verify");
    return NextResponse.json({ error: f.message }, { status: f.status });
  }
}

/**
 * The same check by short name, so anyone can run it from an address bar or a
 * script: /api/verify?s=<name>. Adding &edit=1, &edit=avg or &edit=name edits
 * the statement first, to show an edited copy being caught.
 */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const id = url.searchParams.get("s") ?? "";
    if (!ID_RE.test(id)) throw new UserError("Add ?s= and the short name from a statement link.", 400);
    const shared = await loadShared(id);
    if (!shared) throw new UserError("No statement was found for this link.", 404);
    // edit=1 raises the total; edit=avg raises only the "average month" line; edit=name renames the first token.
    const edit = url.searchParams.get("edit");
    const st = shared.statement;
    const statement =
      edit === "1"
        ? { ...st, totals: { ...st.totals, verifiedMinor: st.totals.verifiedMinor + 100_000_000 } }
        : edit === "avg"
          ? { ...st, stability: { ...st.stability, averageMonthMinor: st.stability.averageMonthMinor * 10 + 100_000 } }
          : edit === "name"
            ? { ...st, lines: st.lines.map((l, i) => (i === 0 ? { ...l, symbol: "BTC" } : l)) }
            : st;
    return POST(new Request(req.url, { method: "POST", headers: req.headers, body: JSON.stringify({ ...shared, statement }) }));
  } catch (err) {
    const f = failure(err, "verify");
    return NextResponse.json({ error: f.message }, { status: f.status });
  }
}
