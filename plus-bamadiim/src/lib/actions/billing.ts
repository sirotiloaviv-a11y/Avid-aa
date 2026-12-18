"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "../db";
import { requireUser } from "../session";
import { runAction, UserError } from "../actions";
import { audit } from "../audit";
import { recordActivity } from "../events";
import { cancelSubscription, pauseSubscription, resumeSubscription, requestRefund, approveRefund, reconcile } from "../billing/subscriptions";
import { processWebhook } from "../billing/webhooks";
import { PROVIDERS } from "../billing/providers";

const PlanInput = z.object({ name: z.string().trim().min(2).max(60), tagline: z.string().trim().max(160).optional(), monthlyPrice: z.coerce.number().positive().max(100000), benefits: z.array(z.string().trim().min(1).max(160)).max(15), isActive: z.boolean() });

/** CEO-editable plans. Price changes are logged; existing subscribers keep their signup price until changed explicitly. */
export async function savePlanAction(id: string, input: z.input<typeof PlanInput>) {
  return runAction(async () => {
    const user = await requireUser("billing.plans.manage");
    const d = PlanInput.parse(input);
    const old = await db.plan.findUniqueOrThrow({ where: { id } });
    await db.plan.update({ where: { id }, data: d });
    if (Number(old.monthlyPrice) !== d.monthlyPrice) {
      await db.planPriceChange.create({ data: { planId: id, oldPrice: old.monthlyPrice, newPrice: d.monthlyPrice, changedBy: user.id } });
      await recordActivity("plan.price", `מחיר ${d.name} עודכן ל-${d.monthlyPrice} ₪`, "INFO");
    }
    await audit({ actorId: user.id, action: "plan.updated", entity: "Plan", entityId: id, meta: { oldPrice: old.monthlyPrice.toString(), newPrice: d.monthlyPrice } });
    revalidatePath("/dashboard/billing");
  }, "המסלול עודכן");
}

export async function createCouponAction(input: { code: string; percentOff?: number; amountOff?: number; maxRedemptions?: number; validUntil?: string; durationMonths?: number }) {
  return runAction(async () => {
    const user = await requireUser("billing.plans.manage");
    const d = z.object({ code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,30}$/, "קוד: אותיות לטיניות/ספרות בלבד"), percentOff: z.number().int().min(1).max(100).optional(), amountOff: z.number().positive().max(10000).optional(), maxRedemptions: z.number().int().positive().optional(), validUntil: z.string().optional(), durationMonths: z.number().int().min(1).max(24).default(1) }).parse(input);
    if (!d.percentOff === !d.amountOff) throw new UserError("יש לבחור הנחה באחוזים או בסכום");
    const c = await db.coupon.create({ data: { ...d, validUntil: d.validUntil ? new Date(d.validUntil) : null } }).catch(() => { throw new UserError("קוד הקופון כבר קיים"); });
    await audit({ actorId: user.id, action: "coupon.created", entity: "Coupon", entityId: c.id });
    revalidatePath("/dashboard/billing");
  }, "הקופון נוצר");
}

export async function toggleCouponAction(id: string, isActive: boolean) {
  return runAction(async () => {
    const user = await requireUser("billing.plans.manage");
    await db.coupon.update({ where: { id }, data: { isActive } });
    await audit({ actorId: user.id, action: isActive ? "coupon.enabled" : "coupon.disabled", entity: "Coupon", entityId: id });
    revalidatePath("/dashboard/billing");
  });
}

export async function staffSubscriptionAction(id: string, op: "cancel" | "pause" | "resume", reason?: string) {
  return runAction(async () => {
    const user = await requireUser("billing.subscriptions.write");
    if (op === "cancel") await cancelSubscription(id, user.id, reason ?? "בוטל ע״י צוות");
    else if (op === "pause") await pauseSubscription(id, user.id, 1);
    else await resumeSubscription(id, user.id);
    revalidatePath("/dashboard/billing");
  }, "המנוי עודכן");
}

export async function requestRefundAction(paymentId: string, amount: string, reason: string) {
  return runAction(async () => {
    const user = await requireUser("billing.refunds.request");
    z.string().trim().min(3, "נא לציין סיבה").parse(reason);
    await requestRefund(paymentId, amount, reason, user.id);
    revalidatePath("/dashboard/billing");
  }, "בקשת ההחזר נשלחה לאישור");
}

export async function decideRefundAction(refundId: string, approve: boolean) {
  return runAction(async () => {
    const user = await requireUser("billing.refunds.approve");
    if (approve) {
      const r = await db.refund.findUniqueOrThrow({ where: { id: refundId } });
      if (r.requestedBy === user.id && user.role !== "FOUNDER") throw new UserError("הפרדת סמכויות: לא ניתן לאשר החזר שביקשת בעצמך");
      await approveRefund(refundId, user.id);
    } else {
      await db.refund.update({ where: { id: refundId }, data: { status: "REJECTED", approvedBy: user.id } });
      await audit({ actorId: user.id, action: "refund.rejected", entity: "Refund", entityId: refundId });
    }
    revalidatePath("/dashboard/billing");
  }, approve ? "ההחזר אושר ובוצע מול ספק הסליקה" : "הבקשה נדחתה");
}

/** Manually re-run a failed, signature-verified webhook event (idempotent). */
export async function retryEventAction(eventRowId: string) {
  return runAction(async () => {
    const user = await requireUser("billing.subscriptions.write");
    const ev = await db.paymentEvent.findUniqueOrThrow({ where: { id: eventRowId } });
    if (!ev.signatureOk) throw new UserError("לא ניתן להריץ מחדש אירוע ללא חתימה תקינה");
    const provider = PROVIDERS[ev.provider];
    if (!provider) throw new UserError("ספק לא מוכר");
    const parsed = provider.parseWebhook(JSON.stringify(ev.payload));
    const r = await processWebhook(ev.provider, parsed, ev.payload, true);
    await audit({ actorId: user.id, action: "webhook.retried", entity: "PaymentEvent", entityId: ev.id, meta: { result: r.status } });
    revalidatePath("/dashboard/billing");
    return r.status;
  });
}

export async function runReconcileAction() {
  return runAction(async () => {
    await requireUser("billing.subscriptions.read");
    const r = await reconcile();
    return { stalePending: r.stalePending.length, failedEvents: r.failedEvents.length, unfulfilled: r.unfulfilled.length, checkedAt: r.checkedAt };
  });
}
