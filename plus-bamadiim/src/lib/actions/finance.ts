"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "../db";
import { requireUser } from "../session";
import { runAction, UserError } from "../actions";
import { audit } from "../audit";
import { setSetting } from "../settings";
import { recordActivity } from "../events";

const cats = ["PAID_MARKETING", "VIDEO_PRODUCTION", "SALARIES", "COMMISSIONS", "ACCOUNTING", "SUPPLIERS", "COURSES", "FREELANCERS", "INFRASTRUCTURE", "AI", "BUSINESS_COACHING", "LEGAL", "RENT", "OTHER"] as const;
const ExpenseInput = z.object({
  category: z.enum(cats),
  description: z.string().trim().min(2).max(200),
  vendor: z.string().trim().max(120).optional(),
  amount: z.coerce.number().positive().max(10_000_000),
  vatAmount: z.coerce.number().min(0).max(10_000_000).default(0),
  isDirectCost: z.boolean().default(false),
  incurredAt: z.string().min(8),
  kind: z.enum(["ACTUAL", "RECURRING_TEMPLATE"]).default("ACTUAL"),
});

export async function saveExpenseAction(id: string | null, input: z.input<typeof ExpenseInput>) {
  return runAction(async () => {
    const user = await requireUser("finance.expenses.write");
    const d = ExpenseInput.parse(input);
    if (d.vatAmount > d.amount) throw new UserError("מע״מ גבוה מהסכום");
    // Business coaching may be recorded only after the CEO activates it.
    if (d.category === "BUSINESS_COACHING" && d.kind === "ACTUAL") {
      const tpl = await db.expense.findFirst({ where: { category: "BUSINESS_COACHING", kind: "RECURRING_TEMPLATE" } });
      if (tpl && !tpl.isActive) throw new UserError("הוצאת הליווי העסקי טרם הופעלה ע״י המנכ״ל");
    }
    const data = { ...d, incurredAt: new Date(d.incurredAt), createdById: user.id };
    const e = id ? await db.expense.update({ where: { id }, data }) : await db.expense.create({ data: { ...data, isActive: d.kind === "ACTUAL" } });
    await audit({ actorId: user.id, action: id ? "expense.updated" : "expense.created", entity: "Expense", entityId: e.id, meta: { amount: d.amount, category: d.category } });
    if (!id) await recordActivity("expense.created", `נרשמה הוצאה: ${d.description}`, "INFO");
    revalidatePath("/dashboard/finance/expenses"); revalidatePath("/dashboard/finance");
  }, "ההוצאה נשמרה");
}

export async function deleteExpenseAction(id: string) {
  return runAction(async () => {
    const user = await requireUser("finance.expenses.write");
    const e = await db.expense.delete({ where: { id } });
    await audit({ actorId: user.id, action: "expense.deleted", entity: "Expense", entityId: id, meta: { amount: e.amount.toString(), description: e.description } });
    revalidatePath("/dashboard/finance/expenses");
  }, "ההוצאה נמחקה");
}

/** CEO-only manual decision to activate/deactivate a recurring template (e.g. business coaching). Records, never pays. */
export async function toggleTemplateAction(id: string, active: boolean) {
  return runAction(async () => {
    const user = await requireUser("company.settings");
    const t = await db.expense.findUniqueOrThrow({ where: { id } });
    if (t.kind !== "RECURRING_TEMPLATE") throw new UserError("לא תבנית חוזרת");
    await db.expense.update({ where: { id }, data: { isActive: active } });
    await audit({ actorId: user.id, action: active ? "expense.template.activated" : "expense.template.deactivated", entity: "Expense", entityId: id, meta: { description: t.description } });
    await recordActivity("expense.template", `${active ? "הופעלה" : "הושהתה"} הוצאה חוזרת: ${t.description}`, "INFO");
    revalidatePath("/dashboard/finance/expenses");
  }, active ? "התבנית הופעלה — תירשם הוצאה חודשית (רישום בלבד, ללא תשלום אוטומטי)" : "התבנית הושהתה");
}

export async function saveBudgetLineAction(id: string, amount: number) {
  return runAction(async () => {
    const user = await requireUser("finance.expenses.write");
    const a = z.number().min(0).max(10_000_000).parse(amount);
    await db.businessBudget.update({ where: { id }, data: { amount: a } });
    await audit({ actorId: user.id, action: "budget.updated", entity: "BusinessBudget", entityId: id, meta: { amount: a } });
    revalidatePath("/dashboard/finance/expenses"); revalidatePath("/dashboard/finance");
  }, "התקציב עודכן");
}

export async function saveFinanceSettingsAction(input: { vatRate: number; corporateTaxRate: number; initialCapital: number; businessCoachingTriggerProfit: number }) {
  return runAction(async () => {
    const user = await requireUser("company.settings");
    const d = z.object({ vatRate: z.number().min(0).max(0.5), corporateTaxRate: z.number().min(0).max(0.6), initialCapital: z.number().min(0).max(100_000_000), businessCoachingTriggerProfit: z.number().min(0).max(10_000_000) }).parse(input);
    for (const [k, v] of Object.entries(d)) await setSetting(k as keyof typeof d, v);
    await audit({ actorId: user.id, action: "settings.finance.updated", entity: "BusinessSetting", meta: d });
    revalidatePath("/dashboard/finance/expenses"); revalidatePath("/dashboard/finance");
  }, "ההגדרות נשמרו");
}
