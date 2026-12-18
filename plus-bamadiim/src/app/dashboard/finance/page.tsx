import Link from "next/link";
import { Landmark, Receipt, Scale, Wallet, Hourglass, Target } from "lucide-react";
import { requirePage } from "@/lib/session";
import { db } from "@/lib/db";
import { profitAndLoss, monthlySeries, breakEven, cashBalance, expensesBetween } from "@/lib/finance";
import { resolveRange, type RangeKey } from "@/lib/time";
import { getSettings } from "@/lib/settings";
import { D, formatILS, formatPct } from "@/lib/money";
import { EXPENSE_CATEGORY_LABEL } from "@/lib/finance-labels";
import { PageHeader } from "@/components/dash/page-header";
import { RangeFilter } from "@/components/dash/range-filter";
import { KpiCard } from "@/components/dash/kpi-card";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TBody, TR, TD, THead, TH } from "@/components/ui/table";
import { ChartCard, TrendChart, BarsChart, DonutChart } from "@/components/dash/charts";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";
export const metadata = { title: "דוחות כספיים" };

export default async function FinancePage({ searchParams }: { searchParams: Promise<{ range?: string; from?: string; to?: string }> }) {
  await requirePage("finance.reports");
  const sp = await searchParams;
  const range = resolveRange((sp.range as RangeKey) ?? "month", sp.from, sp.to);
  const [pnl, series, be, cash, settings, budgets] = await Promise.all([profitAndLoss(range.from, range.to), monthlySeries(6), breakEven(), cashBalance(), getSettings(), db.businessBudget.findMany({ orderBy: { amount: "desc" } })]);
  const exp = await expensesBetween(range.from, range.to);
  const vatPayable = pnl.vatCollected.minus(exp.vat);
  // Budget vs actual for the planned (initial 3-month) budget period
  const period = budgets[0] ? { from: budgets[0].periodStart, to: budgets[0].periodEnd } : null;
  const actualInPeriod = period ? await expensesBetween(period.from, period.to) : null;
  const budgetByCat = new Map<string, { name: string; planned: number }>();
  for (const b of budgets) { const cur = budgetByCat.get(b.category); budgetByCat.set(b.category, { name: cur ? `${cur.name} + ${b.name}` : b.name, planned: (cur?.planned ?? 0) + Number(b.amount) }); }
  const bva = [...budgetByCat.entries()].map(([cat, v]) => ({ line: v.name, planned: v.planned, actual: cat === "RESERVE" ? 0 : Math.round(actualInPeriod?.byCategory[cat] ?? 0) }));
  const pnlRows: [string, ReturnType<typeof D>, boolean?][] = [
    ["הכנסות ברוטו (כולל מע״מ, אחרי החזרים)", pnl.revenueGross], ["מע״מ עסקאות", pnl.vatCollected.neg()], ["הכנסות נטו", pnl.revenueNet, true],
    ["עלויות ישירות (כולל עמלות)", pnl.directCosts.neg()], ["רווח גולמי", pnl.grossProfit, true], ["הוצאות תפעול", pnl.opex.neg()],
    ["רווח תפעולי", pnl.operatingProfit, true], [`הערכת מס חברות (${formatPct(settings.corporateTaxRate * 100)})`, pnl.taxEstimate.neg()], ["רווח נקי משוער", pnl.netAfterTax, true],
  ];
  const cats = Object.entries(pnl.expensesByCategory).map(([k, v]) => ({ name: EXPENSE_CATEGORY_LABEL[k] ?? k, value: Math.round(v) })).sort((a, b) => b.value - a.value);
  return (
    <div className="space-y-6">
      <PageHeader title="דוחות כספיים" description={`${range.label} · נתוני אמת בלבד. תקציב ותחזית מוצגים בנפרד.`} actions={<RangeFilter />} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <KpiCard label="הכנסות נטו" value={formatILS(pnl.revenueNet)} icon={Landmark} />
        <KpiCard label="סך הוצאות" value={formatILS(pnl.totalExpenses)} icon={Receipt} />
        <KpiCard label="רווח תפעולי" value={formatILS(pnl.operatingProfit)} icon={Scale} tone={pnl.operatingProfit.lt(0) ? "danger" : "success"} />
        <KpiCard label="יתרת מזומן" value={formatILS(cash)} icon={Wallet} hint={`הון התחלתי ${formatILS(settings.initialCapital)}`} />
        <KpiCard label="Runway" value={be.runwayMonths == null ? "ללא שריפה" : `${be.runwayMonths} חודשים`} hint="לפי החודש הקודם" icon={Hourglass} tone={be.runwayMonths != null && be.runwayMonths < 6 ? "warning" : "default"} />
        <KpiCard label="מנויים לאיזון" value={be.subscribersNeeded == null ? "—" : String(be.subscribersNeeded)} icon={Target} hint={`כיום ${be.currentSubscribers}`} />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>דוח רווח והפסד</CardTitle><CardDescription>מס הוא הערכה לפי שיעורים הניתנים להגדרה — לאימות מול רו״ח</CardDescription></CardHeader>
          <CardContent><Table><TBody>{pnlRows.map(([label, v, bold]) => <TR key={label} className={bold ? "bg-secondary/50 font-semibold" : ""}><TD>{label}</TD><TD className={`text-left tabular-nums ${v.lt(0) ? "text-danger" : ""}`} dir="ltr">{formatILS(v)}</TD></TR>)}</TBody></Table></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>דוח מע״מ (הערכה)</CardTitle><CardDescription>שיעור מע״מ: {formatPct(settings.vatRate * 100)}</CardDescription></CardHeader>
          <CardContent className="space-y-4">
            <Table><TBody>
              <TR><TD>מע״מ עסקאות (על הכנסות)</TD><TD className="text-left tabular-nums" dir="ltr">{formatILS(pnl.vatCollected)}</TD></TR>
              <TR><TD>מע״מ תשומות (על הוצאות)</TD><TD className="text-left tabular-nums" dir="ltr">{formatILS(exp.vat)}</TD></TR>
              <TR className="font-semibold"><TD>{vatPayable.gte(0) ? "מע״מ לתשלום" : "מע״מ להחזר"}</TD><TD className="text-left tabular-nums" dir="ltr">{formatILS(vatPayable.abs())}</TD></TR>
            </TBody></Table>
            <div className="rounded-xl bg-secondary p-3 text-sm"><div className="font-medium">נקודת איזון</div><p className="text-muted-foreground">תרומה חודשית למנוי (נטו): {formatILS(be.contributionPerSub)} · נדרשים {be.subscribersNeeded ?? "—"} מנויים לכיסוי הוצאות התפעול (לפי החודש הקודם).</p></div>
          </CardContent>
        </Card>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard title="תזרים חודשי" description="הכנסות מול הוצאות (6 חודשים)" format="ils" rows={series} columns={[{ key: "label", label: "חודש" }, { key: "revenue", label: "הכנסות", format: "ils" }, { key: "expenses", label: "הוצאות", format: "ils" }]}>
          <BarsChart data={series} x="label" series={[{ key: "revenue", label: "הכנסות" }, { key: "expenses", label: "הוצאות" }]} format="ils" />
        </ChartCard>
        <ChartCard title="רווח מצטבר" description="רווח תפעולי מצטבר (נטו ממע״מ)" format="ils" rows={series} columns={[{ key: "label", label: "חודש" }, { key: "cumulative", label: "מצטבר", format: "ils" }]}>
          <TrendChart data={series} x="label" series={[{ key: "cumulative", label: "רווח מצטבר" }]} format="ils" area />
        </ChartCard>
        <ChartCard title="הוצאות לפי קטגוריה" description={range.label} format="ils" rows={cats} columns={[{ key: "name", label: "קטגוריה" }, { key: "value", label: "סכום", format: "ils" }]}>
          <DonutChart data={cats.slice(0, 5).concat(cats.length > 5 ? [{ name: "אחר", value: cats.slice(5).reduce((a, b) => a + b.value, 0) }] : [])} format="ils" />
        </ChartCard>
        <ChartCard title="תקציב מתוכנן מול ביצוע" description={period ? "תקציב 3 החודשים הראשונים (מתוכנן — אינו הוצאה בפועל)" : "לא הוגדר תקציב"} format="ils" rows={bva} columns={[{ key: "line", label: "סעיף" }, { key: "planned", label: "מתוכנן", format: "ils" }, { key: "actual", label: "בפועל", format: "ils" }]} action={<Link href="/dashboard/finance/expenses" className="text-xs underline">ניהול</Link>}>
          <BarsChart data={bva} x="line" series={[{ key: "planned", label: "מתוכנן" }, { key: "actual", label: "בפועל" }]} format="ils" horizontal />
        </ChartCard>
      </div>
      <p className="text-xs text-muted-foreground"><Badge variant="muted">שימו לב</Badge> הדוחות הם כלי ניהולי ואינם מחליפים דוחות רשמיים של רואה חשבון. לתחזיות ראו את <Link href="/dashboard/simulator" className="underline">הסימולטור העסקי</Link>.</p>
    </div>
  );
}
