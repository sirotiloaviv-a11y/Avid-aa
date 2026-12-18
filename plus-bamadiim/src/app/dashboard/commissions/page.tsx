import { requirePage } from "@/lib/session";
import { can, commissionScope } from "@/lib/rbac";
import { db } from "@/lib/db";
import { repPerformance } from "@/lib/finance";
import { resolveRange } from "@/lib/time";
import { formatILS } from "@/lib/money";
import { formatDate } from "@/lib/utils";
import { PageHeader } from "@/components/dash/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { RuleForm, CommissionBulk } from "@/components/dash/commission-forms";
import { ChartCard, BarsChart } from "@/components/dash/charts";

export const dynamic = "force-dynamic";
export const metadata = { title: "עמלות" };

export default async function CommissionsPage() {
  const user = await requirePage("commissions.read.all");
  const range = resolveRange("month");
  const [rule, commissions, board, totals] = await Promise.all([
    db.commissionRule.findFirst({ where: { isActive: true } }),
    db.salesCommission.findMany({ where: commissionScope(user), include: { rep: { include: { user: true } }, deal: { include: { lead: true, plan: true } } }, orderBy: { createdAt: "desc" }, take: 100 }),
    repPerformance(range.from, range.to),
    db.salesCommission.groupBy({ by: ["status"], _sum: { amount: true }, _count: true }),
  ]);
  const t = Object.fromEntries(totals.map((x) => [x.status, x]));
  const tiers = Array.isArray(rule?.tiers) ? (rule!.tiers as { fromDeals: number; percent: number }[]).map((x) => `${x.fromDeals}:${x.percent}`).join(", ") : "";
  return (
    <div className="space-y-6">
      <PageHeader title="עמלות אנשי מכירות" description="העמלות נרשמות אוטומטית רק לאחר אימות תשלום אמיתי מספק הסליקה, פעם אחת לכל תשלום" actions={can(user, "commissions.manage") ? <CommissionBulk approvedIds={commissions.filter((c) => c.status === "APPROVED").map((c) => c.id)} /> : undefined} />
      <div className="grid gap-3 sm:grid-cols-4">
        {(["PENDING", "APPROVED", "PAID", "CLAWED_BACK"] as const).map((s) => (
          <Card key={s}><CardContent className="pt-5"><div className="text-xs text-muted-foreground">{{ PENDING: "בתקופת זכאות", APPROVED: "מאושרות לתשלום", PAID: "שולמו", CLAWED_BACK: "בוטלו (החזרים)" }[s]}</div><div className="mt-1 font-display text-2xl font-bold">{formatILS(t[s]?._sum.amount ?? 0)}</div><div className="text-xs text-muted-foreground">{t[s]?._count ?? 0} עמלות</div></CardContent></Card>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>מודל העמלות</CardTitle><CardDescription>שכר בסיס ומודל אישי מוגדרים בכרטיס העובד (משאבי אנוש)</CardDescription></CardHeader>
          <CardContent>{rule && <RuleForm editable={can(user, "commissions.manage")} rule={{ name: rule.name, fixedPerDeal: rule.fixedPerDeal.toString(), percentOfFirstPayment: rule.percentOfFirstPayment.toString(), tiers, targetBonusAmount: rule.targetBonusAmount.toString(), monthlyDealTarget: rule.monthlyDealTarget, monthlySalesBonusThreshold: rule.monthlySalesBonusThreshold.toString(), monthlySalesBonusAmount: rule.monthlySalesBonusAmount.toString(), eligibilityDays: rule.eligibilityDays, clawbackOnRefund: rule.clawbackOnRefund }} />}</CardContent>
        </Card>
        <ChartCard title="Leaderboard — עמלות החודש" rows={board} columns={[{ key: "name", label: "שם" }, { key: "won", label: "עסקאות" }, { key: "commission", label: "עמלה", format: "ils" }]} format="ils">
          <BarsChart horizontal data={board} x="name" series={[{ key: "commission", label: "עמלה" }]} format="ils" />
        </ChartCard>
      </div>
      <Card>
        <CardHeader><CardTitle>עמלות אחרונות</CardTitle></CardHeader>
        <CardContent>
          <Table>
            <THead><TR><TH>איש מכירות</TH><TH>לקוח</TH><TH>מסלול</TH><TH>סכום</TH><TH>סטטוס</TH><TH>זכאות</TH><TH>שולם</TH></TR></THead>
            <TBody>
              {commissions.map((c) => (
                <TR key={c.id}><TD>{c.rep.user.firstName} {c.rep.user.lastName}</TD><TD>{c.deal.lead.firstName} {c.deal.lead.lastName}</TD><TD>{c.deal.plan.name}</TD><TD className="tabular-nums">{formatILS(c.amount, true)}</TD>
                  <TD><Badge variant={c.status === "PAID" ? "success" : c.status === "CLAWED_BACK" ? "danger" : c.status === "APPROVED" ? "default" : "warning"}>{{ PENDING: "בזכאות", APPROVED: "מאושרת", PAID: "שולמה", CLAWED_BACK: "בוטלה" }[c.status]}</Badge></TD>
                  <TD>{formatDate(c.eligibleAt)}</TD><TD>{c.paidAt ? formatDate(c.paidAt) : "—"}</TD></TR>
              ))}
            </TBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
