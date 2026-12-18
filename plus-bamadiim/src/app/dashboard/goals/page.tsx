import { requirePage } from "@/lib/session";
import { db } from "@/lib/db";
import { goalsWithProgress, METRIC_LABELS, PERIOD_LABELS } from "@/lib/goals";
import { repPerformance } from "@/lib/finance";
import { resolveRange } from "@/lib/time";
import { formatILS, formatPct } from "@/lib/money";
import { PageHeader } from "@/components/dash/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Progress } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { GoalForm, DeleteGoal } from "@/components/goals/goal-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "יעדים" };

const fmt = (metric: string, v: number) => metric === "REVENUE" || metric === "PROFIT" ? formatILS(v) : metric === "CONVERSION" ? formatPct(v) : Math.round(v).toLocaleString("he-IL");

export default async function GoalsPage() {
  await requirePage("company.goals.manage");
  const month = resolveRange("month");
  const [goals, reps, repGoals, employees] = await Promise.all([
    goalsWithProgress(),
    repPerformance(month.from, month.to),
    db.goal.findMany({ where: { employeeId: { not: null }, period: "MONTHLY" }, orderBy: { createdAt: "desc" }, include: { employee: { include: { user: true } } } }),
    db.employee.findMany({ where: { status: "ACTIVE", user: { role: { key: { in: ["SALES_REP", "SALES_MANAGER"] } } } }, include: { user: true } }),
  ]);
  const seen = new Set<string>();
  const latestRep = repGoals.filter((g) => { const k = `${g.employeeId}-${g.metric}`; if (seen.has(k)) return false; seen.add(k); return true; });
  return (
    <div className="space-y-6">
      <PageHeader title="יעדים" description="יעדים יומיים, חודשיים ושנתיים לחברה ולעובדים — מחושבים מנתוני אמת" />
      <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            {goals.map((g) => (
              <Card key={g.id}><CardContent className="space-y-2 pt-5">
                <div className="flex items-center justify-between"><span className="font-semibold">{g.label}</span><div className="flex items-center gap-1"><Badge variant={g.pct >= 100 ? "success" : g.pct >= 70 ? "warning" : "muted"}>{Math.round(g.pct)}%</Badge><DeleteGoal id={g.id} /></div></div>
                <Progress value={g.pct} label={g.label} />
                <div className="text-sm tabular-nums text-muted-foreground">{fmt(g.metric, g.actual)} מתוך {fmt(g.metric, g.target)}</div>
              </CardContent></Card>
            ))}
            {!goals.length && <p className="text-sm text-muted-foreground">לא הוגדרו יעדים.</p>}
          </div>
          <Card>
            <CardHeader><CardTitle>יעדי אנשי מכירות — החודש</CardTitle><CardDescription>עסקאות שנסגרו בתשלום מאומת</CardDescription></CardHeader>
            <CardContent className="space-y-3">
              {reps.map((r) => { const g = latestRep.find((x) => x.employeeId === r.id && x.metric === "DEALS"); const target = g ? Number(g.target) : null; return (
                <div key={r.id}><div className="flex justify-between text-sm"><span>{r.name}</span><span className="tabular-nums">{r.won}{target ? ` / ${target}` : ""} עסקאות · {formatILS(r.revenue)}</span></div>{target && <Progress value={(r.won / target) * 100} className="mt-1" label={`יעד ${r.name}`} />}</div>
              ); })}
            </CardContent>
          </Card>
        </div>
        <GoalForm employees={employees.map((e) => ({ id: e.id, name: `${e.user.firstName} ${e.user.lastName}` }))} metrics={Object.entries(METRIC_LABELS)} periods={Object.entries(PERIOD_LABELS)} />
      </div>
    </div>
  );
}
