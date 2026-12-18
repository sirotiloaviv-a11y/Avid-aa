import Link from "next/link";
import { AlertOctagon, AlertTriangle, Banknote, BarChart3, Briefcase, CalendarCheck, CircleDollarSign, Clock, Coins, Info, LineChart, PiggyBank, Repeat, ShoppingBag, Target, TrendingDown, TrendingUp, UserMinus, UserPlus, Users, Wallet, Percent, Receipt, Sparkles, HandCoins } from "lucide-react";
import { requirePage } from "@/lib/session";
import { resolveRange, greetingFor, type RangeKey } from "@/lib/time";
import { ceoKpis, monthlySeries, planDistribution, repPerformance, leadSources, campaignPerformance } from "@/lib/finance";
import { runForecast, DEFAULT_FORECAST } from "@/lib/forecast";
import { goalsWithProgress } from "@/lib/goals";
import { smartAlerts } from "@/lib/alerts";
import { db } from "@/lib/db";
import { formatILS, formatPct, toNum } from "@/lib/money";
import { PageHeader } from "@/components/dash/page-header";
import { KpiCard } from "@/components/dash/kpi-card";
import { RangeFilter } from "@/components/dash/range-filter";
import { LiveClock } from "@/components/dash/live-clock";
import { LiveFeed } from "@/components/dash/live-feed";
import { ChartCard, TrendChart, BarsChart, DonutChart } from "@/components/dash/charts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

const SOURCE_HE: Record<string, string> = { LANDING_PAGE: "דף נחיתה", QUIZ: "שאלון", INSTAGRAM: "אינסטגרם", TIKTOK: "טיקטוק", FACEBOOK: "פייסבוק", GOOGLE_ADS: "גוגל", YOUTUBE: "יוטיוב", ORGANIC: "אורגני", REFERRAL: "הפניות", WHATSAPP: "וואטסאפ", PHONE: "טלפון", IMPORT: "ייבוא", OTHER: "אחר" };

