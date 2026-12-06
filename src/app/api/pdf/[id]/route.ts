import { checkRate, failure, UserError } from "@/lib/server/compute";
import { statementPdf } from "@/lib/server/pdf";
import { ID_RE, loadShared } from "@/lib/server/store";
import { explorerTx, networkLabel } from "@/lib/proof";

export const dynamic = "force-dynamic";

/** A stamped statement as a PDF file, by its short name. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    checkRate(req, "light");
    const { id } = await params;
    if (!ID_RE.test(id)) throw new UserError("That link is not a Prosodos statement link.", 404);
    const shared = await loadShared(id);
    if (!shared) throw new UserError("No statement was found for this link.", 404);
    const network = shared.network ?? "devnet";
    const pdf = await statementPdf(shared, `${new URL(req.url).origin}/s/${id}`, explorerTx(shared.tx, network), networkLabel(network));
    return new Response(Buffer.from(pdf), {
      headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="prosodos-statement-${id}.pdf"`, "Cache-Control": "private, no-store" },
    });
  } catch (err) {
    const f = failure(err, "pdf");
    return Response.json({ error: f.message }, { status: f.status });
  }
}
