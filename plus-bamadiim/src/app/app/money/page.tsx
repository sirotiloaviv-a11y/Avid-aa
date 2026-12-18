import { redirect } from "next/navigation";
import { requirePage } from "@/lib/session";
import { db } from "@/lib/db";
import { monthSummary } from "@/lib/customer-queries";
import { requiredMonthly, goalProgress, projectedCompletion } from "@/lib/savings";
import { CAT_LABEL } from "@/lib/personal";
import { MoneyApp } from "@/components/app/money-app";

export const dynamic = "force-dynamic";
export const metadata = { title: "הכסף שלי" };

export default async function MoneyPage() {
  const user = await requirePage("self.app");
  if (!user.customerId) redirect("/");
  const cid = user.customerId;
  const [txns, budgets, goals, ...months] = await Promise.all([
    db.personalTransaction.findMany({ where: { customerId: cid }, orderBy: { occurredAt: "desc" }, take: 200 }),
    db.personalBudget.findMany({ where: { customerId: cid } }),
    db.savingGoal.findMany({ where: { customerId: cid }, orderBy: { createdAt: "asc" } }),
    ...[5, 4, 3, 2, 1, 0].map((o) => monthSummary(cid, o)),
  ]);
  const cur = months[5], prev = months[4];
  const avgSaving = Math.max(0, months.slice(3).reduce((a, m) => a + m.saved, 0) / 3);
  let cumulative = 0;
  return (
    <MoneyApp
      txns={txns.map((t) => ({ id: t.id, type: t.type, category: t.category, amount: Number(t.amount), description: t.description, occurredAt: t.occurredAt.toISOString(), isRecurring: t.isRecurring }))}
      budgets={budgets.map((b) => ({ category: b.category, monthly: Number(b.monthly), spent: cur.byCategory[b.category] ?? 0 }))}
      goals={goals.map((g) => {
        const proj = projectedCompletion(Number(g.current), Number(g.target), avgSaving / Math.max(1, goals.length));
        return { id: g.id, type: g.type, name: g.name, target: Number(g.target), current: Number(g.current), targetDate: g.targetDate.toISOString(), pct: goalProgress(Number(g.current), Number(g.target)), monthly: requiredMonthly(Number(g.current), Number(g.target), g.targetDate), projected: proj?.toISOString() ?? null };
      })}
      series={months.map((m) => { cumulative += m.saved; return { label: new Intl.DateTimeFormat("he-IL", { month: "short" }).format(m.from), income: Math.round(m.income), expense: Math.round(m.expense), saved: Math.round(m.saved), cumulative: Math.round(cumulative) }; })}
      breakdown={Object.entries(cur.byCategory).map(([k, v]) => ({ name: CAT_LABEL[k as keyof typeof CAT_LABEL], value: Math.round(v) })).sort((a, b) => b.value - a.value)}
      compare={{ cur: { income: cur.income, expense: cur.expense }, prev: { income: prev.income, expense: prev.expense } }}
    />
  );
}
