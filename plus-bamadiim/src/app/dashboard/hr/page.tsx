import Link from "next/link";
import { Users, UserPlus, Plane, Wallet } from "lucide-react";
import { requirePage } from "@/lib/session";
import { can, ROLE_LABELS } from "@/lib/rbac";
import { db } from "@/lib/db";
import { israelParts, israelMidnight } from "@/lib/time";
import { formatILS } from "@/lib/money";
import { formatDate, formatDateTime, cn } from "@/lib/utils";
import { PageHeader } from "@/components/dash/page-header";
import { KpiCard } from "@/components/dash/kpi-card";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/misc";
import { ChartCard, BarsChart } from "@/components/dash/charts";
import { InviteDialog, EmployeeRowActions, LeaveDecision, ShiftForm, DeleteShift } from "@/components/hr/hr-widgets";
import { OrgChart } from "@/components/hr/org-chart";

export const dynamic = "force-dynamic";
export const metadata = { title: "משאבי אנוש" };
const TABS = [["team", "עובדים"], ["org", "מבנה ארגוני"], ["leave", "חופשות"], ["shifts", "משמרות"], ["costs", "עלויות"]] as const;
const ST: Record<string, "success" | "warning" | "danger" | "muted"> = { ACTIVE: "success", INVITED: "warning", ON_LEAVE: "muted", TERMINATED: "danger" };
const ST_HE: Record<string, string> = { ACTIVE: "פעיל", INVITED: "הוזמן", ON_LEAVE: "בחופשה", TERMINATED: "גישה חסומה" };

