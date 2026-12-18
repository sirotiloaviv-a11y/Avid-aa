import type { Prisma } from "@prisma/client";
import { db } from "../db";
import { D } from "../money";
import { audit } from "../audit";
import { recordActivity, notifyRole } from "../events";
import { fulfillPayment } from "./fulfillment";
import { clawbackCommission } from "../commissions";
import type { NormalizedEvent } from "./providers";

export type WebhookOutcome =
  | { status: "processed"; paymentId: string }
  | { status: "duplicate" }
  | { status: "ignored"; reason: string }
  | { status: "rejected"; reason: string; httpStatus: number }
  | { status: "failed"; reason: string };

/**
 * Process a payment-provider webhook. Guarantees:
 *  1. Signature verified (rejected otherwise, still logged).
 *  2. (provider, eventId) unique → duplicate deliveries are no-ops.
 *  3. Event must match an existing Payment by our reference (association check).
 *  4. Amount and currency must match exactly.
 *  5. Out-of-order events: a late "failed" never overrides a success; a success after refund is ignored.
 *  6. Fulfillment is idempotent and retried by the worker if it fails mid-way.
 */
export async function processWebhook(provider: string, ev: NormalizedEvent, rawPayload: unknown, signatureOk: boolean): Promise<WebhookOutcome> {
  let eventRow;
  try {
    eventRow = await db.paymentEvent.create({
      data: { provider, eventId: ev.eventId, type: ev.type, payload: rawPayload as Prisma.InputJsonValue, signatureOk, occurredAt: ev.occurredAt, attempts: 1 },
    });
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") {
      const existing = await db.paymentEvent.findUnique({ where: { provider_eventId: { provider, eventId: ev.eventId } } });
      // A previously failed event may be retried by the provider: re-run it.
      if (existing && existing.status === "FAILED" && existing.signatureOk) {
        await db.paymentEvent.update({ where: { id: existing.id }, data: { attempts: { increment: 1 } } });
        return applyEvent(existing.id, provider, ev);
      }
      return { status: "duplicate" };
    }
    throw e;
  }
  if (!signatureOk) {
    await db.paymentEvent.update({ where: { id: eventRow.id }, data: { status: "FAILED", error: "invalid signature" } });
    await audit({ actorType: "WEBHOOK", action: "webhook.invalid_signature", entity: "PaymentEvent", entityId: eventRow.id, meta: { provider } });
    return { status: "rejected", reason: "invalid signature", httpStatus: 401 };
  }
  return applyEvent(eventRow.id, provider, ev);
}

