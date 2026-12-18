import { db } from "./db";
import { logger } from "./logger";
import { churnScore } from "./churn";
import { notify, notifyRole } from "./events";
import { getSettings } from "./settings";
import { israelParts, israelMidnight } from "./time";
import { chargeDueRenewals, sweepSubscriptions } from "./billing/subscriptions";
import { processWebhook } from "./billing/webhooks";
import { PROVIDERS } from "./billing/providers";
import { approveEligibleCommissions } from "./commissions";
import { checkBusinessCoachingTrigger } from "./finance";
import { dailyReport, sendTelegram } from "./telegram";

/** Claim a one-time key. Returns false if this unit of work was already done (safe across workers/restarts). */
export async function once(key: string, scope: string) {
  try { await db.idempotencyKey.create({ data: { key, scope } }); return true; }
  catch (e) { if ((e as { code?: string }).code === "P2002") return false; throw e; }
}

/** Telegram daily report at the configured Israel-time hour (default 21:00). Aggregates only. */
export async function telegramDaily(now = new Date()) {
  const s = await getSettings();
  const p = israelParts(now);
  if (p.hour !== s.telegramReportHour) return { skipped: "not the hour" };
  if (!(await once(`telegram-daily:${p.year}-${p.month}-${p.day}`, "telegram"))) return { skipped: "already sent" };
  return sendTelegram(await dailyReport(now));
}

/** Monthly ACTUAL records for ACTIVE recurring templates. Recording only — never pays anything. */
export async function recordRecurringExpenses(now = new Date()) {
  const p = israelParts(now);
  const templates = await db.expense.findMany({ where: { kind: "RECURRING_TEMPLATE", isActive: true } });
  let created = 0;
  for (const t of templates) {
    if (!(await once(`recurring:${t.id}:${p.year}-${p.month}`, "expenses"))) continue;
    await db.expense.create({ data: { category: t.category, kind: "ACTUAL", description: `${t.description} (חודשי)`, vendor: t.vendor, amount: t.amount, vatAmount: t.vatAmount, isDirectCost: t.isDirectCost, incurredAt: israelMidnight(p.year, p.month, 1) } });
    created++;
  }
  return { created };
}

/** Recompute churn-risk scores. High risk prompts a HUMAN to reach out; it never blocks cancellation. */
export async function scoreChurn(now = new Date()) {
  const since = new Date(now.getTime() - 30 * 86400000);
  const customers = await db.customer.findMany({
    where: { subscriptions: { some: { status: { in: ["ACTIVE", "PAST_DUE", "PAUSED"] } } } },
    select: { id: true, churnScore: true, lastActiveAt: true, joinedAt: true, user: { select: { firstName: true } },
      subscriptions: { where: { status: { in: ["ACTIVE", "PAST_DUE", "PAUSED"] } }, select: { cancelAtPeriodEnd: true, failedAttempts: true } },
      tickets: { where: { status: { in: ["NEW", "IN_PROGRESS", "ESCALATED"] } }, select: { id: true } },
      savingGoals: { where: { updatedAt: { gte: since } }, select: { id: true } } },
  });
  const lessons = await db.lessonProgress.groupBy({ by: ["customerId"], where: { completedAt: { gte: since } }, _count: true });
  const lessonsBy = new Map(lessons.map((l) => [l.customerId, l._count]));
  let high = 0;
  for (const c of customers) {
    const last = c.lastActiveAt ?? c.joinedAt;
    const score = churnScore({
      daysInactive: Math.max(0, Math.floor((now.getTime() - last.getTime()) / 86400000)),
      lessonsCompletedLast30: lessonsBy.get(c.id) ?? 0,
      savingsProgressDelta: c.savingGoals.length ? 1 : 0,
      openComplaints: c.tickets.length,
      cancellationRequested: c.subscriptions.some((s) => s.cancelAtPeriodEnd),
      failedPayments: c.subscriptions.reduce((a, s) => a + s.failedAttempts, 0),
    });
    if (score !== c.churnScore) await db.customer.update({ where: { id: c.id }, data: { churnScore: score } });
    if (score >= 60 && c.churnScore < 60) {
      high++;
      await notifyRole(["SUPPORT"], { title: "לקוח בסיכון נטישה גבוה", body: `${c.user.firstName} — מומלץ ליצור קשר ולהציע עזרה (ללא לחץ)`, severity: "WARNING", href: "/dashboard/support?tab=retention", dedupeKey: `churn-high:${c.id}:${now.toISOString().slice(0, 10)}` });
    }
  }
  return { scored: customers.length, newlyHigh: high };
}

