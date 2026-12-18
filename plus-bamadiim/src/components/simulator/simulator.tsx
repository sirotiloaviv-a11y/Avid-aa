"use client";
import { useMemo, useState } from "react";
import { Save, RotateCcw, Database, AlertTriangle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../ui/card";
import { Button } from "../ui/button";
import { Input, Field } from "../ui/input";
import { Badge } from "../ui/badge";
import { Table, THead, TBody, TR, TH, TD } from "../ui/table";
import { ChartCard, TrendChart } from "../dash/charts";
import { useAct } from "../dash/use-act";
import { runForecast, breakEvenMonth, DEFAULT_FORECAST, type ForecastInputs, type Scenario } from "@/lib/forecast";
import { saveForecastAction } from "@/lib/actions/goals";
import { formatILS } from "@/lib/money";
import { cn } from "@/lib/utils";

const HORIZONS = [[3, "3 חודשים"], [6, "6 חודשים"], [12, "שנה"], [24, "שנתיים"], [60, "5 שנים"]] as const;
const SCEN: [Scenario, string][] = [["CONSERVATIVE", "שמרני"], ["BASE", "בסיס"], ["OPTIMISTIC", "אופטימי"]];
const FIELDS: [keyof ForecastInputs, string, string?][] = [
  ["initialCapital", "הון התחלתי (₪)"], ["currentSubscribers", "מנויים קיימים"], ["avgPrice", "מחיר ממוצע לחודש (₪ כולל מע״מ)"], ["marketingBudget", "תקציב שיווק חודשי (₪)"],
  ["cac", "עלות רכישת לקוח CAC (₪)", "0 = חישוב לפי עלות ליד ויחס המרה"], ["costPerLead", "עלות ליד (₪)"], ["conversionRate", "יחס המרה (%)"], ["churnRate", "נטישה חודשית (%)"],
  ["serviceCostPerSub", "עלות שירות למנוי (₪)"], ["fixedCosts", "הוצאות קבועות (₪/חודש)"], ["salaries", "משכורות (₪/חודש)"], ["commissionPct", "עמלה (% מתשלום ראשון)"],
  ["setupCosts", "הוצאות הקמה חד-פעמיות (₪)"], ["subsPerCoach", "מנויים למלווה"], ["vatRate", "מע״מ (%)"], ["taxRate", "מס חברות (%)"],
];

export function Simulator({ current, saved }: { current: { subscribers: number; arpu: number; churn: number; vat: number; tax: number }; saved: { id: string; name: string; createdAt: string; inputs: ForecastInputs & { months?: number } }[] }) {
  const [inp, setInp] = useState<ForecastInputs>({ ...DEFAULT_FORECAST, vatRate: current.vat, taxRate: current.tax });
  const [months, setMonths] = useState(12);
  const [name, setName] = useState("");
  const [pending, act] = useAct();
  const res = useMemo(() => Object.fromEntries(SCEN.map(([s]) => [s, runForecast(inp, months, s)])) as Record<Scenario, ReturnType<typeof runForecast>>, [inp, months]);
  const chart = res.BASE.map((r, i) => ({ month: `ח׳ ${r.month}`, CONSERVATIVE: res.CONSERVATIVE[i].subscribers, BASE: r.subscribers, OPTIMISTIC: res.OPTIMISTIC[i].subscribers }));
  const cash = res.BASE.map((r, i) => ({ month: `ח׳ ${r.month}`, CONSERVATIVE: Math.round(res.CONSERVATIVE[i].cash), BASE: Math.round(r.cash), OPTIMISTIC: Math.round(res.OPTIMISTIC[i].cash) }));
  const series = SCEN.map(([k, l]) => ({ key: k, label: l }));
  const summary = SCEN.map(([s, l]) => {
    const rows = res[s];
    const last = rows.at(-1)!;
    const totalRev = rows.reduce((a, r) => a + r.revenueGross, 0);
    const minCash = Math.min(...rows.map((r) => r.cash));
    const firstNegative = rows.find((r) => r.cash < 0)?.month ?? null;
    return { s, l, last, totalRev, be: breakEvenMonth(rows), minCash, firstNegative, totalProfit: last.cumulativeProfit };
  });
  return (
    <div className="grid gap-4 xl:grid-cols-[360px_1fr]">
      <Card className="h-fit">
        <CardHeader><CardTitle>הנחות</CardTitle><CardDescription>ברירת מחדל: הון 60,000 ₪, מחיר 199 ₪, שיווק 5,000 ₪, CAC 200 ₪, נטישה 8%, שירות 60 ₪, קבועות 1,500 ₪, הקמה 12,500 ₪</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="טווח זמן">{HORIZONS.map(([m, l]) => <button key={m} role="radio" aria-checked={months === m} onClick={() => setMonths(m)} className={cn("rounded-lg border px-2.5 py-1 text-xs", months === m ? "border-olive-500 bg-olive-500 text-white" : "bg-card")}>{l}</button>)}</div>
          <div className="grid grid-cols-2 gap-2">
            {FIELDS.map(([k, l, hint]) => <Field key={k} label={l} htmlFor={`f-${k}`} hint={hint}><Input id={`f-${k}`} type="number" step="any" value={inp[k] ?? 0} onChange={(e) => setInp({ ...inp, [k]: Number(e.target.value) })} /></Field>)}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => setInp({ ...DEFAULT_FORECAST, vatRate: current.vat, taxRate: current.tax })}><RotateCcw className="size-4" />ברירת מחדל</Button>
            <Button size="sm" variant="outline" onClick={() => setInp({ ...inp, currentSubscribers: current.subscribers, avgPrice: current.arpu || inp.avgPrice, churnRate: current.churn || inp.churnRate })}><Database className="size-4" />מהנתונים הנוכחיים</Button>
          </div>
          <div className="flex gap-2 border-t pt-3"><Input aria-label="שם התרחיש" placeholder="שם התרחיש" value={name} onChange={(e) => setName(e.target.value)} /><Button size="sm" disabled={pending || name.length < 2} onClick={() => act(() => saveForecastAction(name, inp, months), () => setName(""))}><Save className="size-4" />שמירה</Button></div>
          {saved.length > 0 && <div className="space-y-1 text-xs">{saved.map((s) => <button key={s.id} onClick={() => { const { months: m, ...rest } = s.inputs; setInp({ ...DEFAULT_FORECAST, ...rest }); if (m) setMonths(m); }} className="flex w-full justify-between rounded-lg px-2 py-1 hover:bg-accent"><span>{s.name}</span><span className="text-muted-foreground">{s.createdAt}</span></button>)}</div>}
        </CardContent>
      </Card>
      <div className="space-y-4">
        <div role="note" className="flex items-start gap-2 rounded-2xl border border-warning/40 bg-warning/10 p-3 text-sm"><AlertTriangle className="size-4 shrink-0 text-warning" />התוצאות הן תחזית מתמטית על בסיס ההנחות בלבד, ואינן הבטחה או התחייבות לתוצאות עסקיות.</div>
        <div className="grid gap-3 md:grid-cols-3">
          {summary.map((x) => (
            <Card key={x.s} className={x.s === "BASE" ? "border-olive-500" : ""}><CardContent className="space-y-1.5 pt-5 text-sm">
              <div className="flex items-center justify-between"><span className="font-display text-lg font-bold">{x.l}</span>{x.firstNegative ? <Badge variant="danger">מזומן שלילי בח׳ {x.firstNegative}</Badge> : <Badge variant="success">מזומן חיובי</Badge>}</div>
              <div className="flex justify-between"><span className="text-muted-foreground">מנויים בסוף התקופה</span><b className="tabular-nums">{x.last.subscribers}</b></div>
              <div className="flex justify-between"><span className="text-muted-foreground">הכנסה חודשית בסוף</span><b className="tabular-nums">{formatILS(x.last.revenueGross)}</b></div>
              <div className="flex justify-between"><span className="text-muted-foreground">סך הכנסות</span><b className="tabular-nums">{formatILS(x.totalRev)}</b></div>
              <div className="flex justify-between"><span className="text-muted-foreground">רווח חודשי בסוף</span><b className="tabular-nums">{formatILS(x.last.operatingProfit)}</b></div>
              <div className="flex justify-between"><span className="text-muted-foreground">רווח נקי מצטבר</span><b className="tabular-nums">{formatILS(x.totalProfit)}</b></div>
              <div className="flex justify-between"><span className="text-muted-foreground">חודש איזון</span><b>{x.be ?? "—"}</b></div>
              <div className="flex justify-between"><span className="text-muted-foreground">יתרת מזומן מינימלית</span><b className="tabular-nums">{formatILS(x.minCash)}</b></div>
              <div className="flex justify-between"><span className="text-muted-foreground">מלווים נדרשים</span><b>{x.last.coachesNeeded}</b></div>
            </CardContent></Card>
          ))}
        </div>
        <div className="grid gap-4 2xl:grid-cols-2">
          <ChartCard title="מנויים לפי תרחיש" rows={chart} columns={[{ key: "month", label: "חודש" }, ...series.map((s) => ({ key: s.key, label: s.label }))]}><TrendChart data={chart} x="month" series={series} /></ChartCard>
          <ChartCard title="יתרת מזומן לפי תרחיש" format="ils" rows={cash} columns={[{ key: "month", label: "חודש" }, ...series.map((s) => ({ key: s.key, label: s.label, format: "ils" as const }))]}><TrendChart data={cash} x="month" series={series} format="ils" /></ChartCard>
        </div>
        <Card><CardHeader><CardTitle>פירוט חודשי — תרחיש בסיס</CardTitle></CardHeader><CardContent className="max-h-96 overflow-auto">
          <Table><THead><TR><TH>חודש</TH><TH>מנויים</TH><TH>חדשים</TH><TH>הכנסה נטו</TH><TH>שיווק</TH><TH>שירות</TH><TH>קבועות</TH><TH>רווח תפעולי</TH><TH>מזומן</TH></TR></THead>
            <TBody>{res.BASE.map((r) => <TR key={r.month}><TD>{r.month}</TD><TD>{r.subscribers}</TD><TD>{r.newSubs.toFixed(1)}</TD><TD className="tabular-nums">{formatILS(r.revenueNet)}</TD><TD className="tabular-nums">{formatILS(r.marketing)}</TD><TD className="tabular-nums">{formatILS(r.serviceCost)}</TD><TD className="tabular-nums">{formatILS(r.fixed)}</TD><TD className={cn("tabular-nums", r.operatingProfit < 0 && "text-danger")}>{formatILS(r.operatingProfit)}</TD><TD className={cn("tabular-nums", r.cash < 0 && "text-danger")}>{formatILS(r.cash)}</TD></TR>)}</TBody></Table>
        </CardContent></Card>
      </div>
    </div>
  );
}