export default async function CeoDashboard({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requirePage("company.dashboard");
  const sp = await searchParams;
  const range = resolveRange((sp.range as RangeKey) ?? "month", sp.from, sp.to);
  const [k, series, plans, reps, sources, campaigns, goals, alerts, activity] = await Promise.all([
    ceoKpis(range.from, range.to), monthlySeries(6), planDistribution(), repPerformance(range.from, range.to), leadSources(range.from, range.to), campaignPerformance(), goalsWithProgress(), smartAlerts(),
    db.activityEvent.findMany({ orderBy: { createdAt: "desc" }, take: 25 }),
  ]);
  const cashForecast = runForecast({ ...DEFAULT_FORECAST, currentSubscribers: k.activeSubs, avgPrice: toNum(k.arpu) || 199, initialCapital: toNum(k.cash), setupCosts: 0, fixedCosts: Math.max(1500, toNum(k.monthlyExpenses) - k.activeSubs * 60 - 5000) }, 6).map((r) => ({ label: `חודש ${r.month}`, cash: r.cash }));

  const kpis = [
    { label: "הכנסות היום", value: formatILS(k.revenueToday), icon: CircleDollarSign, href: "/dashboard/finance?range=today", tone: "success" as const },
    { label: "הכנסות השבוע", value: formatILS(k.revenueWeek), icon: Banknote, href: "/dashboard/finance?range=7d" },
    { label: "הכנסות החודש", value: formatILS(k.revenueMonth), icon: Wallet, href: "/dashboard/finance?range=month" },
    { label: "הכנסות השנה", value: formatILS(k.revenueYear), icon: BarChart3, href: "/dashboard/finance?range=year" },
    { label: "MRR", value: formatILS(k.mrr), icon: Repeat, href: "/dashboard/billing", hint: "הכנסה חודשית חוזרת" },
    { label: "ARR", value: formatILS(k.arr), icon: TrendingUp, href: "/dashboard/billing" },
    { label: "הוצאות החודש", value: formatILS(k.monthlyExpenses), icon: Receipt, href: "/dashboard/finance/expenses", tone: "warning" as const },
    { label: "רווח גולמי", value: formatILS(k.grossProfit), icon: Coins, href: "/dashboard/finance" },
    { label: "רווח תפעולי", value: formatILS(k.operatingProfit), icon: LineChart, href: "/dashboard/finance", tone: toNum(k.operatingProfit) >= 0 ? ("success" as const) : ("danger" as const) },
    { label: "רווח משוער לאחר מס", value: formatILS(k.netAfterTax), icon: HandCoins, href: "/dashboard/finance", hint: "הערכה" },
    { label: "יתרת מזומנים", value: formatILS(k.cash), icon: PiggyBank, href: "/dashboard/finance" },
    { label: "מנויים פעילים", value: k.activeSubs.toLocaleString("he-IL"), icon: Users, href: "/dashboard/billing" },
    { label: "מנויים חדשים", value: k.newSubs.toLocaleString("he-IL"), icon: UserPlus, href: "/dashboard/billing", tone: "success" as const },
    { label: "מנויים שביטלו", value: k.canceledSubs.toLocaleString("he-IL"), icon: UserMinus, href: "/dashboard/support?tab=retention", tone: "danger" as const },
    { label: "אחוז נטישה", value: formatPct(k.churnRate), icon: TrendingDown, href: "/dashboard/support?tab=retention" },
    { label: "לידים חדשים", value: k.newLeads.toLocaleString("he-IL"), icon: Sparkles, href: "/dashboard/crm" },
    { label: "עסקאות", value: k.deals.toLocaleString("he-IL"), icon: ShoppingBag, href: "/dashboard/crm?view=table&stage=WON" },
    { label: "אחוז המרה", value: formatPct(k.conversion), icon: Percent, href: "/dashboard/crm" },
    { label: "CAC", value: formatILS(k.cac), icon: Target, href: "/dashboard/marketing", hint: "עלות גיוס לקוח" },
    { label: "LTV", value: formatILS(k.ltv), icon: TrendingUp, href: "/dashboard/finance", hint: "שווי לקוח" },
    { label: "ARPU", value: formatILS(k.arpu), icon: CircleDollarSign, href: "/dashboard/billing", hint: "הכנסה ממוצעת ללקוח" },
    { label: "עובדים פעילים", value: String(k.employees), icon: Briefcase, href: "/dashboard/hr" },
    { label: "פגישות היום", value: String(k.meetingsToday), icon: CalendarCheck, href: "/dashboard/meetings" },
    { label: "ממתינים לשירות", value: String(k.waitingCustomers), icon: Clock, href: "/dashboard/support", tone: k.waitingCustomers > 5 ? ("warning" as const) : ("default" as const) },
  ];
  const sevIcon = { CRITICAL: AlertOctagon, WARNING: AlertTriangle, INFO: Info, SUCCESS: Info };
  const sevCls = { CRITICAL: "border-danger/40 bg-danger/5", WARNING: "border-warning/40 bg-warning/5", INFO: "border-olive-400/30 bg-olive-500/5", SUCCESS: "" };

  return (
    <div className="space-y-6">
      <PageHeader title={`${greetingFor()} ${user.firstName}, הנה מה שקורה בחברה שלך היום`} description={undefined} actions={<RangeFilter />} />
      <div className="-mt-4"><LiveClock /> <Badge variant="muted" className="mr-2">טווח: {range.label}</Badge></div>

      {alerts.length > 0 && (
        <section aria-label="התראות חכמות" className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
          {alerts.slice(0, 6).map((a) => {
            const Icon = sevIcon[a.severity];
            return (
              <Link key={a.id} href={a.href} className={cn("flex items-start gap-3 rounded-xl border p-3 transition-colors hover:bg-accent", sevCls[a.severity])}>
                <Icon className={cn("mt-0.5 size-4 shrink-0", a.severity === "CRITICAL" ? "text-danger" : a.severity === "WARNING" ? "text-warning" : "text-olive-500")} aria-hidden />
                <span><span className="block text-sm font-semibold">{a.title}</span><span className="text-xs text-muted-foreground">{a.detail}</span></span>
                <Badge variant={a.severity === "CRITICAL" ? "danger" : a.severity === "WARNING" ? "warning" : "muted"} className="mr-auto">{a.severity === "CRITICAL" ? "קריטי" : a.severity === "WARNING" ? "אזהרה" : "מידע"}</Badge>
              </Link>
            );
          })}
        </section>
      )}

      <section aria-label="מדדי מפתח" className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
        {kpis.map((x) => <KpiCard key={x.label} {...x} />)}
      </section>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2 grid gap-4 md:grid-cols-2">
          <ChartCard title="הכנסות מול הוצאות" description="6 חודשים אחרונים · נתוני אמת" rows={series} columns={[{ key: "label", label: "חודש" }, { key: "revenue", label: "הכנסות", format: "ils" }, { key: "expenses", label: "הוצאות", format: "ils" }]} format="ils">
            <BarsChart data={series} x="label" series={[{ key: "revenue", label: "הכנסות" }, { key: "expenses", label: "הוצאות" }]} format="ils" />
          </ChartCard>
          <ChartCard title="רווחיות לאורך זמן" description="רווח תפעולי חודשי (לפני מס)" rows={series} columns={[{ key: "label", label: "חודש" }, { key: "profit", label: "רווח", format: "ils" }, { key: "cumulative", label: "מצטבר", format: "ils" }]} format="ils">
            <TrendChart data={series} x="label" series={[{ key: "profit", label: "רווח חודשי" }, { key: "cumulative", label: "רווח מצטבר" }]} format="ils" />
          </ChartCard>
          <ChartCard title="גידול במנויים" rows={series} columns={[{ key: "label", label: "חודש" }, { key: "subscribers", label: "מנויים" }, { key: "newSubs", label: "חדשים" }]}>
            <TrendChart area data={series} x="label" series={[{ key: "subscribers", label: "מנויים פעילים" }]} />
          </ChartCard>
          <ChartCard title="התפלגות מסלולי מנוי" rows={plans} columns={[{ key: "name", label: "מסלול" }, { key: "value", label: "מנויים" }]}>
            <DonutChart data={plans} />
          </ChartCard>
          <ChartCard title="ביצועי אנשי מכירות" description={range.label} rows={reps} columns={[{ key: "name", label: "שם" }, { key: "won", label: "עסקאות" }, { key: "revenue", label: "הכנסות", format: "ils" }]} format="ils">
            <BarsChart horizontal data={reps} x="name" series={[{ key: "revenue", label: "הכנסות" }]} format="ils" />
          </ChartCard>
          <ChartCard title="מקורות הגעה" description={range.label} rows={sources.map((s) => ({ ...s, name: SOURCE_HE[s.source] }))} columns={[{ key: "name", label: "מקור" }, { key: "leads", label: "לידים" }, { key: "won", label: "נסגרו" }]}>
            <BarsChart horizontal stacked data={sources.map((s) => ({ name: SOURCE_HE[s.source], won: s.won, open: s.leads - s.won }))} x="name" series={[{ key: "won", label: "נסגרו" }, { key: "open", label: "פתוחים/אבודים" }]} />
          </ChartCard>
          <ChartCard title="ביצועי קמפיינים" description="ROAS = הכנסות / הוצאה" rows={campaigns} columns={[{ key: "name", label: "קמפיין" }, { key: "spend", label: "הוצאה", format: "ils" }, { key: "revenue", label: "הכנסות", format: "ils" }, { key: "leads", label: "לידים" }]} format="ils">
            <BarsChart data={campaigns.map((c) => ({ name: c.name.split(" — ")[0], spend: Math.round(c.spend), revenue: Math.round(c.revenue) }))} x="name" series={[{ key: "spend", label: "הוצאה" }, { key: "revenue", label: "הכנסות" }]} format="ils" />
          </ChartCard>
          <ChartCard title="נטישת לקוחות" description="% ביטולים חודשי" rows={series} columns={[{ key: "label", label: "חודש" }, { key: "churn", label: "נטישה", format: "pct" }, { key: "canceled", label: "ביטולים" }]} format="pct">
            <TrendChart data={series} x="label" series={[{ key: "churn", label: "נטישה" }]} format="pct" />
          </ChartCard>
          <ChartCard title="תחזית תזרים מזומנים" description="תחזית בלבד — לא תוצאה מובטחת" rows={cashForecast} columns={[{ key: "label", label: "חודש" }, { key: "cash", label: "יתרה צפויה", format: "ils" }]} format="ils">
            <TrendChart area data={cashForecast} x="label" series={[{ key: "cash", label: "יתרת מזומנים צפויה" }]} format="ils" />
          </ChartCard>
          <Card>
            <CardHeader><CardTitle>עמידה ביעדים</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {goals.length === 0 && <p className="text-sm text-muted-foreground">לא הוגדרו יעדים. <Link className="underline" href="/dashboard/goals">הגדרת יעדים</Link></p>}
              {goals.map((g) => (
                <div key={g.id}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span>{g.label}</span>
                    <span className="tabular-nums text-muted-foreground">{g.metric === "CONVERSION" ? formatPct(g.actual) : g.metric === "REVENUE" || g.metric === "PROFIT" ? formatILS(g.actual) : g.actual} / {g.metric === "CONVERSION" ? formatPct(g.target) : g.metric === "REVENUE" || g.metric === "PROFIT" ? formatILS(g.target) : g.target}</span>
                  </div>
                  <Progress value={g.pct} label={g.label} indicatorClassName={g.pct >= 100 ? "bg-success" : undefined} />
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
        <Card className="h-fit xl:sticky xl:top-20">
          <CardHeader><CardTitle>פעילות אחרונה בזמן אמת</CardTitle></CardHeader>
          <CardContent><LiveFeed initial={activity.map((a) => ({ id: a.id, message: a.message, severity: a.severity, at: a.createdAt.toISOString() }))} /></CardContent>
        </Card>
      </div>
    </div>
  );
}