export default async function HrPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requirePage("hr.read");
  const manage = can(user, "hr.manage");
  const { tab: t } = await searchParams;
  const tab = TABS.some(([k]) => k === t) ? t! : "team";
  const [employees, departments, leaves] = await Promise.all([
    db.employee.findMany({ include: { user: { include: { role: true } }, department: true, manager: { include: { user: true } } }, orderBy: [{ department: { nameHe: "asc" } }, { createdAt: "asc" }] }),
    db.department.findMany({ orderBy: { nameHe: "asc" } }),
    db.leaveRequest.findMany({ include: { employee: { include: { user: true } } }, orderBy: { createdAt: "desc" }, take: 50 }),
  ]);
  const active = employees.filter((e) => e.status === "ACTIVE");
  const p = israelParts();
  const monthStart = israelMidnight(p.year, p.month, 1);
  const commissions = manage ? await db.salesCommission.groupBy({ by: ["repId"], where: { createdAt: { gte: monthStart }, status: { not: "CLAWED_BACK" } }, _sum: { amount: true } }) : [];
  const commMap = Object.fromEntries(commissions.map((c) => [c.repId, Number(c._sum.amount ?? 0)]));
  const salaryTotal = active.reduce((a, e) => a + Number(e.baseSalary), 0);
  const commTotal = commissions.reduce((a, c) => a + Number(c._sum.amount ?? 0), 0);
  const byDept = departments.map((d) => ({ dept: d.nameHe, salaries: active.filter((e) => e.departmentId === d.id).reduce((a, e) => a + Number(e.baseSalary), 0), commissions: active.filter((e) => e.departmentId === d.id).reduce((a, e) => a + (commMap[e.id] ?? 0), 0) })).filter((r) => r.salaries || r.commissions);
  const opts = { departments: departments.map((d) => ({ id: d.id, name: d.nameHe })), managers: active.map((e) => ({ id: e.id, name: `${e.user.firstName} ${e.user.lastName}` })) };
  return (
    <div className="space-y-6">
      <PageHeader title="משאבי אנוש" description="עובדים, מבנה ארגוני, חופשות, משמרות ועלויות. אין מעקב סמוי אחר עובדים." actions={manage ? <InviteDialog {...opts} /> : undefined} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="עובדים פעילים" value={String(active.length)} icon={Users} />
        <KpiCard label="הזמנות ממתינות" value={String(employees.filter((e) => e.status === "INVITED").length)} icon={UserPlus} />
        <KpiCard label="בקשות חופשה ממתינות" value={String(leaves.filter((l) => l.status === "PENDING").length)} icon={Plane} />
        {manage && <KpiCard label="עלות שכר חודשית" value={formatILS(salaryTotal + commTotal)} icon={Wallet} hint={`עמלות החודש ${formatILS(commTotal)}`} />}
      </div>
      <nav className="flex gap-1 overflow-x-auto rounded-xl bg-secondary p-1" aria-label="לשוניות">{TABS.filter(([k]) => manage || k !== "costs").map(([k, l]) => <Link key={k} href={`?tab=${k}`} aria-current={tab === k ? "page" : undefined} className={cn("whitespace-nowrap rounded-lg px-3 py-1.5 text-sm", tab === k ? "bg-card font-medium shadow-sm" : "text-muted-foreground")}>{l}</Link>)}</nav>

      {tab === "team" && (
        <Card><CardContent className="overflow-x-auto pt-5">
          <Table>
            <THead><TR><TH>עובד</TH><TH>תפקיד</TH><TH>מחלקה</TH><TH>מנהל ישיר</TH><TH>תחילת עבודה</TH>{manage && <TH>שכר בסיס</TH>}<TH>סטטוס</TH>{manage && <TH />}</TR></THead>
            <TBody>{employees.map((e) => (
              <TR key={e.id}>
                <TD><div className="flex items-center gap-2"><Avatar src={e.user.avatarUrl} first={e.user.firstName} last={e.user.lastName} className="size-8" /><div><div className="font-medium">{e.user.firstName} {e.user.lastName}</div><div className="text-xs text-muted-foreground" dir="ltr">{e.user.email}</div></div></div></TD>
                <TD className="text-sm">{e.title}<span className="block text-xs text-muted-foreground">{ROLE_LABELS[e.user.role.key]}</span></TD>
                <TD className="text-sm">{e.department.nameHe}</TD>
                <TD className="text-sm">{e.manager ? `${e.manager.user.firstName} ${e.manager.user.lastName}` : "—"}</TD>
                <TD className="text-xs">{formatDate(e.startDate)}</TD>
                {manage && <TD className="tabular-nums">{formatILS(e.baseSalary.toString())}</TD>}
                <TD><Badge variant={ST[e.status]}>{ST_HE[e.status]}</Badge></TD>
                {manage && <TD><EmployeeRowActions {...opts} emp={{ id: e.id, name: `${e.user.firstName} ${e.user.lastName}`, status: e.status, title: e.title, departmentId: e.departmentId, managerId: e.managerId, baseSalary: Number(e.baseSalary), commissionModel: e.commissionModel, commissionFixed: Number(e.commissionFixed), commissionPct: Number(e.commissionPct), maxClients: e.maxClients, roundRobinWeight: e.roundRobinWeight }} /></TD>}
              </TR>
            ))}</TBody>
          </Table>
        </CardContent></Card>
      )}
      {tab === "org" && <OrgChart nodes={employees.filter((e) => e.status !== "TERMINATED").map((e) => ({ id: e.id, managerId: e.managerId, name: `${e.user.firstName} ${e.user.lastName}`, title: e.title, dept: e.department.nameHe, avatar: e.user.avatarUrl, first: e.user.firstName, last: e.user.lastName }))} />}
      {tab === "leave" && (
        <Card><CardHeader><CardTitle>בקשות חופשה</CardTitle><CardDescription>עובדים מגישים בקשה מדף המשימות</CardDescription></CardHeader><CardContent className="overflow-x-auto">
          <Table><THead><TR><TH>עובד</TH><TH>מתאריך</TH><TH>עד</TH><TH>סיבה</TH><TH>סטטוס</TH><TH /></TR></THead>
            <TBody>{leaves.map((l) => <TR key={l.id}><TD>{l.employee.user.firstName} {l.employee.user.lastName}</TD><TD>{formatDate(l.startDate)}</TD><TD>{formatDate(l.endDate)}</TD><TD className="text-xs">{l.reason}</TD><TD><Badge variant={l.status === "APPROVED" ? "success" : l.status === "REJECTED" ? "danger" : "warning"}>{{ PENDING: "ממתין", APPROVED: "אושר", REJECTED: "נדחה" }[l.status]}</Badge></TD><TD>{manage && l.status === "PENDING" && <LeaveDecision id={l.id} />}</TD></TR>)}</TBody></Table>
          {!leaves.length && <p className="p-6 text-center text-sm text-muted-foreground">אין בקשות</p>}
        </CardContent></Card>
      )}
      {tab === "shifts" && <ShiftsTab manage={manage} employees={opts.managers} />}
      {tab === "costs" && manage && (
        <div className="grid gap-4 xl:grid-cols-2">
          <ChartCard title="עלות שכר לפי מחלקה" description="שכר בסיס + עמלות החודש" format="ils" rows={byDept} columns={[{ key: "dept", label: "מחלקה" }, { key: "salaries", label: "שכר בסיס", format: "ils" }, { key: "commissions", label: "עמלות", format: "ils" }]}>
            <BarsChart data={byDept} x="dept" series={[{ key: "salaries", label: "שכר בסיס" }, { key: "commissions", label: "עמלות" }]} format="ils" stacked horizontal />
          </ChartCard>
          <Card><CardHeader><CardTitle>סיכום עלויות</CardTitle></CardHeader><CardContent className="space-y-2 text-sm"><div className="flex justify-between"><span>שכר בסיס (פעילים)</span><b className="tabular-nums">{formatILS(salaryTotal)}</b></div><div className="flex justify-between"><span>עמלות החודש</span><b className="tabular-nums">{formatILS(commTotal)}</b></div><div className="flex justify-between border-t pt-2"><span>סה״כ</span><b className="tabular-nums">{formatILS(salaryTotal + commTotal)}</b></div><p className="pt-2 text-xs text-muted-foreground">ללא עלויות מעביד (ביטוח לאומי, פנסיה) — לחישוב מלא מול רו״ח.</p></CardContent></Card>
        </div>
      )}
    </div>
  );
}

async function ShiftsTab({ manage, employees }: { manage: boolean; employees: { id: string; name: string }[] }) {
  const from = new Date(Date.now() - 86400000);
  const shifts = await db.shift.findMany({ where: { startsAt: { gte: from } }, include: { employee: { include: { user: true } } }, orderBy: { startsAt: "asc" }, take: 100 });
  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
      <Card><CardHeader><CardTitle>משמרות קרובות</CardTitle><CardDescription>לצוות שירות ומכירות</CardDescription></CardHeader><CardContent>
        <ul className="divide-y text-sm">{shifts.map((s) => <li key={s.id} className="flex items-center gap-3 py-2"><span className="w-40 tabular-nums">{formatDateTime(s.startsAt)}</span><span className="flex-1">{s.employee.user.firstName} {s.employee.user.lastName}{s.note && <span className="text-xs text-muted-foreground"> · {s.note}</span>}</span>{manage && <DeleteShift id={s.id} />}</li>)}</ul>
        {!shifts.length && <p className="text-sm text-muted-foreground">אין משמרות מתוכננות</p>}
      </CardContent></Card>
      {manage && <ShiftForm employees={employees} />}
    </div>
  );
}