async function applyEvent(eventRowId: string, provider: string, ev: NormalizedEvent): Promise<WebhookOutcome> {
  const fail = async (reason: string, status: "FAILED" | "IGNORED" = "FAILED") => {
    await db.paymentEvent.update({ where: { id: eventRowId }, data: { status, error: reason, processedAt: new Date() } });
    return status === "IGNORED" ? ({ status: "ignored", reason } as const) : ({ status: "failed", reason } as const);
  };

  const payment = await db.payment.findUnique({ where: { reference: ev.reference } });
  if (!payment) return fail("unknown reference");
  if (payment.provider !== provider) return fail("provider mismatch");
  await db.paymentEvent.update({ where: { id: eventRowId }, data: { paymentId: payment.id } });

  if (ev.type !== "refund.succeeded") {
    if (!D(ev.amount).eq(D(payment.amount.toString()))) {
      await notifyRole(["FOUNDER", "FINANCE_MANAGER"], { title: "אי התאמת סכום ב-Webhook", body: `תשלום ${payment.reference}`, severity: "CRITICAL", dedupeKey: `amount-mismatch:${eventRowId}` });
      return fail(`amount mismatch: expected ${payment.amount} got ${ev.amount}`);
    }
    if (ev.currency.toUpperCase() !== payment.currency.toUpperCase()) return fail("currency mismatch");
  }

  try {
    if (ev.type === "payment.succeeded") {
      if (payment.status === "REFUNDED" || payment.status === "PARTIALLY_REFUNDED") return fail("success after refund (out of order)", "IGNORED");
      if (payment.status !== "SUCCEEDED") {
        // Conditional update guards against concurrent deliveries.
        await db.payment.updateMany({
          where: { id: payment.id, status: { in: ["PENDING", "FAILED"] } },
          data: { status: "SUCCEEDED", providerRef: ev.providerRef ?? payment.providerRef, paidAt: ev.occurredAt, failureReason: null },
        });
      }
      await fulfillPayment(payment.id, { token: ev.token });
    } else if (ev.type === "payment.failed") {
      if (payment.status === "SUCCEEDED" || payment.status === "REFUNDED") return fail("late failure after success (out of order)", "IGNORED");
      await db.payment.update({ where: { id: payment.id }, data: { status: "FAILED", failureReason: ev.failureReason ?? "declined" } });
      if (payment.subscriptionId) await handleFailedRenewal(payment.subscriptionId);
      await recordActivity("payment.failed", `תשלום נכשל (${ev.failureReason ?? "declined"})`, "WARNING", { paymentId: payment.id });
    } else if (ev.type === "refund.succeeded") {
      await applyRefund(payment.id, ev.amount);
    }
    await db.paymentEvent.update({ where: { id: eventRowId }, data: { status: "PROCESSED", processedAt: new Date(), error: null } });
    await audit({ actorType: "WEBHOOK", action: `webhook.${ev.type}`, entity: "Payment", entityId: payment.id, meta: { provider, eventId: ev.eventId } });
    return { status: "processed", paymentId: payment.id };
  } catch (e) {
    // Leave as FAILED so the provider retry or our retry worker can re-run it safely.
    return fail(`processing error: ${(e as Error).message}`);
  }
}

export async function handleFailedRenewal(subscriptionId: string) {
  const sub = await db.subscription.update({ where: { id: subscriptionId }, data: { failedAttempts: { increment: 1 }, status: "PAST_DUE" } });
  if (sub.failedAttempts >= 3) {
    await db.subscription.update({ where: { id: sub.id }, data: { status: "CANCELED", canceledAt: new Date(), cancelReason: "חיוב נכשל 3 פעמים" } });
    await recordActivity("subscription.canceled", "מנוי בוטל לאחר 3 ניסיונות חיוב שנכשלו", "WARNING", { subscriptionId });
  } else {
    await db.subscription.update({ where: { id: sub.id }, data: { nextBillingAt: new Date(Date.now() + 3 * 86400000) } });
  }
}

/** Apply a provider-confirmed refund: payment status, commission clawback, entitlement update. */
export async function applyRefund(paymentId: string, amount: string) {
  await db.$transaction(async (tx) => {
    const p = await tx.payment.findUniqueOrThrow({ where: { id: paymentId }, include: { refunds: true } });
    const refundedSoFar = p.refunds.filter((r) => r.status === "PROCESSED").reduce((a, r) => a.plus(D(r.amount.toString())), D(0));
    const pending = p.refunds.find((r) => r.status === "APPROVED" && D(r.amount.toString()).eq(D(amount)));
    if (pending) await tx.refund.update({ where: { id: pending.id }, data: { status: "PROCESSED", processedAt: new Date() } });
    else await tx.refund.create({ data: { paymentId, amount, status: "PROCESSED", processedAt: new Date(), requestedBy: "provider" } });
    const total = refundedSoFar.plus(D(amount));
    const full = total.gte(D(p.amount.toString()));
    await tx.payment.update({ where: { id: paymentId }, data: { status: full ? "REFUNDED" : "PARTIALLY_REFUNDED" } });
    await clawbackCommission(tx, paymentId);
    if (full && p.dealId) await tx.deal.update({ where: { id: p.dealId }, data: { status: "REFUNDED" } });
  });
  await recordActivity("refund.processed", `החזר כספי בוצע (${amount} ₪)`, "WARNING", { paymentId });
}
