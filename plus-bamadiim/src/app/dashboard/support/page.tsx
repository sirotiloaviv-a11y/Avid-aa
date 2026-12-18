import Link from "next/link";
import { Inbox, Timer, Smile, AlertTriangle, HeartHandshake } from "lucide-react";
import { requirePage } from "@/lib/session";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { churnLevel, retentionSuggestions } from "@/lib/churn";
import { TOPIC_HE, STATUS_HE } from "@/lib/support-labels";
import { relativeTime, cn } from "@/lib/utils";
import { PageHeader } from "@/components/dash/page-header";
import { KpiCard } from "@/components/dash/kpi-card";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { ChartCard, BarsChart } from "@/components/dash/charts";

export const dynamic = "force-dynamic";
export const metadata = { title: "שירות לקוחות" };

const STV: Record<string, "success" | "warning" | "danger" | "muted" | "default"> = { NEW: "warning", IN_PROGRESS: "default", WAITING_CUSTOMER: "muted", ESCALATED: "danger", RESOLVED: "success", CLOSED: "muted" };

export default async function SupportPage({ searchParams }: { searchParams: Promise<{ tab?: string; status?: string; topic?: string }> }) {
  const user = await requirePage("support.tickets");
  const sp = await searchParams;
  const tab = sp.tab === "retention" && can(user, "support.retention") ? "retention" : "tickets";
  const since = new Date(Date.now() - 30 * 86400000);
  const [open, all30, byTopic, tickets] = await Promise.all([
    db.supportTicket.count({ where: { status: { in: ["NEW", "IN_PROGRESS", "ESCALATED"] } } }),
    db.supportTicket.findMany({ where: { createdAt: { gte: since } }, select: { createdAt: true, firstResponseAt: true, resolvedAt: true, satisfaction: true } }),
    db.supportTicket.groupBy({ by: ["topic"], where: { createdAt: { gte: since } }, _count: true }),
    db.supportTicket.findMany({ where: { ...(sp.status ? { status: sp.status as never } : { status: { notIn: ["CLOSED"] } }), ...(sp.topic ? { topic: sp.topic as never } : {}) }, include: { customer: { include: { user: { select: { firstName: true, lastName: true } } } }, assignee: { include: { user: { select: { firstName: true } } } } }, orderBy: [{ urgent: "desc" }, { createdAt: "asc" }], take: 150 }),
  ]);
  const responded = all30.filter((t) => t.firstResponseAt);
  const avgFirst = responded.length ? responded.reduce((a, t) => a + (t.firstResponseAt!.getTime() - t.createdAt.getTime()), 0) / responded.length / 3600000 : 0;
  const resolved = all30.filter((t) => t.resolvedAt);
  const avgResolve = resolved.length ? resolved.reduce((a, t) => a + (t.resolvedAt!.getTime() - t.createdAt.getTime()), 0) / resolved.length / 3600000 : 0;
  const rated = all30.filter((t) => t.satisfaction);
  const csat = rated.length ? rated.reduce((a, t) => a + t.satisfaction!, 0) / rated.length : 0;
  const topics = byTopic.map((t) => ({ topic: TOPIC_HE[t.topic], count: t._count })).sort((a, b) => b.count - a.count);
  return (
    <div className="space-y-6">
      <PageHeader title="שירות לקוחות" description="פניות, זמני תגובה, שביעות רצון וסיכוני נטישה. ביטול מנוי תמיד זמין ללקוח בקלות." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="פניות פתוחות" value={String(open)} icon={Inbox} tone={open > 10 ? "warning" : "default"} />
        <KpiCard label="זמן תגובה ראשונה (ממוצע)" value={`${avgFirst.toFixed(1)} ש׳`} icon={Timer} hint="30 יום" />
        <KpiCard label="זמן פתרון (ממוצע)" value={`${avgResolve.toFixed(1)} ש׳`} icon={Timer} hint="30 יום" />
        <KpiCard label="שביעות רצון" value={csat ? `${csat.toFixed(1)} / 5` : "—"} icon={Smile} hint={`${rated.length} דירוגים`} />
      </div>
      <nav className="flex gap-1 rounded-xl bg-secondary p-1" aria-label="לשוניות">
        <Link href="?tab=tickets" className={cn("rounded-lg px-3 py-1.5 text-sm", tab === "tickets" ? "bg-card font-medium shadow-sm" : "text-muted-foreground")}>פניות</Link>
        {can(user, "support.retention") && <Link href="?tab=retention" className={cn("rounded-lg px-3 py-1.5 text-sm", tab === "retention" ? "bg-card font-medium shadow-sm" : "text-muted-foreground")}>שימור לקוחות</Link>}
      </nav>
      {tab === "tickets" ? (
        <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
          <Card>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-2"><CardTitle>פניות</CardTitle>
              <form className="flex gap-2"><select name="status" defaultValue={sp.status ?? ""} aria-label="סטטוס" className="h-9 rounded-xl border bg-background px-2 text-sm"><option value="">פתוחות</option>{Object.entries(STATUS_HE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><select name="topic" defaultValue={sp.topic ?? ""} aria-label="נושא" className="h-9 rounded-xl border bg-background px-2 text-sm"><option value="">כל הנושאים</option>{Object.entries(TOPIC_HE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><button className="h-9 rounded-xl border px-3 text-sm">סינון</button></form>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <THead><TR><TH>נושא</TH><TH>לקוח</TH><TH>כותרת</TH><TH>סטטוס</TH><TH>מטפל</TH><TH>נפתחה</TH></TR></THead>
                <TBody>{tickets.map((t) => (
                  <TR key={t.id}>
                    <TD><Badge variant="muted">{TOPIC_HE[t.topic]}</Badge>{t.urgent && <Badge variant="danger" className="mr-1">דחוף</Badge>}</TD>
                    <TD className="text-sm">{t.customer.user.firstName} {t.customer.user.lastName}</TD>
                    <TD><Link href={`/dashboard/support/${t.id}`} className="font-medium hover:underline">{t.subject}</Link></TD>
                    <TD><Badge variant={STV[t.status]}>{STATUS_HE[t.status]}</Badge></TD>
                    <TD className="text-xs">{t.assignee?.user.firstName ?? "—"}</TD>
                    <TD className="text-xs text-muted-foreground">{relativeTime(t.createdAt)}</TD>
                  </TR>
                ))}</TBody>
              </Table>
              {!tickets.length && <p className="p-6 text-center text-sm text-muted-foreground">אין פניות 🎉</p>}
            </CardContent>
          </Card>
          <ChartCard title="פניות לפי נושא" description="30 יום אחרונים" rows={topics} columns={[{ key: "topic", label: "נושא" }, { key: "count", label: "פניות" }]}><BarsChart data={topics} x="topic" series={[{ key: "count", label: "פניות" }]} horizontal /></ChartCard>
        </div>
      ) : <RetentionTab />}
    </div>
  );
}

async function RetentionTab() {
  const risky = await db.customer.findMany({ where: { churnScore: { gte: 35 }, subscriptions: { some: { status: { in: ["ACTIVE", "PAST_DUE", "PAUSED"] } } } }, include: { user: { select: { firstName: true, lastName: true } }, subscriptions: { take: 1, orderBy: { createdAt: "desc" }, include: { plan: true } }, tickets: { where: { status: { in: ["NEW", "IN_PROGRESS", "ESCALATED"] } } }, coachAssignments: { where: { active: true }, include: { coach: { include: { user: { select: { firstName: true } } } } } } }, orderBy: { churnScore: "desc" }, take: 60 });
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2"><HeartHandshake className="size-5" />לקוחות בסיכון נטישה</CardTitle><CardDescription>הצעות שימור הוגנות בלבד, לביצוע ע״י אדם. לעולם לא מקשים על ביטול.</CardDescription></CardHeader>
      <CardContent className="overflow-x-auto">
        <Table>
          <THead><TR><TH>לקוח</TH><TH>מסלול</TH><TH>ציון</TH><TH>פעילות אחרונה</TH><TH>מלווה</TH><TH>הצעות</TH></TR></THead>
          <TBody>{risky.map((c) => {
            const days = c.lastActiveAt ? Math.floor((Date.now() - c.lastActiveAt.getTime()) / 86400000) : 30;
            const sub = c.subscriptions[0];
            const tips = retentionSuggestions({ daysInactive: days, lessonsCompletedLast30: 0, savingsProgressDelta: 0, openComplaints: c.tickets.length, cancellationRequested: false, failedPayments: sub?.failedAttempts ?? 0 });
            const lvl = churnLevel(c.churnScore);
            return (
              <TR key={c.id}>
                <TD className="font-medium">{c.user.firstName} {c.user.lastName}</TD>
                <TD className="text-xs">{sub?.plan.name}</TD>
                <TD><Badge variant={lvl === "high" ? "danger" : "warning"}><AlertTriangle className="size-3" />{c.churnScore}</Badge></TD>
                <TD className="text-xs">{c.lastActiveAt ? relativeTime(c.lastActiveAt) : "—"}</TD>
                <TD className="text-xs">{c.coachAssignments[0]?.coach.user.firstName ?? "—"}</TD>
                <TD><ul className="list-disc space-y-0.5 pr-4 text-xs">{tips.slice(0, 3).map((t) => <li key={t}>{t}</li>)}</ul></TD>
              </TR>
            );
          })}</TBody>
        </Table>
      </CardContent>
    </Card>
  );
}
