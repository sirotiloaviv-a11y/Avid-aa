import { notFound } from "next/navigation";
import { requirePage } from "@/lib/session";
import { db } from "@/lib/db";
import { TOPIC_HE, STATUS_HE } from "@/lib/support-labels";
import { formatDateTime, cn } from "@/lib/utils";
import { formatILS } from "@/lib/money";
import { PageHeader } from "@/components/dash/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TicketReplyBox, TicketControls } from "@/components/support/ticket-widgets";

export const dynamic = "force-dynamic";

export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requirePage("support.tickets");
  const t = await db.supportTicket.findUnique({ where: { id }, include: { customer: { include: { user: { select: { id: true, firstName: true, lastName: true, email: true } }, subscriptions: { take: 1, orderBy: { createdAt: "desc" }, include: { plan: true } }, payments: { take: 3, orderBy: { createdAt: "desc" } } } }, replies: { orderBy: { createdAt: "asc" } } } });
  if (!t) notFound();
  const [authors, staff] = await Promise.all([
    db.user.findMany({ where: { id: { in: t.replies.map((r) => r.authorId) } }, select: { id: true, firstName: true } }),
    db.employee.findMany({ where: { status: "ACTIVE", user: { role: { key: { in: ["SUPPORT", "ADMIN", "FOUNDER"] } } } }, include: { user: true } }),
  ]);
  const name = (uid: string) => authors.find((a) => a.id === uid)?.firstName ?? "";
  const sub = t.customer.subscriptions[0];
  return (
    <div className="space-y-6">
      <PageHeader title={t.subject} description={`${TOPIC_HE[t.topic]} · נפתחה ${formatDateTime(t.createdAt)} · ${STATUS_HE[t.status]}`} />
      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <div className="space-y-3">
          <Card><CardContent className="pt-5"><div className="mb-1 text-xs text-muted-foreground">{t.customer.user.firstName} · {formatDateTime(t.createdAt)}</div><p className="whitespace-pre-wrap">{t.body}</p></CardContent></Card>
          {t.replies.map((r) => (
            <div key={r.id} className={cn("rounded-2xl border p-4", r.internal ? "border-dashed border-warning/50 bg-warning/5" : r.authorId === t.customer.user.id ? "bg-card" : "bg-olive-500/5")}>
              <div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">{name(r.authorId)} · {formatDateTime(r.createdAt)}{r.internal && <Badge variant="warning">הערה פנימית</Badge>}</div>
              <p className="whitespace-pre-wrap text-sm">{r.body}</p>
            </div>
          ))}
          <TicketReplyBox ticketId={t.id} topic={t.topic} />
        </div>
        <div className="space-y-4">
          <TicketControls ticketId={t.id} status={t.status} assigneeId={t.assigneeId} urgent={t.urgent} staff={staff.map((s) => ({ id: s.id, name: `${s.user.firstName} ${s.user.lastName}` }))} />
          <Card><CardHeader><CardTitle>הלקוח</CardTitle></CardHeader><CardContent className="space-y-1 text-sm">
            <div>{t.customer.user.firstName} {t.customer.user.lastName}</div><div className="text-xs text-muted-foreground" dir="ltr">{t.customer.user.email}</div>
            <div>מסלול: {sub ? `${sub.plan.name} (${sub.status})` : "—"}</div>
            <div className="pt-2 text-xs text-muted-foreground">תשלומים אחרונים:</div>
            {t.customer.payments.map((p) => <div key={p.id} className="flex justify-between text-xs"><span>{formatDateTime(p.createdAt)}</span><span>{formatILS(p.amount.toString())} · {p.status}</span></div>)}
            {t.topic === "CANCELLATION" && <p className="mt-2 rounded-lg bg-secondary p-2 text-xs">הלקוח יכול לבטל בעצמו מתוך האפליקציה בכל רגע. אם ביקש ביטול — יש לבצע או להפנות, בלי לעכב.</p>}
          </CardContent></Card>
        </div>
      </div>
    </div>
  );
}
