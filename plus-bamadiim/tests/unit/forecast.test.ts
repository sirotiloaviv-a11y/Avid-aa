import { describe, it, expect } from "vitest";
import { runForecast, DEFAULT_FORECAST, breakEvenMonth } from "@/lib/forecast";

describe("Business simulator (forecast)", () => {
  it("uses the specified defaults", () => {
    expect(DEFAULT_FORECAST).toMatchObject({ initialCapital: 60000, avgPrice: 199, marketingBudget: 5000, cac: 200, churnRate: 8, serviceCostPerSub: 60, fixedCosts: 1500, setupCosts: 12500 });
  });
  it.each([3, 6, 12, 24, 60])("produces %i monthly rows", (n) => {
    expect(runForecast(DEFAULT_FORECAST, n)).toHaveLength(n);
  });
  it("CAC 200 with 5,000 marketing → 25 new subscribers per month (base)", () => {
    expect(runForecast(DEFAULT_FORECAST, 1)[0].newSubs).toBe(25);
  });
  it("scenarios are ordered conservative ≤ base ≤ optimistic", () => {
    const end = (s: "CONSERVATIVE" | "BASE" | "OPTIMISTIC") => runForecast(DEFAULT_FORECAST, 12, s).at(-1)!;
    expect(end("CONSERVATIVE").subscribers).toBeLessThanOrEqual(end("BASE").subscribers);
    expect(end("BASE").subscribers).toBeLessThanOrEqual(end("OPTIMISTIC").subscribers);
    expect(end("CONSERVATIVE").cumulativeProfit).toBeLessThanOrEqual(end("OPTIMISTIC").cumulativeProfit);
  });
  it("cash starts from initial capital and subtracts setup costs in month 1", () => {
    const [m1] = runForecast(DEFAULT_FORECAST, 1);
    expect(m1.cash).toBeCloseTo(60000 + m1.netProfit, 0);
    expect(m1.operatingProfit).toBeLessThan(0);
  });
  it("subscribers never go negative and churn applies", () => {
    const rows = runForecast({ ...DEFAULT_FORECAST, marketingBudget: 0, currentSubscribers: 100 }, 12);
    expect(rows.every((r) => r.subscribers >= 0)).toBe(true);
    expect(rows.at(-1)!.subscribers).toBeLessThan(100);
  });
  it("break-even month is found or null", () => {
    const m = breakEvenMonth(runForecast(DEFAULT_FORECAST, 60));
    expect(m === null || (m >= 1 && m <= 60)).toBe(true);
  });
});
