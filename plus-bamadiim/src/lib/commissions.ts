import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { calculateCommission } from "./commission-calc";
import { splitVat } from "./money";
import { getSettings } from "./settings";
import { israelParts, israelMidnight } from "./time";

type Tx = Prisma.TransactionClient;

/**
 * Record a commission for a CONFIRMED payment. Idempotent: SalesCommission.paymentId is unique,
 * so retries / duplicate webhooks can never create a second commission.
 */
export async function recordCommissionForPayment(tx: Tx, paymentId: string) {
  const payment = await tx.payment.findUnique({ where: { id: paymentId }, include: { deal: true, commission: true } });
  if (!payment || payment.status !== "SUCCEEDED" || !payment.deal?.repId) return null;
  if (payment.commission) return payment.commission; // already recorded
  // Commission only on the deal's FIRST successful payment (not on renewals).
  const earlier = await tx.payment.count({ where: { dealId: payment.dealId, status: "SUCCEEDED", id: { not: payment.id }, paidAt: { lt: payment.paidAt ?? new Date() } } });
  if (earlier > 0) return null;
  const rule = await tx.commissionRule.findFirst({ where: { isActive: true }, orderBy: { updatedAt: "desc" } });
  if (!rule) return null;
  const settings = await getSettings();
  const { net } = splitVat(payment.amount.toString(), settings.vatRate);
  const p = israelParts(payment.paidAt ?? new Date());
  const monthStart = israelMidnight(p.year, p.month, 1);
  const dealsThisMonth = (await tx.deal.count({ where: { repId: payment.deal.repId, status: "WON", closedAt: { gte: monthStart } } })) || 1;
  const amount = calculateCommission({ fixedPerDeal: rule.fixedPerDeal, percentOfFirstPayment: rule.percentOfFirstPayment, tiers: rule.tiers as never }, net, dealsThisMonth);
  if (amount.lte(0)) return null;
  try {
    return await tx.salesCommission.create({
      data: {
        repId: payment.deal.repId,
        dealId: payment.deal.id,
        paymentId: payment.id,
        amount: amount.toString(),
        eligibleAt: new Date((payment.paidAt ?? new Date()).getTime() + rule.eligibilityDays * 86400000),
      },
    });
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") return tx.salesCommission.findUnique({ where: { paymentId: payment.id } });
    throw e;
  }
}

/** Claw back (or cancel) commission when the payment is refunded, per the active rule. */
export async function clawbackCommission(tx: Tx, paymentId: string) {
  const rule = await tx.commissionRule.findFirst({ where: { isActive: true } });
  if (rule && !rule.clawbackOnRefund) return null;
  const c = await tx.salesCommission.findUnique({ where: { paymentId } });
  if (!c || c.status === "CLAWED_BACK") return c;
  return tx.salesCommission.update({ where: { id: c.id }, data: { status: "CLAWED_BACK", note: "בוטלה עקב החזר כספי" } });
}

/** Move PENDING commissions whose eligibility window passed (and payment not refunded) to APPROVED. */
export async function approveEligibleCommissions(now = new Date()) {
  const res = await db.salesCommission.updateMany({
    where: { status: "PENDING", eligibleAt: { lte: now }, payment: { status: "SUCCEEDED" } },
    data: { status: "APPROVED" },
  });
  return res.count;
}
