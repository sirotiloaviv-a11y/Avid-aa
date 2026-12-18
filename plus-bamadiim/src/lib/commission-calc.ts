import Decimal from "decimal.js";
import { D, type MoneyLike } from "./money";

export interface CommissionRuleInput {
  fixedPerDeal: MoneyLike;
  percentOfFirstPayment: MoneyLike;
  tiers?: { fromDeals: number; percent: number }[] | null;
}

/**
 * Commission for one confirmed payment.
 * - fixed amount per deal
 * - plus percentage of the NET (pre-VAT) amount; when tiers are set, the percentage
 *   is taken from the highest tier the rep has reached this month (dealsThisMonth includes this deal).
 */
export function calculateCommission(rule: CommissionRuleInput, netAmount: MoneyLike, dealsThisMonth: number): Decimal {
  let pct = D(rule.percentOfFirstPayment);
  if (rule.tiers && rule.tiers.length) {
    const sorted = [...rule.tiers].sort((a, b) => a.fromDeals - b.fromDeals);
    for (const t of sorted) if (dealsThisMonth >= t.fromDeals) pct = D(t.percent);
  }
  return D(rule.fixedPerDeal).plus(D(netAmount).mul(pct).div(100)).toDecimalPlaces(2);
}

export interface MonthlyBonusInput {
  monthlyDealTarget: number;
  targetBonusAmount: MoneyLike;
  monthlySalesBonusThreshold: MoneyLike;
  monthlySalesBonusAmount: MoneyLike;
}

export function calculateMonthlyBonus(rule: MonthlyBonusInput, deals: number, salesNet: MoneyLike) {
  let bonus = D(0);
  if (rule.monthlyDealTarget > 0 && deals >= rule.monthlyDealTarget) bonus = bonus.plus(D(rule.targetBonusAmount));
  if (D(rule.monthlySalesBonusThreshold).gt(0) && D(salesNet).gte(D(rule.monthlySalesBonusThreshold))) bonus = bonus.plus(D(rule.monthlySalesBonusAmount));
  return bonus.toDecimalPlaces(2);
}
