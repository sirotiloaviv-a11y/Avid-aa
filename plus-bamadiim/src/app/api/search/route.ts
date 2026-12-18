import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { apiError } from "@/lib/http";
import { can, customerScope, leadScope } from "@/lib/rbac";

/** Global search — every result set is scoped by the caller's permissions (record-level). */
export async function GET(req: Request) {
  try {
    const user = await requireUser();
    const q = new URL(req.url).searchParams.get("q")?.trim().slice(0, 60) ?? "";
    if (q.length < 2) return NextResponse.json({ results: [] });
    const results: { type: string; id: string; title: string; subtitle?: string; href: string }[] = [];
    const text = { contains: q, mode: "insensitive" as const };
    if (can(user, "crm.leads.read.all") || can(user, "crm.leads.read.own")) {
      const leads = await db.lead.findMany({ where: { ...leadScope(user), mergedIntoId: null, OR: [{ firstName: text }, { lastName: text }, { phone: { contains: q } }, { email: text }] }, take: 6 });
      results.push(...leads.map((l) => ({ type: "lead", id: l.id, title: `${l.firstName} ${l.lastName}`, subtitle: "ליד", href: `/dashboard/crm/${l.id}` })));
    }
    if (can(user, "coaching.clients.read.own") || can(user, "coaching.clients.read.all") || can(user, "company.dashboard")) {
      const customers = await db.customer.findMany({ where: { ...customerScope(user), user: { OR: [{ firstName: text }, { lastName: text }] } }, include: { user: true }, take: 6 });
      results.push(...customers.map((c) => ({ type: "customer", id: c.id, title: `${c.user.firstName} ${c.user.lastName}`, subtitle: "לקוח", href: `/dashboard/coach/clients/${c.id}` })));
    }
    if (user.role !== "CUSTOMER") {
      const courses = await db.course.findMany({ where: { title: text }, take: 4 });
      results.push(...courses.map((c) => ({ type: "course", id: c.id, title: c.title, subtitle: "קורס", href: `/dashboard/lms/${c.id}` })));
    }
    return NextResponse.json({ results });
  } catch (e) { return apiError(e); }
}
