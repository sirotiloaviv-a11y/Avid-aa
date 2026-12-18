import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "./db";
import { D, splitVat } from "./money";
import { getSettings } from "./settings";
import { israelParts, israelMidnight, startOfIsraelDay } from "./time";
import { notifyRole } from "./events";

const PAID: Prisma.PaymentWhereInput["status"] = { in: ["SUCCEEDED", "PARTIALLY_REFUNDED", "REFUNDED"] };

/** Gross receipts (incl. VAT) minus processed refunds in range. Real data only. */
export async function revenueBetween(from: Date, to: Date) {
  const [paid, refunds] = await Promise.all([
    db.payment.aggregate({ where: { status: PAID, paidAt: { gte: from, lt: to } }, _sum: { amount: true }, _count: true }),
    db.refund.aggregate({ where: { status: "PROCESSED", processedAt: { gte: from, lt: to } }, _sum: { amount: true } }),
  ]);
  const gross = D(paid._sum.amount).minus(D(refunds._sum.amount));
  return { gross, refunds: D(refunds._sum.amount), count: paid._count };
}

export async function expensesBetween(from: Date, to: Date) {
  const rows = await db.expense.groupBy({ by: ["category", "isDirectCost"], where: { kind: "ACTUAL", isActive: true, incurredAt: { gte: from, lt: to } }, _sum: { amount: true, vatAmount: true } });
  let total = D(0), direct = D(0), vat = D(0);
  const byCategory: Record<string, number> = {};
  for (const r of rows) {
    const amt = D(r._sum.amount);
    total = total.plus(amt);
    vat = vat.plus(D(r._sum.vatAmount));
    if (r.isDirectCost) direct = direct.plus(amt);
    byCategory[r.category] = (byCategory[r.category] ?? 0) + amt.toNumber();
  }
  return { total, direct, opex: total.minus(direct), vat, byCategory };
}

/** Profit & loss for a period. Taxes are estimates using configurable rates. */
export async function profitAndLoss(from: Date, to: Date) {
  const s = await getSettings();
  const [rev, exp, commissions] = await Promise.all([
    revenueBetween(from, to),
    expensesBetween(from, to),
    db.salesCommission.aggregate({ where: { status: { in: ["PENDING", "APPROVED", "PAID"] }, createdAt: { gte: from, lt: to } }, _sum: { amount: true } }),
  ]);
  const { net: revenueNet, vat: vatCollected } = splitVat(rev.gross, s.vatRate);
  const directCosts = exp.direct.plus(D(commissions._sum.amount));
  const grossProfit = revenueNet.minus(directCosts);
  const operatingProfit = grossProfit.minus(exp.opex);
  const taxEstimate = operatingProfit.gt(0) ? operatingProfit.mul(s.corporateTaxRate).toDecimalPlaces(2) : D(0);
  return {
    revenueGross: rev.gross, revenueNet, vatCollected, refunds: rev.refunds, paymentsCount: rev.count,
    directCosts, grossProfit, opex: exp.opex, totalExpenses: exp.total.plus(D(commissions._sum.amount)), operatingProfit, taxEstimate,
    netAfterTax: operatingProfit.minus(taxEstimate), expensesByCategory: exp.byCategory,
  };
}

export async function cashBalance() {
  const s = await getSettings();
  const [paid, refunds, expenses, commissionsPaid] = await Promise.all([
    db.payment.aggregate({ where: { status: PAID }, _sum: { amount: true } }),
    db.refund.aggregate({ where: { status: "PROCESSED" }, _sum: { amount: true } }),
    db.expense.aggregate({ where: { kind: "ACTUAL", isActive: true }, _sum: { amount: true } }),
    db.salesCommission.aggregate({ where: { status: "PAID" }, _sum: { amount: true } }),
  ]);
  return D(s.initialCapital).plus(D(paid._sum.amount)).minus(D(refunds._sum.amount)).minus(D(expenses._sum.amount)).minus(D(commissionsPaid._sum.amount));
}

export async function subscriptionStats(from: Date, to: Date) {
  const [active, newSubs, canceled, activeAtStart, mrrRows] = await Promise.all([
    db.subscription.count({ where: { status: { in: ["ACTIVE", "PAST_DUE"] } } }),
    db.subscription.count({ where: { startedAt: { gte: from, lt: to } } }),
    db.subscription.count({ where: { canceledAt: { gte: from, lt: to } } }),
    db.subscription.count({ where: { startedAt: { lt: from }, OR: [{ canceledAt: null }, { canceledAt: { gte: from } }] } }),
    db.subscription.findMany({ where: { status: { in: ["ACTIVE", "PAST_DUE"] } }, select: { plan: { select: { monthlyPrice: true } } } }),
  ]);
  const mrr = mrrRows.reduce((a, r) => a.plus(D(r.plan.monthlyPrice)), D(0));
  const churnRate = activeAtStart > 0 ? (canceled / activeAtStart) * 100 : 0;
  return { active, newSubs, canceled, churnRate, mrr, arr: mrr.mul(12), arpu: active ? mrr.div(active) : D(0) };
}

