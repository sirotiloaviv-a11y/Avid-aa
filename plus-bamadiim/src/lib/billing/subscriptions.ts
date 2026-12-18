import { db } from "../db";
import { audit } from "../audit";
import { recordActivity, notifyRole } from "../events";
import { getProvider } from "./providers";
import { processWebhook } from "./webhooks";
import { randomToken } from "../crypto";
import { splitVat } from "../money";
import { getSettings } from "../settings";
import { syncEnrollments } from "../entitlements";
import { UserError } from "../actions";

/** Self-service cancellation: one step, no friction. Access stays until the end of the paid period. */
export async function cancelSubscription(subscriptionId: string, actorId: string, reason?: string) {
  const sub = await db.subscription.findUniqueOrThrow({ where: { id: subscriptionId } });
  if (sub.status === "CANCELED" || sub.status === "EXPIRED") return sub;
  const updated = await db.subscription.update({
    where: { id: sub.id },
    data: { status: "CANCELED", cancelAtPeriodEnd: true, canceledAt: new Date(), cancelReason: reason?.slice(0, 500), nextBillingAt: null },
  });
  await audit({ actorId, action: "subscription.canceled", entity: "Subscription", entityId: sub.id, meta: { reason } });
  await recordActivity("subscription.canceled", "מנוי בוטל", "WARNING", { subscriptionId });
  await notifyRole(["FOUNDER", "SUPPORT"], { title: "מנוי בוטל", body: reason ?? "ללא סיבה", severity: "WARNING", href: "/dashboard/support", dedupeKey: `cancel:${sub.id}` });
  return updated;
}

export async function pauseSubscription(subscriptionId: string, actorId: string, months = 1) {
  if (months < 1 || months > 3) throw new UserError("ניתן להקפיא בין חודש ל-3 חודשים");
  const sub = await db.subscription.findUniqueOrThrow({ where: { id: subscriptionId } });
  if (sub.status !== "ACTIVE") throw new UserError("ניתן להקפיא רק מנוי פעיל");
  const until = new Date();
  until.setMonth(until.getMonth() + months);
  const updated = await db.subscription.update({ where: { id: sub.id }, data: { status: "PAUSED", pausedUntil: until, nextBillingAt: until } });
  await audit({ actorId, action: "subscription.paused", entity: "Subscription", entityId: sub.id, meta: { months } });
  return updated;
}

export async function resumeSubscription(subscriptionId: string, actorId: string) {
  const sub = await db.subscription.findUniqueOrThrow({ where: { id: subscriptionId } });
  if (sub.status !== "PAUSED") throw new UserError("המנוי אינו מוקפא");
  const updated = await db.subscription.update({ where: { id: sub.id }, data: { status: "ACTIVE", pausedUntil: null, nextBillingAt: new Date() } });
  await audit({ actorId, action: "subscription.resumed", entity: "Subscription", entityId: sub.id });
  return updated;
}

/** Upgrade applies immediately (access), price from next billing. Downgrade applies next cycle as well. */
export async function changePlan(subscriptionId: string, planId: string, actorId: string) {
  const [sub, plan] = await Promise.all([db.subscription.findUniqueOrThrow({ where: { id: subscriptionId }, include: { plan: true } }), db.plan.findUniqueOrThrow({ where: { id: planId } })]);
  if (!plan.isActive) throw new UserError("המסלול אינו פעיל");
  if (sub.planId === planId) return sub;
  const updated = await db.subscription.update({ where: { id: sub.id }, data: { planId, priceAtSignup: plan.monthlyPrice } });
  await syncEnrollments(sub.customerId);
  await audit({ actorId, action: plan.accessTier > sub.plan.accessTier ? "subscription.upgraded" : "subscription.downgraded", entity: "Subscription", entityId: sub.id, meta: { from: sub.plan.slug, to: plan.slug } });
  return updated;
}

/**
 * Charge due renewals using the provider token. Each charge creates a Payment with a unique
 * reference and goes through the SAME webhook pipeline, so renewals get identical guarantees.
 */
