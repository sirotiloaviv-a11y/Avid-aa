import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requirePage } from "@/lib/session";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/dash/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";
export const metadata = { title: "Audit Log" };
const PAGE = 50;
const ACTOR_HE: Record<string, string> = { USER: "משתמש", SYSTEM: "מערכת", AI_AGENT: "סוכן AI", WEBHOOK: "Webhook" };

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ q?: string; entity?: string; actorType?: string; page?: string }> }) {
  const viewer = await requirePage("company.audit");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const where: Prisma.AuditLogWhereInput = {
    ...(sp.q ? { OR: [{ action: { contains: sp.q, mode: "insensitive" } }, { entityId: sp.q }, { actor: { email: { contains: sp.q, mode: "insensitive" } } }] } : {}),
    ...(sp.entity ? { entity: sp.entity } : {}),
    ...(sp.actorType ? { actorType: sp.actorType } : {}),
  };
  const [rows, total, entities] = await Promise.all([
    db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE, take: PAGE, include: { actor: { select: { firstName: true, lastName: true, email: true } } } }),
    db.auditLog.count({ where }),
    db.auditLog.groupBy({ by: ["entity"], _count: true, orderBy: { entity: "asc" } }),
  ]);
  // Viewing the audit log is itself audited (once per page view is enough).
  await db.auditLog.create({ data: { actorId: viewer.id, action: "audit.viewed", entity: "AuditLog", meta: { page, filters: { q: sp.q ?? null, entity: sp.entity ?? null } } } });
  const qs = (p: number) => `?${new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), ...(sp.entity ? { entity: sp.entity } : {}), ...(sp.actorType ? { actorType: sp.actorType } : {}), page: String(p) })}`;
  const pages = Math.max(1, Math.ceil(total / PAGE));
  return (
    <div className="space-y-6">
      <PageHeader title="Audit Log" description="רישום בלתי ניתן לעריכה של פעולות רגישות. שדות סודיים מוסתרים לפני השמירה." />
      <form className="flex flex-wrap gap-2" role="search">
        <input name="q" defaultValue={sp.q} placeholder="פעולה, מזהה או אימייל" aria-label="חיפוש" className="h-9 min-w-56 rounded-lg border bg-background px-3 text-sm" />
        <select name="entity" defaultValue={sp.entity ?? ""} aria-label="ישות" className="h-9 rounded-lg border bg-background px-2 text-sm"><option value="">כל הישויות</option>{entities.map((e) => <option key={e.entity} value={e.entity}>{e.entity} ({e._count})</option>)}</select>
        <select name="actorType" defaultValue={sp.actorType ?? ""} aria-label="סוג מבצע" className="h-9 rounded-lg border bg-background px-2 text-sm"><option value="">כל המבצעים</option>{Object.entries(ACTOR_HE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <Button type="submit" size="sm">סינון</Button>
      </form>
      <Card><CardContent className="overflow-x-auto pt-4">
        <Table><THead><TR><TH>זמן</TH><TH>מבצע</TH><TH>פעולה</TH><TH>ישות</TH><TH>פרטים</TH></TR></THead>
          <TBody>{rows.map((r) => (
            <TR key={r.id}>
              <TD className="whitespace-nowrap text-xs tabular-nums">{r.createdAt.toLocaleString("he-IL", { timeZone: "Asia/Jerusalem" })}</TD>
              <TD className="text-sm">{r.actor ? `${r.actor.firstName} ${r.actor.lastName}` : "—"}<div><Badge variant="muted">{ACTOR_HE[r.actorType] ?? r.actorType}</Badge></div></TD>
              <TD className="font-mono text-xs" dir="ltr">{r.action}</TD>
              <TD className="text-xs">{r.entity}{r.entityId && <div className="font-mono text-[11px] text-muted-foreground" dir="ltr">{r.entityId}</div>}</TD>
              <TD className="max-w-md">{r.meta ? <details><summary className="cursor-pointer text-xs text-muted-foreground">הצגה</summary><pre className="mt-1 max-h-48 overflow-auto rounded bg-secondary p-2 text-[11px]" dir="ltr">{JSON.stringify(r.meta, null, 2)}</pre></details> : "—"}</TD>
            </TR>
          ))}</TBody></Table>
        {rows.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">אין רשומות.</p>}
        <div className="mt-4 flex items-center justify-between text-sm">
          <span className="text-muted-foreground">{total.toLocaleString("he-IL")} רשומות · עמוד {page} מתוך {pages}</span>
          <div className="flex gap-2">
            {page > 1 && <Button asChild size="sm" variant="outline"><Link href={qs(page - 1)}>הקודם</Link></Button>}
            {page < pages && <Button asChild size="sm" variant="outline"><Link href={qs(page + 1)}>הבא</Link></Button>}
          </div>
        </div>
      </CardContent></Card>
    </div>
  );
}
