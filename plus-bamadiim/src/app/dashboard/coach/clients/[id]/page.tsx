import Link from "next/link";
import { notFound } from "next/navigation";
import { MessageCircle, Lock } from "lucide-react";
import { requirePage } from "@/lib/session";
import { can, customerScope } from "@/lib/rbac";
import { db } from "@/lib/db";
import { monthSummary } from "@/lib/customer-queries";
import { goalProgress } from "@/lib/savings";
import { CAT_LABEL } from "@/lib/personal";
import { churnLevel } from "@/lib/churn";
import { formatILS } from "@/lib/money";
import { formatDate, formatDateTime } from "@/lib/utils";
import { audit } from "@/lib/audit";
import { freeSlots } from "@/lib/meetings";
import { PageHeader } from "@/components/dash/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, Progress } from "@/components/ui/misc";
import { ChartCard, BarsChart } from "@/components/dash/charts";
import { PlanEditor, ClientTasks, CoachNotes, AiDraft, StaffBooking } from "@/components/coach/client-widgets";

export const dynamic = "force-dynamic";

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePage(["coaching.clients.read.own", "coaching.clients.read.all"]);
  const c = await db.customer.findFirst({
    where: { id, ...customerScope(user) },
    include: { user: true, savingGoals: true, financialPlans: { orderBy: { updatedAt: "desc" }, take: 1 }, coachAssignments: { where: { active: true }, include: { coach: { include: { user: true } } } }, subscriptions: { take: 1, orderBy: { createdAt: "desc" }, include: { plan: true } }, enrollments: { include: { course: true } }, meetings: { orderBy: { startsAt: "desc" }, take: 10 } },
  });
  if (!c) notFound();
  const finAllowed = can(user, "coaching.financial.read");
  await audit({ actorId: user.id, action: "coaching.client.viewed", entity: "Customer", entityId: c.id, meta: { financial: finAllowed } });
  const [m, tasks, conv, slots] = await Promise.all([
    finAllowed ? monthSummary(c.id, 0) : null,
    db.task.findMany({ where: { customerId: c.id }, orderBy: [{ status: "asc" }, { createdAt: "desc" }], take: 20 }),
    db.conversation.findFirst({ where: { members: { some: { userId: user.id } }, AND: { members: { some: { userId: c.userId } } } } }),
    c.coachAssignments[0] ? freeSlots(c.coachAssignments[0].coachId, 14) : [],
  ]);
  const profile = (c.profile ?? {}) as { goals?: string[]; weeklyHours?: number };
  const plan = c.financialPlans[0];
  const lvl = churnLevel(c.churnScore);
  const notes = c.coachAssignments.find((a) => a.coachId === user.employeeId)?.notes ?? c.coachAssignments[0]?.notes ?? "";
  return (
    <div className="space-y-6">
      <PageHeader
        title={`${c.user.firstName} ${c.user.lastName}`}
        description={`${c.subscriptions[0]?.plan.name ?? "ללא מנוי"} · הצטרף/ה ${formatDate(c.joinedAt)} · מלווה: ${c.coachAssignments.map((a) => a.coach.user.firstName).join(", ") || "—"}`}
        actions={<>{conv && <Link href={`/dashboard/chat?c=${conv.id}`} className="inline-flex h-10 items-center gap-2 rounded-xl border bg-card px-4 text-sm"><MessageCircle className="size-4" />צ׳אט</Link>}<Badge variant={lvl === "high" ? "danger" : lvl === "medium" ? "warning" : "success"}>סיכון נטישה: {c.churnScore}</Badge></>}
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader className="flex-row items-center gap-3"><Avatar src={c.user.avatarUrl} first={c.user.firstName} last={c.user.lastName} className="size-12" /><div><CardTitle>פרופיל</CardTitle><CardDescription>מתוך שאלון האפיון</CardDescription></div></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div><span className="text-muted-foreground">מטרות: </span>{profile.goals?.join(", ") || "—"}</div>
            <div><span className="text-muted-foreground">תחומי עניין: </span>{c.interests.join(", ") || "—"}</div>
            <div><span className="text-muted-foreground">מקצוע רצוי: </span>{c.desiredSkill ?? "—"}</div>
            <div><span className="text-muted-foreground">זמינות ללמידה: </span>{c.weeklyLearningHours ?? "—"} ש׳/שבוע</div>
            <div><span className="text-muted-foreground">פעילות אחרונה: </span>{c.lastActiveAt ? formatDateTime(c.lastActiveAt) : "—"}</div>
          </CardContent>
        </Card>
        {finAllowed && m ? (
          <ChartCard title="הוצאות החודש לפי קטגוריה" description={`הכנסות ${formatILS(m.income)} · הוצאות ${formatILS(m.expense)}`} format="ils" rows={Object.entries(m.byCategory).map(([k, v]) => ({ cat: CAT_LABEL[k as keyof typeof CAT_LABEL] ?? k, value: v }))} columns={[{ key: "cat", label: "קטגוריה" }, { key: "value", label: "סכום", format: "ils" }]}>
            <BarsChart data={Object.entries(m.byCategory).map(([k, v]) => ({ cat: CAT_LABEL[k as keyof typeof CAT_LABEL] ?? k, value: v }))} x="cat" series={[{ key: "value", label: "הוצאה" }]} format="ils" horizontal />
          </ChartCard>
        ) : (
          <Card><CardContent className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted-foreground"><Lock className="size-6" />אין לך הרשאה לצפייה במידע הכלכלי האישי של הלקוח.</CardContent></Card>
        )}
        <Card>
          <CardHeader><CardTitle>יעדי חיסכון</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {finAllowed ? c.savingGoals.map((g) => { const pct = goalProgress(Number(g.current), Number(g.target)); return <div key={g.id}><div className="flex justify-between text-sm"><span>{g.name}</span><span className="tabular-nums">{formatILS(g.current.toString())} / {formatILS(g.target.toString())}</span></div><Progress value={pct} className="mt-1" label={`התקדמות ביעד ${g.name}`} /></div>; }) : <p className="text-sm text-muted-foreground">מוסתר — דורש הרשאת מידע כלכלי.</p>}
            {finAllowed && !c.savingGoals.length && <p className="text-sm text-muted-foreground">לא הוגדרו יעדים.</p>}
          </CardContent>
        </Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <PlanEditor customerId={c.id} plan={plan ? { id: plan.id, status: plan.status, content: plan.content as { summary: string; steps: string[] } } : null} canWrite={can(user, "coaching.clients.write")} />
        <div className="space-y-4">
          <AiDraft customerId={c.id} enabled={finAllowed} />
          <CoachNotes customerId={c.id} notes={notes} />
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <ClientTasks customerId={c.id} tasks={tasks.map((t) => ({ id: t.id, title: t.title, status: t.status, dueAt: t.dueAt?.toISOString() ?? null }))} />
        <StaffBooking customerId={c.id} slots={slots} meetings={c.meetings.map((x) => ({ id: x.id, startsAt: x.startsAt.toISOString(), status: x.status, summary: x.summary }))} />
        <Card>
          <CardHeader><CardTitle>התקדמות בלימודים</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            {c.enrollments.slice(0, 8).map((e) => <div key={e.id} className="flex justify-between"><span>{e.course.title}</span>{e.completedAt ? <Badge variant="success">הושלם</Badge> : <Badge variant="muted">בתהליך</Badge>}</div>)}
            {!c.enrollments.length && <p className="text-muted-foreground">אין הרשמות.</p>}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
