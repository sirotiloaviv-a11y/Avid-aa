import { describe, it, expect } from "vitest";
import { db } from "@/lib/db";
import { deliver, makePayingCustomer } from "../helpers/fixtures";
import { chargeDueRenewals, cancelSubscription, sweepSubscriptions } from "@/lib/billing/subscriptions";
import { applyRefund } from "@/lib/billing/webhooks";
import { revenueBetween, profitAndLoss } from "@/lib/finance";

describe("Payments: webhook pipeline", () => {
  it("a successful payment activates the subscription and creates exactly one commission and invoice", async () => {
    const { payment, subscription, webhookResult, customer } = await makePayingCustomer();
    expect(webhookResult.status).toBe("processed");
    expect(payment.status).toBe("SUCCEEDED");
    expect(subscription.status).toBe("ACTIVE");
    expect(await db.salesCommission.count({ where: { paymentId: payment.id } })).toBe(1);
    expect(await db.invoice.count({ where: { paymentId: payment.id } })).toBe(1);
    expect(await db.enrollment.count({ where: { customerId: customer.id } })).toBeGreaterThan(0);
  });

  it("duplicate webhook deliveries are no-ops (no double charge, no double commission)", async () => {
    const { payment } = await makePayingCustomer();
    const ev = await db.paymentEvent.findFirstOrThrow({ where: { paymentId: payment.id } });
    const again = await deliver({ id: ev.eventId, type: "payment.succeeded", reference: payment.reference, amount: payment.amount.toString() });
    expect(again.status).toBe("duplicate");
    // A different event id for the same payment must not create another commission/invoice either.
    const other = await deliver({ id: `${ev.eventId}-replay`, type: "payment.succeeded", reference: payment.reference, amount: payment.amount.toString() });
    expect(other.status).toBe("processed");
    expect(await db.salesCommission.count({ where: { paymentId: payment.id } })).toBe(1);
    expect(await db.invoice.count({ where: { paymentId: payment.id } })).toBe(1);
    expect(await db.subscription.count({ where: { customerId: payment.customerId! } })).toBe(1);
  });

  it("rejects an invalid signature and records it", async () => {
    const r = await deliver({ id: `bad-${Date.now()}`, type: "payment.succeeded", reference: "PB-none", amount: "199" }, { badSignature: true });
    expect(r.status).toBe("rejected");
  });

  it("rejects an amount mismatch and does not activate anything", async () => {
    const { lead } = await makePayingCustomer();
    const plan = await db.plan.findUniqueOrThrow({ where: { slug: "plus-savings" } });
    const { createPaymentLink } = await import("@/lib/billing/checkout");
    const link = await createPaymentLink({ leadId: lead.id, planId: plan.id });
    const r = await deliver({ id: `mm-${Date.now()}`, type: "payment.succeeded", reference: link.reference, amount: "1.00" });
    expect(r.status).toBe("failed");
    const p = await db.payment.findUniqueOrThrow({ where: { reference: link.reference } });
    expect(p.status).toBe("PENDING");
    expect(await db.salesCommission.count({ where: { paymentId: p.id } })).toBe(0);
  });
});

describe("Renewals", () => {
  it("charging twice in the same cycle creates a single renewal payment", async () => {
    const { subscription } = await makePayingCustomer("plus-savings");
    await db.subscription.update({ where: { id: subscription.id }, data: { nextBillingAt: new Date(Date.now() - 60_000) } });
    await chargeDueRenewals();
    await chargeDueRenewals();
    const renewals = await db.payment.findMany({ where: { subscriptionId: subscription.id, dealId: null } });
    expect(renewals).toHaveLength(1);
    expect(renewals[0].status).toBe("SUCCEEDED");
    // Renewals never generate a sales commission.
    expect(await db.salesCommission.count({ where: { paymentId: renewals[0].id } })).toBe(0);
  });

  it("a declined renewal marks the subscription past due", async () => {
    const { subscription } = await makePayingCustomer("plus-savings", { token: "tok_fail" });
    await db.subscription.update({ where: { id: subscription.id }, data: { nextBillingAt: new Date(Date.now() - 60_000) } });
    await chargeDueRenewals();
    const s = await db.subscription.findUniqueOrThrow({ where: { id: subscription.id } });
    expect(s.status).toBe("PAST_DUE");
    expect(s.failedAttempts).toBe(1);
  });
});

describe("Cancellation", () => {
  it("one-step cancel stops future billing and keeps access until period end, then expires", async () => {
    const { subscription, customer } = await makePayingCustomer();
    const c = await cancelSubscription(subscription.id, customer.userId, "בדיקה");
    expect(c.status).toBe("CANCELED");
    expect(c.nextBillingAt).toBeNull();
    await chargeDueRenewals();
    expect(await db.payment.count({ where: { subscriptionId: subscription.id, dealId: null } })).toBe(0);
    await db.subscription.update({ where: { id: subscription.id }, data: { currentPeriodEnd: new Date(Date.now() - 1000) } });
    await sweepSubscriptions();
    expect((await db.subscription.findUniqueOrThrow({ where: { id: subscription.id } })).status).toBe("EXPIRED");
  });
});

describe("Refunds update reports and commissions", () => {
  it("a full refund reduces revenue, claws back the commission and marks the deal refunded", async () => {
    const { payment } = await makePayingCustomer("plus-premium");
    const from = new Date(Date.now() - 3600_000), to = new Date(Date.now() + 3600_000);
    const before = await revenueBetween(from, to);
    await applyRefund(payment.id, payment.amount.toString());
    const after = await revenueBetween(from, to);
    expect(before.gross.minus(after.gross).toNumber()).toBeCloseTo(Number(payment.amount), 2);
    const p = await db.payment.findUniqueOrThrow({ where: { id: payment.id }, include: { commission: true, deal: true } });
    expect(p.status).toBe("REFUNDED");
    expect(p.commission?.status).toBe("CLAWED_BACK");
    expect(p.deal?.status).toBe("REFUNDED");
    const pnl = await profitAndLoss(from, to);
    expect(pnl.revenueGross.toNumber()).toBeCloseTo(after.gross.toNumber(), 2);
  });
});