export async function salesStats(from: Date, to: Date) {
  const [leads, wonDeals, marketingSpend, newCustomers] = await Promise.all([
    db.lead.count({ where: { createdAt: { gte: from, lt: to }, mergedIntoId: null } }),
    db.deal.count({ where: { status: { in: ["WON", "REFUNDED"] }, closedAt: { gte: from, lt: to } } }),
    db.expense.aggregate({ where: { kind: "ACTUAL", category: "PAID_MARKETING", incurredAt: { gte: from, lt: to } }, _sum: { amount: true } }),
    db.subscription.count({ where: { startedAt: { gte: from, lt: to } } }),
  ]);
  const spend = D(marketingSpend._sum.amount);
  return { leads, deals: wonDeals, conversion: leads ? (wonDeals / leads) * 100 : 0, cac: newCustomers ? spend.div(newCustomers) : D(0), cpl: leads ? spend.div(leads) : D(0), marketingSpend: spend };
}

/** The full CEO KPI set for a period. */
export async function ceoKpis(from: Date, to: Date) {
  const now = new Date();
  const p = israelParts(now);
  const today = startOfIsraelDay(now);
  const weekStart = new Date(today.getTime() - p.weekday * 86400000);
  const monthStart = israelMidnight(p.year, p.month, 1);
  const yearStart = israelMidnight(p.year, 0, 1);
  const [rToday, rWeek, rMonth, rYear, pnlRange, pnlMonth, cash, subs, sales, employees, meetingsToday, waiting] = await Promise.all([
    revenueBetween(today, now), revenueBetween(weekStart, now), revenueBetween(monthStart, now), revenueBetween(yearStart, now),
    profitAndLoss(from, to), profitAndLoss(monthStart, now), cashBalance(), subscriptionStats(from, to), salesStats(from, to),
    db.employee.count({ where: { status: "ACTIVE" } }),
    db.meeting.count({ where: { startsAt: { gte: today, lt: new Date(today.getTime() + 86400000) }, status: { in: ["SCHEDULED", "RESCHEDULED"] } } }),
    db.supportTicket.count({ where: { status: { in: ["NEW", "ESCALATED"] } } }),
  ]);
  const monthlyChurn = subs.churnRate / 100;
  const s = await getSettings();
  const arpuNet = splitVat(subs.arpu, s.vatRate).net;
  const ltv = monthlyChurn > 0 ? arpuNet.div(monthlyChurn) : arpuNet.mul(24);
  return {
    revenueToday: rToday.gross, revenueWeek: rWeek.gross, revenueMonth: rMonth.gross, revenueYear: rYear.gross,
    mrr: subs.mrr, arr: subs.arr, monthlyExpenses: pnlMonth.totalExpenses, grossProfit: pnlRange.grossProfit, operatingProfit: pnlRange.operatingProfit,
    netAfterTax: pnlRange.netAfterTax, cash, activeSubs: subs.active, newSubs: subs.newSubs, canceledSubs: subs.canceled, churnRate: subs.churnRate,
    newLeads: sales.leads, deals: sales.deals, conversion: sales.conversion, cac: sales.cac, ltv, arpu: subs.arpu,
    employees, meetingsToday, waitingCustomers: waiting, rangeRevenue: pnlRange.revenueGross,
  };
}

type MonthRow = { month: Date; value: Prisma.Decimal | number | bigint | null };

