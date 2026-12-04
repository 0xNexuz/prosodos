import { NextResponse } from "next/server";

/** prosodos.vercel.app/s/abc opens the check page for that statement. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const to = new URL("/verify", req.url);
  to.searchParams.set("s", id.slice(0, 16));
  return NextResponse.redirect(to, 307);
}
