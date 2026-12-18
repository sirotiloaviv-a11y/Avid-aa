"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "../db";
import { requireUser } from "../session";
import { runAction, UserError } from "../actions";
import { audit } from "../audit";
import { approveEligibleCommissions } from "../commissions";

const RuleSchema = z.object({
  name: z.string().trim().min(2).max(80),
  fixedPerDeal: z.coerce.number().min(0).max(10000),
  percentOfFirstPayment: z.coerce.number().min(0).max(100),
  tiers: z.string().max(500).optional(),
  targetBonusAmount: z.coerce.number().min(0).max(100000),
  monthlyDealTarget: z.coerce.number().int().min(0).max(1000),
  monthlySalesBonusThreshold: z.coerce.number().min(0).max(10000000),
  monthlySalesBonusAmount: z.coerce.number().min(0).max(100000),
  eligibilityDays: z.coerce.number().int().min(0).max(120),
  clawbackOnRefund: z.coerce.boolean(),
});

export async function saveCommissionRuleAction(input: Record<string, unknown>) {
  return runAction(async () => {
    const user = await requireUser("commissions.manage");
    const d = RuleSchema.parse(input);
    let tiers: { fromDeals: number; percent: number }[] | undefined;
    if (d.tiers?.trim()) {
      // Format: "10:12, 20:15" → from 10 deals 12%, from 20 deals 15%
      tiers = d.tiers.split(",").map((t) => { const [a, b] = t.split(":").map((x) => Number(x.trim())); if (!Number.isFinite(a) || !Number.isFinite(b) || b > 100) throw new UserError("פורמט מדרגות: 10:12, 20:15"); return { fromDeals: a, percent: b }; });
    }
    await db.$transaction([
      db.commissionRule.updateMany({ where: { isActive: true }, data: { isActive: false } }),
      db.commissionRule.create({ data: { ...d, tiers: tiers ?? [], isActive: true } }),
    ]);
    await audit({ actorId: user.id, action: "commission_rule.updated", entity: "CommissionRule", meta: d });
    revalidatePath("/dashboard/commissions");
  }, "מודל העמלות עודכן (חל על תשלומים חדשים)");
}

export async function approveEligibleAction() {
  return runAction(async () => {
    const user = await requireUser("commissions.manage");
    const n = await approveEligibleCommissions();
    await audit({ actorId: user.id, action: "commission.approve_eligible", entity: "SalesCommission", meta: { n } });
    revalidatePath("/dashboard/commissions");
    return n;
  });
}

export async function markCommissionsPaidAction(ids: string[]) {
  return runAction(async () => {
    const user = await requireUser("commissions.manage");
    const res = await db.salesCommission.updateMany({ where: { id: { in: ids.slice(0, 500) }, status: "APPROVED" }, data: { status: "PAID", paidAt: new Date() } });
    await audit({ actorId: user.id, action: "commission.paid", entity: "SalesCommission", meta: { count: res.count } });
    revalidatePath("/dashboard/commissions");
    return res.count;
  });
}