/** Monthly time series for charts (Israel-time months). */
export async function monthlySeries(months = 6) {
  const p = israelParts();
  const start = israelMidnight(p.year, p.month - (months - 1), 1);
  const [rev, exp, refunds, subsNew, subsCanceled] = await Promise.all([
    db.$queryRaw<MonthRow[]>`SELECT date_trunc('month', "paidAt" AT TIME ZONE 'Asia/Jerusalem') AS month, SUM(amount) AS value FROM "Payment" WHERE status IN ('SUCCEEDED','PARTIALLY_REFUNDED','REFUNDED') AND "paidAt" >= ${start} GROUP BY 1`,
    db.$queryRaw<MonthRow[]>`SELECT date_trunc('month', "incurredAt" AT TIME ZONE 'Asia/Jerusalem') AS month, SUM(amount) AS value FROM "Expense" WHERE kind = 'ACTUAL' AND "isActive" = true AND "incurredAt" >= ${start} GROUP BY 1`,
    db.$queryRaw<MonthRow[]>`SELECT date_trunc('month', "processedAt" AT TIME ZONE 'Asia/Jerusalem') AS month, SUM(amount) AS value FROM "Refund" WHERE status = 'PROCESSED' AND "processedAt" >= ${start} GROUP BY 1`,
    db.$queryRaw<MonthRow[]>`SELECT date_trunc('month', "startedAt" AT TIME ZONE 'Asia/Jerusalem') AS month, COUNT(*) AS value FROM "Subscription" WHERE "startedAt" >= ${start} GROUP BY 1`,
    db.$queryRaw<MonthRow[]>`SELECT date_trunc('month', "canceledAt" AT TIME ZONE 'Asia/Jerusalem') AS month, COUNT(*) AS value FROM "Subscription" WHERE "canceledAt" >= ${start} GROUP BY 1`,
  ]);
  const key = (d: Date) => `${d.getUTCFullYear()}-${d.getUTCMonth()}`;
  const map = (rows: MonthRow[]) => new Map(rows.map((r) => [key(new Date(r.month)), Number(r.value ?? 0)]));
  const [mr, me, mf, mn, mc] = [map(rev), map(exp), map(refunds), map(subsNew), map(subsCanceled)];
  const totalActiveBefore = await db.subscription.count({ where: { startedAt: { lt: start }, OR: [{ canceledAt: null }, { canceledAt: { gte: start } }] } });
  const s = await getSettings();
  let running = totalActiveBefore;
  let cumulative = 0;
  const out = [];
  for (let i = 0; i < months; i++) {
    const d = new Date(Date.UTC(p.year, p.month - (months - 1) + i, 1));
    const k = key(d);
    const revenue = (mr.get(k) ?? 0) - (mf.get(k) ?? 0);
    const expenses = me.get(k) ?? 0;
    const profit = revenue / (1 + s.vatRate) - expenses;
    cumulative += profit;
    const startCount = running;
    running += (mn.get(k) ?? 0) - (mc.get(k) ?? 0);
    out.push({
      label: new Intl.DateTimeFormat("he-IL", { month: "short", year: "2-digit", timeZone: "UTC" }).format(d),
      revenue: Math.round(revenue), expenses: Math.round(expenses), profit: Math.round(profit), cumulative: Math.round(cumulative),
      subscribers: running, newSubs: mn.get(k) ?? 0, canceled: mc.get(k) ?? 0,
      churn: startCount > 0 ? Math.round(((mc.get(k) ?? 0) / startCount) * 1000) / 10 : 0,
    });
  }
  return out;
}

export async function planDistribution() {
  const rows = await db.subscription.groupBy({ by: ["planId"], where: { status: { in: ["ACTIVE", "PAST_DUE"] } }, _count: true });
  const plans = await db.plan.findMany({ select: { id: true, name: true } });
  return plans.map((p) => ({ name: p.name, value: rows.find((r) => r.planId === p.id)?._count ?? 0 }));
}

export async function leadSources(from: Date, to: Date) {
  const rows = await db.lead.groupBy({ by: ["source"], where: { createdAt: { gte: from, lt: to } }, _count: true });
  const won = await db.lead.groupBy({ by: ["source"], where: { createdAt: { gte: from, lt: to }, stage: "WON" }, _count: true });
  return rows.map((r) => ({ source: r.source, leads: r._count, won: won.find((w) => w.source === r.source)?._count ?? 0 })).sort((a, b) => b.leads - a.leads);
}

export async function repPerformance(from: Date, to: Date) {
  const reps = await db.employee.findMany({ where: { user: { role: { key: { in: ["SALES_REP", "SALES_MANAGER"] } } }, status: "ACTIVE" }, include: { user: { select: { firstName: true, lastName: true, avatarUrl: true } } } });
  return Promise.all(
    reps.map(async (r) => {
      const [leads, won, revenue, calls, commission] = await Promise.all([
        db.lead.count({ where: { ownerId: r.id, createdAt: { gte: from, lt: to } } }),
        db.deal.count({ where: { repId: r.id, status: "WON", closedAt: { gte: from, lt: to } } }),
        db.payment.aggregate({ where: { deal: { repId: r.id }, status: PAID, paidAt: { gte: from, lt: to } }, _sum: { amount: true } }),
        db.salesCall.count({ where: { repId: r.id, startedAt: { gte: from, lt: to } } }),
        db.salesCommission.aggregate({ where: { repId: r.id, createdAt: { gte: from, lt: to }, status: { not: "CLAWED_BACK" } }, _sum: { amount: true } }),
      ]);
      return { id: r.id, name: `${r.user.firstName} ${r.user.lastName}`, avatarUrl: r.user.avatarUrl, leads, won, calls, revenue: D(revenue._sum.amount).toNumber(), commission: D(commission._sum.amount).toNumber(), conversion: leads ? (won / leads) * 100 : 0 };
    }),
  ).then((rows) => rows.sort((a, b) => b.revenue - a.revenue));
}

