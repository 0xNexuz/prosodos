import { NextResponse } from "next/server";
import { checkRate, failure, UserError } from "@/lib/server/compute";
import { ID_RE, loadShared } from "@/lib/server/store";

export const dynamic = "force-dynamic";

/** Hand back a stamped statement by its short name, for the check page. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    checkRate(req, "light");
    const { id } = await params;
    if (!ID_RE.test(id)) throw new UserError("That link is not a Prosodos statement link.", 404);
    const shared = await loadShared(id);
    if (!shared) throw new UserError("No statement was found for this link. Ask the sender to copy it again.", 404);
    return NextResponse.json(shared, { headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    const f = failure(err, "short-link");
    return NextResponse.json({ error: f.message }, { status: f.status });
  }
}
