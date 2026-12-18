import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import { can } from "@/lib/rbac";
import { canAccessCourse } from "@/lib/entitlements";
import { readFile } from "@/lib/storage";

export const runtime = "nodejs";

/** Lesson media: available to LMS staff, or to customers whose plan includes the lesson's course. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  const path = `/api/files/${id}/lesson`;
  const lesson = await db.lesson.findFirst({ where: { OR: [{ videoUrl: path }, { documentUrl: path }] }, include: { chapter: true } });
  const allowed = can(user, "lms.manage") || (lesson && user.customerId && (await canAccessCourse(user.customerId, lesson.chapter.courseId)));
  if (!allowed) return new NextResponse("Forbidden", { status: 403 });
  const f = await db.fileAsset.findUnique({ where: { id } });
  if (!f) return new NextResponse("Not found", { status: 404 });
  const data = await readFile(f.key);
  return new NextResponse(new Uint8Array(data), { headers: { "content-type": f.mimeType, "cache-control": "private, max-age=3600", "x-content-type-options": "nosniff" } });
}
