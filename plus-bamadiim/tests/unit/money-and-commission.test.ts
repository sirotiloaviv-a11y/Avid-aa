import { describe, it, expect } from "vitest";
import { splitVat, formatPct, sum, D } from "@/lib/money";
import { calculateCommission, calculateMonthlyBonus } from "@/lib/commission-calc";

describe("VAT", () => {
  it("splits a VAT-inclusive price (18%)", () => {
    const { net, vat } = splitVat(199, 0.18);
    expect(net.plus(vat).toNumber()).toBe(199);
    expect(net.toNumber()).toBeCloseTo(168.64, 2);
  });
  it("sums decimals without float drift", () => {
    expect(sum([0.1, 0.2, 0.3]).toString()).toBe("0.6");
  });
  it("formats percent values", () => {
    expect(formatPct(18)).toContain("18");
  });
});

describe("Commissions", () => {
  it("fixed + percent of NET first payment", () => {
    expect(calculateCommission({ fixedPerDeal: 50, percentOfFirstPayment: 10 }, 100, 1).toNumber()).toBe(60);
  });
  it("uses the highest tier reached this month", () => {
    const rule = { fixedPerDeal: 0, percentOfFirstPayment: 10, tiers: [{ fromDeals: 5, percent: 15 }, { fromDeals: 10, percent: 20 }] };
    expect(calculateCommission(rule, 100, 4).toNumber()).toBe(10);
    expect(calculateCommission(rule, 100, 5).toNumber()).toBe(15);
    expect(calculateCommission(rule, 100, 12).toNumber()).toBe(20);
  });
  it("monthly bonus only when targets are met", () => {
    const rule = { monthlyDealTarget: 10, targetBonusAmount: 500, monthlySalesBonusThreshold: 5000, monthlySalesBonusAmount: 300 };
    expect(calculateMonthlyBonus(rule, 9, 4000).toNumber()).toBe(0);
    expect(calculateMonthlyBonus(rule, 10, 6000).toNumber()).toBe(800);
  });
  it("rounds to agorot", () => {
    expect(D(calculateCommission({ fixedPerDeal: 0, percentOfFirstPayment: 7 }, 168.6441, 1)).decimalPlaces()).toBeLessThanOrEqual(2);
  });
});
