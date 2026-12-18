import { Coins, Phone, PhoneCall, Percent, ShoppingBag, Sparkles, Target, Trophy, Wallet } from "lucide-react";
import { redirect } from "next/navigation";
import { requirePage } from "@/lib/session";
import { repDashboard } from "@/lib/sales-stats";
import { repPerformance } from "@/lib/finance";
import { resolveRange } from "@/lib/time";
import { db } from "@/lib/db";
import { formatILS, formatPct } from "@/lib/money";
import { formatDate } from "@/lib/utils";
import { PageHeader } from "@/components/dash/page-header";
import { KpiCard } from "@/components/dash/kpi-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress, Avatar } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";

export const dynamic = "force-dynamic";
export const metadata = { title: "הדשבורד שלי" };

export default async function SalesPage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const user = await requirePage("commissions.read.own");
  if (!user.employeeId) redirect("/dashboard");
  const sp = await searchParams;
  const range = resolveRange("month");
  const [s, board, commissions] = await Promise.all([
    repDashboard(user.employeeId, range.from, range.to),
    repPerformance(range.from, range.to),
    db.salesCommission.findMany({ where: { repId: user.employeeId }, include: { deal: { include: { lead: { select: { firstName: true, lastName: true } }, plan: true } } }, orderBy: { createdAt: "desc" }, take: 20 }),
  ]);
  const rank = board.findIndex((r) => r.id === user.employeeId) + 1;
  return (
    <div className="space-y-6">
      {sp.denied && <p role="alert" className="rounded-xl bg-warning/10 p-3 text-sm">אין לך הרשאה למסך שביקשת — הועברת לדשבורד שלך.</p>}
      <PageHeader title={`היי ${user.firstName}, הביצועים שלך החודש`} description="נתונים אישיים — עמלות מחושבות רק לאחר אימות תשלום אמיתי" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <KpiCard label="לידים שהתקבלו" value={String(s.leads)} icon={Sparkles} href="/dashboard/crm" />
        <KpiCard label="מספר שיחות" value={String(s.calls)} icon={Phone} />
        <KpiCard label="שיחות שהושלמו" value={String(s.callsDone)} icon={PhoneCall} />
        <KpiCard label="עסקאות שנסגרו" value={String(s.won)} icon={ShoppingBag} tone="success" />
        <KpiCard label="אחוז הצלחה" value={formatPct(s.conversion)} icon={Percent} />
        <KpiCard label="מחזור מכירות" value={formatILS(s.revenue)} icon={Wallet} />
        <KpiCard label="עמלות שנצברו" value={formatILS(s.accrued)} icon={Coins} tone="success" />
        <KpiCard label="עמלות ששולמו (סה״כ)" value={formatILS(s.paid)} icon={Coins} />
        <KpiCard label="בונוס צפוי החודש" value={formatILS(s.bonus)} icon={Target} hint="לפי מודל העמלות" />
        <KpiCard label="דירוג בצוות" value={rank ? `#${rank}` : "—"} icon={Trophy} />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle>יעד חודשי</CardTitle></CardHeader>
          <CardContent>
            <div className="mb-2 flex justify-between text-sm"><span>עסקאות</span><span className="tabular-nums">{s.won} / {s.target || "—"}</span></div>
            <Progress value={s.target ? (s.won / s.target) * 100 : 0} label="התקדמות ליעד עסקאות" />
            <p className="mt-3 text-xs text-muted-foreground">עמלות ממתינות לתשלום: {formatILS(s.unpaid)}</p>
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Leaderboard — החודש</CardTitle></CardHeader>
          <CardContent>
            <ol className="space-y-2">
              {board.map((r, i) => (
                <li key={r.id} className={`flex items-center gap-3 rounded-xl p-2 ${r.id === user.employeeId ? "bg-success/10" : ""}`}>
                  <span className="w-6 text-center font-display font-bold">{i < 3 ? ["🥇", "🥈", "🥉"][i] : i + 1}</span>
                  <Avatar src={r.avatarUrl} first={r.name.split(" ")[0]} last={r.name.split(" ")[1]} className="size-8" />
                  <span className="flex-1 font-medium">{r.name}</span>
                  <span className="text-sm tabular-nums text-muted-foreground">{r.won} עסקאות</span>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader><CardTitle>העמלות שלי</CardTitle></CardHeader>
        <CardContent>
          <Table>
            <THead><TR><TH>לקוח</TH><TH>מסלול</TH><TH>סכום</TH><TH>סטטוס</TH><TH>זכאות מ-</TH></TR></THead>
            <TBody>
              {commissions.map((c) => (
                <TR key={c.id}><TD>{c.deal.lead.firstName} {c.deal.lead.lastName}</TD><TD>{c.deal.plan.name}</TD><TD className="tabular-nums">{formatILS(c.amount, true)}</TD>
                  <TD><Badge variant={c.status === "PAID" ? "success" : c.status === "CLAWED_BACK" ? "danger" : c.status === "APPROVED" ? "default" : "warning"}>{{ PENDING: "בתקופת זכאות", APPROVED: "מאושרת", PAID: "שולמה", CLAWED_BACK: "בוטלה (החזר)" }[c.status]}</Badge></TD>
                  <TD>{formatDate(c.eligibleAt)}</TD></TR>
              ))}
            </TBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
