import bcrypt from "bcryptjs";
import type { Prisma } from "@prisma/client";
import { db } from "../db";
import { generatePassword } from "../crypto";
import { pickCoach } from "../assignment";
import { syncEnrollments } from "../entitlements";
import { recordCommissionForPayment } from "../commissions";
import { recordActivity, notify, notifyRole } from "../events";
import { audit } from "../audit";
import { sendMessage } from "../messaging";
import { splitVat } from "../money";
import { getSettings } from "../settings";
import { signInviteToken } from "../tokens";

type Tx = Prisma.TransactionClient;

export function addMonth(d: Date) {
  const n = new Date(d);
  n.setUTCMonth(n.getUTCMonth() + 1);
  return n;
}

const ONBOARDING_TASKS = [
  "להשלים את שאלון האפיון באפליקציה",
  "להגדיר יעד חיסכון ראשון",
  "לצפות בשיעור הפתיחה: ניהול כסף נכון",
  "לקבוע פגישת היכרות עם המלווה",
];

/**
 * Steps 8–17 of the customer journey, executed after a payment is VERIFIED by the provider.
 * Fully idempotent: every step checks current state first, so retries after a partial failure
 * (or duplicate webhooks) converge to the same result without double-charging or double-crediting.
 */
export async function fulfillPayment(paymentId: string, opts: { token?: string | null } = {}) {
  const settings = await getSettings();
  const result = await db.$transaction(async (tx) => {
    const payment = await tx.payment.findUniqueOrThrow({ where: { id: paymentId }, include: { deal: { include: { lead: true, plan: true } }, subscription: true } });
    if (payment.status !== "SUCCEEDED") return { skipped: true as const };

    // Renewal payment on an existing subscription: extend the period.
    if (payment.subscriptionId && !payment.dealId) {
      const sub = payment.subscription!;
      const start = sub.currentPeriodEnd && sub.currentPeriodEnd > new Date(0) ? sub.currentPeriodEnd : new Date();
      if (!sub.currentPeriodEnd || (payment.paidAt && payment.paidAt >= new Date(sub.currentPeriodEnd.getTime() - 3 * 86400000))) {
        await tx.subscription.update({ where: { id: sub.id }, data: { status: "ACTIVE", failedAttempts: 0, currentPeriodStart: start, currentPeriodEnd: addMonth(start), nextBillingAt: addMonth(start) } });
      }
      await ensureInvoice(tx, payment.id, settings.vatRate);
      return { renewal: true as const, customerId: payment.customerId };
    }

    const deal = payment.deal;
    if (!deal) throw new Error("Payment has no deal");
    const lead = deal.lead;

    // 8. Customer account (create once)
    let customerId = deal.customerId ?? lead.customerId ?? null;
    let createdUserId: string | null = null;
    if (!customerId) {
      const email = (lead.email ?? `lead-${lead.id}@no-email.local`).toLowerCase();
      let user = await tx.user.findUnique({ where: { email }, include: { customer: true } });
      if (!user) {
        const role = await tx.role.findUniqueOrThrow({ where: { key: "CUSTOMER" } });
        user = await tx.user.create({
          data: { email, firstName: lead.firstName, lastName: lead.lastName, phone: lead.phone, roleId: role.id, passwordHash: await bcrypt.hash(generatePassword(24), 10) },
          include: { customer: true },
        });
        createdUserId = user.id;
      }
      const customer = user.customer ?? (await tx.customer.create({ data: { userId: user.id } }));
      customerId = customer.id;
      await tx.lead.update({ where: { id: lead.id }, data: { customerId } });
    }
    const customer = await tx.customer.findUniqueOrThrow({ where: { id: customerId }, include: { user: true } });

    // Deal won + lead stage
    if (deal.status !== "WON") {
      await tx.deal.update({ where: { id: deal.id }, data: { status: "WON", closedAt: payment.paidAt ?? new Date(), customerId } });
      await tx.lead.update({ where: { id: lead.id }, data: { stage: "WON" } });
      await tx.leadActivity.create({ data: { leadId: lead.id, type: "SYSTEM", content: "התשלום אומת על ידי ספק הסליקה — העסקה נסגרה" } });
    }
    await tx.payment.update({ where: { id: payment.id }, data: { customerId } });

    // 9. Subscription (one per deal payment)
    let sub = payment.subscriptionId ? await tx.subscription.findUnique({ where: { id: payment.subscriptionId } }) : null;
    if (!sub) {
      const now = payment.paidAt ?? new Date();
      sub = await tx.subscription.create({
        data: {
          customerId, planId: deal.planId, status: "ACTIVE", priceAtSignup: deal.amount, startedAt: now,
          currentPeriodStart: now, currentPeriodEnd: addMonth(now), nextBillingAt: addMonth(now),
          providerToken: opts.token ?? null,
        },
      });
      await tx.payment.update({ where: { id: payment.id }, data: { subscriptionId: sub.id } });
    }

    // 10. Revenue is derived from SUCCEEDED payments — nothing to duplicate. Invoice:
    await ensureInvoice(tx, payment.id, settings.vatRate);

    // 11. Commission (idempotent by paymentId)
    await recordCommissionForPayment(tx, payment.id);

    // 12. Coach assignment (once)
    const existingCoach = await tx.coachAssignment.findFirst({ where: { customerId, active: true, kind: "FINANCIAL" } });
    let coachId = existingCoach?.coachId ?? null;
    if (!existingCoach && deal.plan.includesCoach) {
      coachId = await pickCoach("FINANCIAL", tx);
      if (coachId) await tx.coachAssignment.create({ data: { customerId, coachId, kind: "FINANCIAL" } });
    }

    // 13. Course access
    await syncEnrollments(customerId, tx);

    // 14. Onboarding tasks (once)
    const hasTasks = await tx.task.count({ where: { customerId, team: "ONBOARDING" } });
    if (!hasTasks) {
      await tx.task.createMany({ data: ONBOARDING_TASKS.map((title, i) => ({ title, customerId, assigneeId: customer.userId, team: "ONBOARDING", dueAt: new Date(Date.now() + (i + 1) * 86400000 * 2) })) });
    }

    // Conversation customer ↔ coach
    if (coachId) {
      const coach = await tx.employee.findUniqueOrThrow({ where: { id: coachId } });
      const conv = await tx.conversation.findFirst({ where: { AND: [{ members: { some: { userId: customer.userId } } }, { members: { some: { userId: coach.userId } } }] } });
      if (!conv) {
        await tx.conversation.create({
          data: {
            title: "המלווה שלי",
            members: { create: [{ userId: customer.userId }, { userId: coach.userId }] },
            messages: { create: { senderId: coach.userId, kind: "SYSTEM", body: `ברוכים הבאים לפלוס במדים, ${customer.user.firstName}! אני המלווה שלך. נתחיל בשאלון האפיון ונקבע פגישת היכרות.` } },
          },
        });
      }
    }
    return { customerId, coachId, userId: customer.userId, createdUserId, firstName: customer.user.firstName, email: customer.user.email, phone: customer.user.phone, planName: deal.plan.name, amount: payment.amount.toString(), repId: deal.repId };
  });

  if ("skipped" in result || "renewal" in result) return result;

  // Side effects outside the transaction. Each is idempotent (dedupe keys).
  // 15. Welcome message (sandbox until a messaging provider is connected)
  await notify(result.userId, { title: "ברוכים הבאים לפלוס במדים!", body: `המסלול ${result.planName} פעיל. מתחילים בשאלון האפיון.`, severity: "SUCCESS", href: "/app/onboarding", dedupeKey: `welcome:${paymentId}` });
  if (result.createdUserId) {
    const invited = await db.user.findUniqueOrThrow({ where: { id: result.createdUserId }, select: { passwordHash: true } });
    const token = signInviteToken(result.createdUserId, invited.passwordHash);
    await sendMessage({ channel: "EMAIL", to: result.email, userId: result.userId, template: "welcome_invite", body: `שלום ${result.firstName}, ברוכים הבאים! להגדרת סיסמה: ${process.env.APP_URL}/invite?token=${token}` });
  }
  if (result.coachId) {
    const coach = await db.employee.findUnique({ where: { id: result.coachId }, select: { userId: true } });
    if (coach) await notify(coach.userId, { title: "לקוח חדש הוקצה אליך", body: result.firstName, severity: "INFO", href: `/dashboard/coach/clients/${result.customerId}`, dedupeKey: `assign:${paymentId}` });
  }
  if (result.repId) {
    const rep = await db.employee.findUnique({ where: { id: result.repId }, select: { userId: true } });
    if (rep) await notify(rep.userId, { title: "עסקה נסגרה 🎉", body: `${result.firstName} — ${result.planName}`, severity: "SUCCESS", href: "/dashboard/sales", dedupeKey: `won:${paymentId}` });
  }
  // 16. CEO dashboard (live feed) + 17. audit
  await recordActivity("deal.won", `עסקה נסגרה: ${result.firstName} הצטרף/ה למסלול ${result.planName}`, "SUCCESS", { paymentId });
  await notifyRole(["FOUNDER"], { title: "לקוח חדש הצטרף", body: result.planName, severity: "SUCCESS", href: "/dashboard", dedupeKey: `ceo-new:${paymentId}` });
  await audit({ actorType: "SYSTEM", action: "flow.fulfilled", entity: "Payment", entityId: paymentId, meta: { customerId: result.customerId, coachId: result.coachId } });
  return result;
}

async function ensureInvoice(tx: Tx, paymentId: string, vatRate: number) {
  const exists = await tx.invoice.findUnique({ where: { paymentId } });
  if (exists) return exists;
  const p = await tx.payment.findUniqueOrThrow({ where: { id: paymentId } });
  if (!p.customerId) return null;
  const { vat } = splitVat(p.amount.toString(), vatRate);
  const count = await tx.invoice.count();
  return tx.invoice.create({ data: { paymentId, customerId: p.customerId, number: `SBX-${String(count + 1).padStart(6, "0")}`, amount: p.amount, vatAmount: vat.toString(), provider: process.env.INVOICE_PROVIDER ?? "sandbox" } });
}
