import { requirePage } from "@/lib/session";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { expensesBetween } from "@/lib/finance";
import { PageHeader } from "@/components/dash/page-header";
import { ExpensesManager } from "@/components/finance/expenses-manager";

export const dynamic = "force-dynamic";
export const metadata = { title: "הוצאות ותקציב" };

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<{ cat?: string; q?: string }> }) {
  const user = await requirePage("finance.expenses.write");
  const sp = await searchParams;
  const [expenses, templates, budgets, settings] = await Promise.all([
    db.expense.findMany({ where: { kind: "ACTUAL", ...(sp.cat ? { category: sp.cat as never } : {}), ...(sp.q ? { description: { contains: sp.q, mode: "insensitive" } } : {}) }, orderBy: { incurredAt: "desc" }, take: 300 }),
    db.expense.findMany({ where: { kind: "RECURRING_TEMPLATE" }, orderBy: { createdAt: "asc" } }),
    db.businessBudget.findMany({ orderBy: { amount: "desc" } }),
    getSettings(),
  ]);
  const period = budgets[0] ? await expensesBetween(budgets[0].periodStart, budgets[0].periodEnd) : null;
  return (
    <div className="space-y-6">
      <PageHeader title="הוצאות ותקציב" description="רישום הוצאות בפועל, תקציב מתוכנן (נפרד מביצוע) והוצאות חוזרות. אין חיובים אוטומטיים." />
      <ExpensesManager
        canSettings={can(user, "company.settings")}
        expenses={expenses.map((e) => ({ id: e.id, category: e.category, description: e.description, vendor: e.vendor, amount: Number(e.amount), vatAmount: Number(e.vatAmount), isDirectCost: e.isDirectCost, incurredAt: e.incurredAt.toISOString() }))}
        templates={templates.map((t) => ({ id: t.id, category: t.category, description: t.description, vendor: t.vendor, amount: Number(t.amount), isActive: t.isActive }))}
        budgets={budgets.map((b) => ({ id: b.id, name: b.name, category: b.category, amount: Number(b.amount), actual: b.category === "RESERVE" ? 0 : Math.round(period?.byCategory[b.category] ?? 0) }))}
        settings={{ vatRate: settings.vatRate, corporateTaxRate: settings.corporateTaxRate, initialCapital: settings.initialCapital, businessCoachingTriggerProfit: settings.businessCoachingTriggerProfit }}
      />
    </div>
  );
}
