import "server-only";
import { db } from "./db";
import { D } from "./money";
import { calculateMonthlyBonus } from "./commission-calc";
import { splitVat } from "./money";

/** Personal performance for one rep in a period. */
export async function repDashboard(repId: string, from: Date, to: Date) {
  const [leads, calls, callsDone, won, revenue, accrued, paid, pending, rule] = await Promise.all([
    db.lead.count({ where: { ownerId: repId, createdAt: { gte: from, lt: to } } }),
    db.salesCall.count({ where: { repId, startedAt: { gte: from, lt: to } } }),
    db.salesCall.count({ where: { repId, startedAt: { gte: from, lt: to }, outcome: "COMPLETED" } }),
    db.deal.count({ where: { repId, status: "WON", closedAt: { gte: from, lt: to } } }),
    db.payment.aggregate({ where: { deal: { repId }, status: { in: ["SUCCEEDED", "PARTIALLY_REFUNDED"] }, paidAt: { gte: from, lt: to } }, _sum: { amount: true } }),
    db.salesCommission.aggregate({ where: { repId, status: { in: ["PENDING", "APPROVED", "PAID"] }, createdAt: { gte: from, lt: to } }, _sum: { amount: true } }),
    db.salesCommission.aggregate({ where: { repId, status: "PAID" }, _sum: { amount: true } }),
    db.salesCommission.aggregate({ where: { repId, status: { in: ["PENDING", "APPROVED"] } }, _sum: { amount: true } }),
    db.commissionRule.findFirst({ where: { isActive: true } }),
  ]);
  const salesNet = splitVat(D(revenue._sum.amount)).net;
  const bonus = rule ? calculateMonthlyBonus(rule, won, salesNet) : D(0);
  return { leads, calls, callsDone, won, revenue: D(revenue._sum.amount), accrued: D(accrued._sum.amount), paid: D(paid._sum.amount), unpaid: D(pending._sum.amount), conversion: leads ? (won / leads) * 100 : 0, bonus, target: rule?.monthlyDealTarget ?? 0 };
}
