import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import { readFile, verifyFileSignature } from "@/lib/storage";

export const runtime = "nodejs";

/** Signed, user-bound, short-lived file download. Signature AND current session must match. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const url = new URL(req.url);
  const u = url.searchParams.get("u") ?? "", exp = url.searchParams.get("exp") ?? "", sig = url.searchParams.get("sig") ?? "";
  const user = await getCurrentUser();
  if (!user || user.id !== u || !verifyFileSignature(id, u, exp, sig)) return new NextResponse("Forbidden", { status: 403 });
  const f = await db.fileAsset.findUnique({ where: { id } });
  if (!f) return new NextResponse("Not found", { status: 404 });
  const data = await readFile(f.key);
  return new NextResponse(new Uint8Array(data), { headers: { "content-type": f.mimeType, "content-disposition": `inline; filename*=UTF-8''${encodeURIComponent(f.filename)}`, "cache-control": "private, max-age=300", "x-content-type-options": "nosniff" } });
}