export async function chargeDueRenewals(now = new Date()) {
  const settings = await getSettings();
  const due = await db.subscription.findMany({ where: { status: { in: ["ACTIVE", "PAST_DUE"] }, nextBillingAt: { lte: now }, cancelAtPeriodEnd: false }, include: { plan: true }, take: 200 });
  let charged = 0;
  for (const sub of due) {
    const provider = getProvider();
    const reference = `PB-R-${sub.id}-${(sub.currentPeriodEnd ?? now).toISOString().slice(0, 10)}-${sub.failedAttempts}`;
    const exists = await db.payment.findUnique({ where: { reference } });
    if (exists) continue; // already attempted this cycle/attempt
    const amount = sub.plan.monthlyPrice;
    const payment = await db.payment.create({ data: { provider: provider.key, reference, amount, vatAmount: splitVat(amount.toString(), settings.vatRate).vat.toString(), customerId: sub.customerId, subscriptionId: sub.id } });
    const res = sub.providerToken ? await provider.chargeToken(sub.providerToken, amount.toString(), reference) : { ok: false, error: "no payment token" };
    await processWebhook(provider.key, {
      eventId: `renewal-${payment.id}`, type: res.ok ? "payment.succeeded" : "payment.failed", reference, providerRef: res.providerRef ?? null,
      amount: amount.toString(), currency: "ILS", occurredAt: new Date(), failureReason: res.error,
    }, { internal: true, reference }, true);
    charged++;
  }
  return charged;
}

/** Expire canceled subscriptions whose paid period ended; un-pause when the pause ends. */
export async function sweepSubscriptions(now = new Date()) {
  const expired = await db.subscription.updateMany({ where: { status: "CANCELED", currentPeriodEnd: { lte: now } }, data: { status: "EXPIRED" } });
  const resumed = await db.subscription.updateMany({ where: { status: "PAUSED", pausedUntil: { lte: now } }, data: { status: "ACTIVE", pausedUntil: null } });
  return { expired: expired.count, resumed: resumed.count };
}

/** Refund request → requires human approval (billing.refunds.approve) before reaching the provider. */
export async function requestRefund(paymentId: string, amount: string, reason: string, actorId: string) {
  const p = await db.payment.findUniqueOrThrow({ where: { id: paymentId } });
  if (p.status !== "SUCCEEDED" && p.status !== "PARTIALLY_REFUNDED") throw new UserError("ניתן להחזיר רק תשלום שבוצע");
  if (Number(amount) <= 0 || Number(amount) > Number(p.amount)) throw new UserError("סכום החזר לא תקין");
  const r = await db.refund.create({ data: { paymentId, amount, reason, requestedBy: actorId } });
  await audit({ actorId, action: "refund.requested", entity: "Refund", entityId: r.id, meta: { amount } });
  await notifyRole(["FOUNDER", "FINANCE_MANAGER"], { title: "בקשת החזר ממתינה לאישור", body: `${amount} ₪`, severity: "WARNING", href: "/dashboard/billing", dedupeKey: `refund:${r.id}` });
  return r;
}

export async function approveRefund(refundId: string, actorId: string) {
  const r = await db.refund.findUniqueOrThrow({ where: { id: refundId }, include: { payment: true } });
  if (r.status !== "REQUESTED") throw new UserError("הבקשה כבר טופלה");
  await db.refund.update({ where: { id: r.id }, data: { status: "APPROVED", approvedBy: actorId } });
  const provider = getProvider(r.payment.provider);
  const res = await provider.refund(r.payment.providerRef ?? r.payment.reference, r.amount.toString());
  await audit({ actorId, action: "refund.approved", entity: "Refund", entityId: r.id, meta: { ok: res.ok } });
  if (!res.ok) throw new UserError(res.error ?? "ההחזר נכשל אצל ספק הסליקה");
  // Provider confirmation goes through the webhook pipeline (sandbox confirms immediately).
  return processWebhook(provider.key, { eventId: `refund-${r.id}`, type: "refund.succeeded", reference: r.payment.reference, providerRef: res.providerRef ?? null, amount: r.amount.toString(), currency: r.payment.currency, occurredAt: new Date() }, { internal: true }, true);
}

/** Reconciliation: payments stuck in PENDING, failed webhook events, and succeeded payments without fulfillment. */
export async function reconcile() {
  const stalePending = await db.payment.findMany({ where: { status: "PENDING", createdAt: { lt: new Date(Date.now() - 24 * 3600000) } }, select: { id: true, reference: true, amount: true, createdAt: true } });
  const failedEvents = await db.paymentEvent.findMany({ where: { status: "FAILED" }, select: { id: true, provider: true, eventId: true, error: true, attempts: true, createdAt: true }, take: 100 });
  const unfulfilled = await db.payment.findMany({ where: { status: "SUCCEEDED", dealId: { not: null }, subscriptionId: null }, select: { id: true, reference: true } });
  return { stalePending, failedEvents, unfulfilled, checkedAt: new Date().toISOString(), runId: randomToken(4) };
}
