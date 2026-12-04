import { NextResponse } from "next/server";
import { base58Decode } from "@/lib/base58";
import { memoText, ownershipMessage } from "@/lib/proof";
import { seal, stamp, stampNetwork } from "@/lib/server/anchor";
import { checkRate, computeStatement, failure, parseQuery, sampleStatement, UserError } from "@/lib/server/compute";
import { verifyDetached } from "@/lib/server/ed25519";
import { saveShared } from "@/lib/server/store";
import { withExclusions } from "@/lib/statement";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface Body {
  sample?: boolean;
  wallet?: string;
  currency?: string;
  from?: string;
  to?: string;
  excluded?: string[];
  /** Fingerprint the owner saw and signed. */
  fingerprint?: string;
  ownerSig?: string;
}

/**
 * Stamp a statement on Solana devnet.
 *
 * The server never stamps figures a browser sends it. It rebuilds the statement
 * itself from Solana and CoinGecko, and stamps only if that matches what the
 * owner signed. So a stamp means "Prosodos computed these figures", not "someone
 * typed these figures".
 */
export async function POST(req: Request) {
  try {
    checkRate(req);
    const body = (await req.json().catch(() => null)) as Body | null;
    if (!body || typeof body !== "object") throw new UserError("Nothing to stamp.");
    const excluded = Array.isArray(body.excluded) ? body.excluded.filter((x) => typeof x === "string").slice(0, 500) : [];

    if (body.sample) {
      const statement = await sampleStatement(excluded);
      const memo = memoText(statement);
      const out = { statement, tx: await stamp(memo), seal: seal(memo), network: stampNetwork() };
      return NextResponse.json({ ...out, short: await saveShared(out) });
    }

    const query = parseQuery(body);
    const statement = await withExclusions(await computeStatement(query), excluded);
    if (statement.fingerprint !== body.fingerprint) {
      // Prices or liquidity moved since the owner looked. Hand back the fresh figures to confirm again.
      return NextResponse.json({ error: "The figures were refreshed. Please check them and confirm again.", statement }, { status: 409 });
    }
    const sig = base58Decode(body.ownerSig ?? "");
    const pub = base58Decode(query.wallet);
    const message = new TextEncoder().encode(ownershipMessage(query.wallet, statement.fingerprint));
    if (!sig || !pub || !verifyDetached(pub, message, sig)) throw new UserError("That signature does not belong to this wallet, so the statement was not stamped.", 403);

    const memo = memoText(statement);
    const out = { statement, tx: await stamp(memo), seal: seal(memo), network: stampNetwork(), ownerSig: body.ownerSig };
    return NextResponse.json({ ...out, short: await saveShared(out) });
  } catch (err) {
    const f = failure(err, "stamp");
    return NextResponse.json({ error: f.message }, { status: f.status });
  }
}