export async function campaignPerformance() {
  const campaigns = await db.marketingCampaign.findMany({ include: { _count: { select: { leads: true } }, expenses: { select: { amount: true } } } });
  return Promise.all(
    campaigns.map(async (c) => {
      const won = await db.lead.count({ where: { campaignId: c.id, stage: "WON" } });
      const revenue = await db.payment.aggregate({ where: { deal: { lead: { campaignId: c.id } }, status: PAID }, _sum: { amount: true } });
      const spend = c.expenses.reduce((a, e) => a + Number(e.amount), 0);
      const rev = D(revenue._sum.amount).toNumber();
      return { id: c.id, name: c.name, source: c.source, budget: Number(c.budget), spend, leads: c._count.leads, won, revenue: rev, cpl: c._count.leads ? spend / c._count.leads : 0, cac: won ? spend / won : 0, roas: spend ? rev / spend : 0, isActive: c.isActive };
    }),
  );
}

/**
 * Business coaching (מתן ניסטור) trigger: when operating profit BEFORE the coaching expense
 * reaches the threshold for two consecutive full months, notify the CEO. Never pays or commits.
 */
export async function checkBusinessCoachingTrigger(now = new Date()) {
  const s = await getSettings();
  const p = israelParts(now);
  const m1 = { from: israelMidnight(p.year, p.month - 2, 1), to: israelMidnight(p.year, p.month - 1, 1) };
  const m2 = { from: israelMidnight(p.year, p.month - 1, 1), to: israelMidnight(p.year, p.month, 1) };
  const [a, b] = await Promise.all([profitAndLoss(m1.from, m1.to), profitAndLoss(m2.from, m2.to)]);
  const coachingSpend = async (r: { from: Date; to: Date }) => D((await db.expense.aggregate({ where: { kind: "ACTUAL", category: "BUSINESS_COACHING", incurredAt: { gte: r.from, lt: r.to } }, _sum: { amount: true } }))._sum.amount);
  const before1 = a.operatingProfit.plus(await coachingSpend(m1));
  const before2 = b.operatingProfit.plus(await coachingSpend(m2));
  const triggered = before1.gte(s.businessCoachingTriggerProfit) && before2.gte(s.businessCoachingTriggerProfit);
  if (triggered) {
    await notifyRole(["FOUNDER"], {
      title: "הצעה: לבחון הפעלת ליווי עסקי (מתן ניסטור)",
      body: `הרווח התפעולי לפני ליווי עבר ${s.businessCoachingTriggerProfit.toLocaleString("he-IL")} ₪ חודשיים ברציפות. ההחלטה בידיך — לא בוצע תשלום או התחייבות.`,
      severity: "INFO", href: "/dashboard/finance/expenses", dedupeKey: `coaching-trigger:${p.year}-${p.month}`,
    });
  }
  return { triggered, months: [before1.toNumber(), before2.toNumber()] };
}

/** Break-even: subscribers needed to cover fixed monthly costs. */
export async function breakEven() {
  const s = await getSettings();
  const p = israelParts();
  const last = { from: israelMidnight(p.year, p.month - 1, 1), to: israelMidnight(p.year, p.month, 1) };
  const [pnl, subs] = await Promise.all([profitAndLoss(last.from, last.to), subscriptionStats(last.from, last.to)]);
  const arpuNet = splitVat(subs.arpu, s.vatRate).net;
  const variablePerSub = subs.active ? pnl.directCosts.div(subs.active) : D(0);
  const contribution = arpuNet.minus(variablePerSub);
  const needed = contribution.gt(0) ? pnl.opex.div(contribution).ceil().toNumber() : null;
  const cash = await cashBalance();
  const burn = pnl.operatingProfit.lt(0) ? pnl.operatingProfit.abs() : D(0);
  return { subscribersNeeded: needed, currentSubscribers: subs.active, contributionPerSub: contribution, runwayMonths: burn.gt(0) ? cash.div(burn).toDecimalPlaces(1).toNumber() : null, cash };
}
