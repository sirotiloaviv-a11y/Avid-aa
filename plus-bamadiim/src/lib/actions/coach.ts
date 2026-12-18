"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "../db";
import { requireUser } from "../session";
import { runAction, UserError } from "../actions";
import { can, customerScope, ForbiddenError } from "../rbac";
import { audit } from "../audit";
import { notify } from "../events";
import { runAgentTask } from "../ai/runner";
import { CAT_LABEL } from "../personal";
import { monthSummary } from "../customer-queries";

/** Every coach action re-checks that the customer is inside the caller's coaching scope. */
async function scoped(customerId: string, perm: "coaching.clients.write" | "coaching.financial.read" = "coaching.clients.write") {
  const user = await requireUser(perm);
  const c = await db.customer.findFirst({ where: { id: customerId, ...customerScope(user) }, include: { user: true } });
  if (!c) throw new ForbiddenError("הלקוח אינו משויך אליך");
  return { user, customer: c };
}

const PlanContent = z.object({ summary: z.string().trim().min(5).max(3000), steps: z.array(z.string().trim().min(2).max(300)).min(1).max(12) });

export async function savePlanAction(customerId: string, planId: string | null, content: z.input<typeof PlanContent>, approve: boolean) {
  return runAction(async () => {
    const { user, customer } = await scoped(customerId);
    const c = PlanContent.parse(content);
    const data = { title: "תוכנית אישית", content: { ...c, disclaimer: "תוכנית לימודית לניהול תקציב וחיסכון. אינה ייעוץ השקעות." }, status: approve ? ("APPROVED" as const) : ("DRAFT" as const), approvedBy: approve ? user.id : null };
    if (planId) {
      const existing = await db.financialPlan.findFirst({ where: { id: planId, customerId } });
      if (!existing) throw new ForbiddenError();
      await db.financialPlan.update({ where: { id: planId }, data });
    } else await db.financialPlan.create({ data: { ...data, customerId } });
    // Personal recommendations reach the customer ONLY after the coach approves them.
    if (approve) await notify(customer.userId, { title: "המלווה אישר/ה את התוכנית האישית שלך", severity: "SUCCESS", href: "/app/coach", dedupeKey: `plan-approved:${planId ?? customerId}:${Date.now()}` });
    await audit({ actorId: user.id, action: approve ? "coaching.plan.approved" : "coaching.plan.saved", entity: "Customer", entityId: customerId });
    revalidatePath(`/dashboard/coach/clients/${customerId}`);
  }, approve ? "התוכנית אושרה ונשלחה ללקוח" : "הטיוטה נשמרה");
}

export async function createClientTaskAction(customerId: string, title: string, dueAt?: string) {
  return runAction(async () => {
    const { user, customer } = await scoped(customerId);
    const t = z.string().trim().min(2).max(200).parse(title);
    await db.task.create({ data: { title: t, customerId, assigneeId: customer.userId, creatorId: user.id, dueAt: dueAt ? new Date(dueAt) : null } });
    await notify(customer.userId, { title: "משימה חדשה מהמלווה", body: t, href: "/app", dedupeKey: `ctask:${customerId}:${Date.now()}` });
    revalidatePath(`/dashboard/coach/clients/${customerId}`);
  }, "המשימה נוספה");
}

export async function saveCoachNotesAction(customerId: string, notes: string) {
  return runAction(async () => {
    const { user } = await scoped(customerId);
    const where = can(user, "coaching.clients.read.all") ? { customerId, active: true } : { customerId, active: true, coachId: user.employeeId ?? "-" };
    await db.coachAssignment.updateMany({ where, data: { notes: notes.slice(0, 10000) } });
    revalidatePath(`/dashboard/coach/clients/${customerId}`);
  }, "ההערות נשמרו");
}

/**
 * AI draft for the coach. Personal financial data is sent to the AI provider ONLY if the customer
 * granted AI_PROCESSING consent AND the coach holds coaching.financial.read. Aggregates only — no
 * names, descriptions, contact details or identifiers. The draft is never sent to the customer.
 */
export async function aiDraftSummaryAction(customerId: string) {
  return runAction(async () => {
    const { user, customer } = await scoped(customerId, "coaching.financial.read");
    const consent = await db.consentRecord.findFirst({ where: { userId: customer.userId, kind: "AI_PROCESSING" }, orderBy: { createdAt: "desc" } });
    if (!consent?.granted) throw new UserError("הלקוח לא אישר עיבוד AI על המידע הכלכלי שלו. אפשר לכתוב סיכום ידני.");
    const [m, goals] = await Promise.all([monthSummary(customerId, 0), db.savingGoal.findMany({ where: { customerId } })]);
    const extraData = {
      client_month_aggregates: { income: m.income, expenses: m.expense, byCategory: Object.fromEntries(Object.entries(m.byCategory).map(([k, v]) => [CAT_LABEL[k as keyof typeof CAT_LABEL] ?? k, v])) },
      client_goals: goals.map((g) => ({ type: g.type, target: Number(g.target), current: Number(g.current), months_left: g.targetDate ? Math.max(0, Math.round((g.targetDate.getTime() - Date.now()) / (30.4 * 86400000))) : null })),
    };
    const agent = await db.aIAgent.findUniqueOrThrow({ where: { key: "financial-assistant" } });
    const task = await runAgentTask(agent.id, "הכן טיוטת סיכום חודשי למלווה: מגמות הוצאה, קטגוריות בולטות, התקדמות ביעדים ו-3 נקודות לשיחה. טיוטה למלווה בלבד, ללא המלצות השקעה.", user.id, { extraData });
    return task.result ?? "";
  });
}
