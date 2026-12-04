import { NextResponse } from "next/server";
import { checkRate, coinGecko, computeStatement, failure, parseQuery, sampleStatement } from "@/lib/server/compute";
import { withExclusions } from "@/lib/statement";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const excluded = (q.get("exclude") ?? "").split(",").filter(Boolean).slice(0, 500);
  try {
    if (q.get("sample") === "1") return NextResponse.json(await sampleStatement(excluded));
    const query = parseQuery({ wallet: q.get("wallet"), currency: q.get("currency"), from: q.get("from"), to: q.get("to") });
    coinGecko(); // fail early, with a plain message, when no key is set
    checkRate(req);
    return NextResponse.json(await withExclusions(await computeStatement(query), excluded));
  } catch (err) {
    const f = failure(err, "statement");
    return NextResponse.json({ error: f.message }, { status: f.status });
  }
}