/** In-app reminders for meetings in the next 24h (customer + coach). External messages stay sandboxed. */
export async function meetingReminders(now = new Date()) {
  const meetings = await db.meeting.findMany({
    where: { status: "SCHEDULED", reminderSentAt: null, startsAt: { gt: now, lte: new Date(now.getTime() + 24 * 3600000) } },
    include: { customer: { select: { userId: true } }, coach: { select: { userId: true } } }, take: 500,
  });
  for (const m of meetings) {
    const when = m.startsAt.toLocaleString("he-IL", { timeZone: "Asia/Jerusalem", weekday: "long", hour: "2-digit", minute: "2-digit" });
    const claimed = await db.meeting.updateMany({ where: { id: m.id, reminderSentAt: null }, data: { reminderSentAt: now } });
    if (!claimed.count) continue;
    await notify(m.customer.userId, { title: "תזכורת: פגישת ליווי", body: when, href: "/app/coach?tab=meetings", dedupeKey: `meeting-reminder:${m.id}` });
    await notify(m.coach.userId, { title: "תזכורת: פגישה עם לקוח", body: when, href: "/dashboard/meetings", dedupeKey: `meeting-reminder-coach:${m.id}` });
  }
  return { reminded: meetings.length };
}

/** Retry signed webhook events that failed processing (max 5 attempts). Unsigned events are never retried. */
export async function retryFailedWebhooks() {
  const events = await db.paymentEvent.findMany({ where: { status: "FAILED", signatureOk: true, attempts: { lt: 5 }, error: { not: "unknown reference" } }, take: 50 });
  let retried = 0;
  for (const ev of events) {
    const provider = PROVIDERS[ev.provider];
    if (!provider) continue;
    try { await processWebhook(ev.provider, provider.parseWebhook(JSON.stringify(ev.payload)), ev.payload, true); retried++; }
    catch (e) { logger.warn("webhook retry failed", { eventId: ev.id, error: (e as Error).message }); }
  }
  return { retried };
}

export const JOBS = {
  "billing.renewals": () => chargeDueRenewals(),
  "billing.sweep": () => sweepSubscriptions(),
  "billing.webhook-retry": () => retryFailedWebhooks(),
  "commissions.approve": () => approveEligibleCommissions(),
  "customers.churn": () => scoreChurn(),
  "meetings.reminders": () => meetingReminders(),
  "finance.recurring": () => recordRecurringExpenses(),
  "finance.coaching-trigger": () => checkBusinessCoachingTrigger(),
  "telegram.daily": () => telegramDaily(),
} as const;
export type JobName = keyof typeof JOBS;

/** Schedules (cron, Asia/Jerusalem). Telegram is checked every 10 min and fires once at the configured hour. */
export const SCHEDULES: Record<JobName, string> = {
  "billing.renewals": "15 * * * *",
  "billing.sweep": "5 * * * *",
  "billing.webhook-retry": "*/10 * * * *",
  "commissions.approve": "30 2 * * *",
  "customers.churn": "0 4 * * *",
  "meetings.reminders": "*/15 * * * *",
  "finance.recurring": "10 0 1 * *",
  "finance.coaching-trigger": "0 9 1 * *",
  "telegram.daily": "*/10 * * * *",
};
