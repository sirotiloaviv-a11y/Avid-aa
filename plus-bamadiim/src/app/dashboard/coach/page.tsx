import Link from "next/link";
import { Users, CalendarClock, MessageCircle, FileClock, AlertTriangle } from "lucide-react";
import { requirePage } from "@/lib/session";
import { customerScope } from "@/lib/rbac";
import { db } from "@/lib/db";
import { totalUnread } from "@/lib/chat";
import { churnLevel } from "@/lib/churn";
import { goalProgress } from "@/lib/savings";
import { startOfIsraelDay } from "@/lib/time";
import { formatDate, formatTime, relativeTime } from "@/lib/utils";
import { PageHeader } from "@/components/dash/page-header";
import { KpiCard } from "@/components/dash/kpi-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Avatar, Progress } from "@/components/ui/misc";

export const dynamic = "force-dynamic";
export const metadata = { title: "פורטל מלווים" };

export default async function CoachPortal({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await requirePage(["coaching.clients.read.own", "coaching.clients.read.all"]);
  const { q } = await searchParams;
  const scope = customerScope(user);
  const dayStart = startOfIsraelDay();
  const meetingScope = user.employeeId && !user.permissions.has("coaching.clients.read.all") ? { coachId: user.employeeId } : {};
  const [clients, today, drafts, unread] = await Promise.all([
    db.customer.findMany({
      where: { ...scope, ...(q ? { user: { OR: [{ firstName: { contains: q, mode: "insensitive" } }, { lastName: { contains: q, mode: "insensitive" } }] } } : {}) },
      include: { user: true, savingGoals: { take: 1, orderBy: { createdAt: "asc" } }, subscriptions: { take: 1, orderBy: { createdAt: "desc" }, include: { plan: true } }, meetings: { where: { startsAt: { gte: new Date() }, status: { in: ["SCHEDULED", "RESCHEDULED"] } }, orderBy: { startsAt: "asc" }, take: 1 } },
      orderBy: { churnScore: "desc" }, take: 200,
    }),
    db.meeting.findMany({ where: { ...meetingScope, startsAt: { gte: dayStart, lt: new Date(dayStart.getTime() + 86400000) }, status: { in: ["SCHEDULED", "RESCHEDULED"] } }, include: { customer: { include: { user: true } } }, orderBy: { startsAt: "asc" } }),
    db.financialPlan.count({ where: { status: "DRAFT", customer: scope } }),
    totalUnread(user.id),
  ]);
  const atRisk = clients.filter((c) => churnLevel(c.churnScore) === "high").length;
  return (
    <div className="space-y-6">
      <PageHeader title="פורטל מלווים" description="הלקוחות שלך, פגישות היום ותוכניות שממתינות לאישורך" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <KpiCard label="לקוחות פעילים" value={String(clients.length)} icon={Users} />
        <KpiCard label="פגישות היום" value={String(today.length)} icon={CalendarClock} href="/dashboard/meetings" />
        <KpiCard label="הודעות שלא נקראו" value={String(unread)} icon={MessageCircle} href="/dashboard/chat" tone={unread ? "warning" : "default"} />
        <KpiCard label="תוכניות לאישור" value={String(drafts)} icon={FileClock} tone={drafts ? "warning" : "default"} />
        <KpiCard label="בסיכון נטישה" value={String(atRisk)} icon={AlertTriangle} tone={atRisk ? "danger" : "default"} />
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="flex-row items-center justify-between gap-2"><CardTitle>הלקוחות שלי</CardTitle>
            <form><input name="q" defaultValue={q} placeholder="חיפוש לקוח..." aria-label="חיפוש לקוח" className="h-9 w-48 rounded-xl border bg-background px-3 text-sm" /></form>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <THead><TR><TH>לקוח</TH><TH>מסלול</TH><TH>יעד חיסכון</TH><TH>פעילות אחרונה</TH><TH>פגישה הבאה</TH><TH>סיכון</TH></TR></THead>
              <TBody>
                {clients.map((c) => {
                  const g = c.savingGoals[0];
                  const lvl = churnLevel(c.churnScore);
                  return (
                    <TR key={c.id}>
                      <TD><Link href={`/dashboard/coach/clients/${c.id}`} className="flex items-center gap-2 font-medium hover:underline"><Avatar src={c.user.avatarUrl} first={c.user.firstName} last={c.user.lastName} className="size-7" />{c.user.firstName} {c.user.lastName}</Link></TD>
                      <TD className="text-xs">{c.subscriptions[0]?.plan.name ?? "—"}</TD>
                      <TD className="w-36">{g ? <Progress value={goalProgress(Number(g.current), Number(g.target))} label={`התקדמות ביעד של ${c.user.firstName}`} /> : <span className="text-xs text-muted-foreground">אין</span>}</TD>
                      <TD className="text-xs text-muted-foreground">{c.lastActiveAt ? relativeTime(c.lastActiveAt) : "—"}</TD>
                      <TD className="text-xs">{c.meetings[0] ? formatDate(c.meetings[0].startsAt) : "—"}</TD>
                      <TD><Badge variant={lvl === "high" ? "danger" : lvl === "medium" ? "warning" : "success"}>{lvl === "high" ? "גבוה" : lvl === "medium" ? "בינוני" : "נמוך"}</Badge></TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
            {!clients.length && <p className="p-6 text-center text-sm text-muted-foreground">אין לקוחות משויכים.</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>פגישות היום</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {today.map((m) => (
              <Link key={m.id} href={`/dashboard/coach/clients/${m.customerId}`} className="flex items-center gap-3 rounded-xl border p-3 hover:bg-accent">
                <div className="text-center"><div className="font-bold tabular-nums">{formatTime(m.startsAt)}</div></div>
                <div className="text-sm">{m.customer.user.firstName} {m.customer.user.lastName}<div className="text-xs text-muted-foreground">{m.title}</div></div>
              </Link>
            ))}
            {!today.length && <p className="text-sm text-muted-foreground">אין פגישות היום.</p>}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
