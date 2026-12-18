import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { apiError, assertSameOrigin } from "@/lib/http";

export async function GET() {
  try {
    const user = await requireUser();
    const items = await db.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 30 });
    return NextResponse.json({ items });
  } catch (e) { return apiError(e); }
}

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    const body = z.object({ all: z.boolean().optional(), id: z.string().optional() }).parse(await req.json());
    await db.notification.updateMany({ where: { userId: user.id, readAt: null, ...(body.id ? { id: body.id } : {}) }, data: { readAt: new Date() } });
    return NextResponse.json({ ok: true });
  } catch (e) { return apiError(e); }
}
