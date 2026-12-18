import "server-only";
import type { GoalMetric, GoalPeriod } from "@prisma/client";
import { db } from "./db";
import { revenueBetween, profitAndLoss, subscriptionStats, salesStats } from "./finance";
import { israelParts, israelMidnight, startOfIsraelDay } from "./time";

export const METRIC_LABELS: Record<GoalMetric, string> = { REVENUE: "הכנסות", PROFIT: "רווח תפעולי", SUBSCRIBERS: "מנויים פעילים", LEADS: "לידים", DEALS: "עסקאות", CONVERSION: "אחוז המרה" };
export const PERIOD_LABELS: Record<GoalPeriod, string> = { DAILY: "יומי", MONTHLY: "חודשי", YEARLY: "שנתי" };

function periodRange(period: GoalPeriod) {
  const now = new Date();
  const p = israelParts(now);
  if (period === "DAILY") return { from: startOfIsraelDay(now), to: now };
  if (period === "YEARLY") return { from: israelMidnight(p.year, 0, 1), to: now };
  return { from: israelMidnight(p.year, p.month, 1), to: now };
}

export async function metricValue(metric: GoalMetric, period: GoalPeriod) {
  const { from, to } = periodRange(period);
  switch (metric) {
    case "REVENUE": return (await revenueBetween(from, to)).gross.toNumber();
    case "PROFIT": return (await profitAndLoss(from, to)).operatingProfit.toNumber();
    case "SUBSCRIBERS": return (await subscriptionStats(from, to)).active;
    case "LEADS": return (await salesStats(from, to)).leads;
    case "DEALS": return (await salesStats(from, to)).deals;
    case "CONVERSION": return (await salesStats(from, to)).conversion;
  }
}

/** Latest goal per (metric, period) company-wide with current progress. */
export async function goalsWithProgress() {
  const goals = await db.goal.findMany({ where: { employeeId: null }, orderBy: { createdAt: "desc" } });
  const seen = new Set<string>();
  const latest = goals.filter((g) => { const k = `${g.metric}-${g.period}`; if (seen.has(k)) return false; seen.add(k); return true; });
  return Promise.all(latest.map(async (g) => {
    const actual = await metricValue(g.metric, g.period);
    const target = Number(g.target);
    return { id: g.id, metric: g.metric, period: g.period, label: `${METRIC_LABELS[g.metric]} (${PERIOD_LABELS[g.period]})`, target, actual, pct: target ? Math.min(150, (actual / target) * 100) : 0 };
  }));
}
