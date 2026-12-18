/**
 * Business simulator — month-by-month projection. Pure function, used by the CEO simulator UI,
 * the API and the tests. This is a FORECAST, never a promise of results.
 */
export interface ForecastInputs {
  currentSubscribers: number;
  avgPrice: number; // per month incl. VAT
  marketingBudget: number; // per month
  costPerLead: number;
  conversionRate: number; // % of leads that convert
  cac?: number; // if set, overrides CPL/conversion for new-customer math
  churnRate: number; // % per month
  fixedCosts: number; // per month
  serviceCostPerSub: number; // per subscriber per month
  salaries: number; // per month
  commissionPct: number; // % of new-customer first payment
  vatRate: number; // %
  taxRate: number; // corporate %
  initialCapital: number;
  setupCosts: number; // one-off in month 1
  subsPerCoach: number; // service capacity per coach
}

export interface ForecastMonth {
  month: number;
  subscribers: number;
  newSubs: number;
  churned: number;
  revenueGross: number;
  revenueNet: number;
  marketing: number;
  serviceCost: number;
  commissions: number;
  fixed: number;
  operatingProfit: number;
  tax: number;
  netProfit: number;
  cumulativeProfit: number;
  cash: number;
  coachesNeeded: number;
}

export const SCENARIO_MULTIPLIERS = {
  CONSERVATIVE: { conversion: 0.7, churn: 1.3, cpl: 1.25 },
  BASE: { conversion: 1, churn: 1, cpl: 1 },
  OPTIMISTIC: { conversion: 1.25, churn: 0.8, cpl: 0.85 },
} as const;

export type Scenario = keyof typeof SCENARIO_MULTIPLIERS;

export const DEFAULT_FORECAST: ForecastInputs = {
  currentSubscribers: 0,
  avgPrice: 199,
  marketingBudget: 5000,
  costPerLead: 25,
  conversionRate: 12.5,
  cac: 200,
  churnRate: 8,
  fixedCosts: 1500,
  serviceCostPerSub: 60,
  salaries: 0,
  commissionPct: 0,
  vatRate: 18,
  taxRate: 23,
  initialCapital: 60000,
  setupCosts: 12500,
  subsPerCoach: 40,
};

const r2 = (n: number) => Math.round(n * 100) / 100;

export function runForecast(input: ForecastInputs, months: number, scenario: Scenario = "BASE"): ForecastMonth[] {
  const m = SCENARIO_MULTIPLIERS[scenario];
  const churn = Math.min(100, input.churnRate * m.churn) / 100;
  let newPerMonth: number;
  if (input.cac && input.cac > 0) {
    // CAC-based: scenario adjusts effective CAC
    newPerMonth = input.marketingBudget / (input.cac * (m.cpl / m.conversion));
  } else {
    const leads = input.costPerLead > 0 ? input.marketingBudget / (input.costPerLead * m.cpl) : 0;
    newPerMonth = leads * Math.min(100, input.conversionRate * m.conversion) / 100;
  }
  let subs = input.currentSubscribers;
  let cash = input.initialCapital;
  let cumulative = 0;
  const out: ForecastMonth[] = [];
  for (let i = 1; i <= months; i++) {
    const churned = subs * churn;
    subs = Math.max(0, subs - churned + newPerMonth);
    const revenueGross = subs * input.avgPrice;
    const revenueNet = revenueGross / (1 + input.vatRate / 100);
    const serviceCost = subs * input.serviceCostPerSub;
    const commissions = (newPerMonth * input.avgPrice / (1 + input.vatRate / 100)) * input.commissionPct / 100;
    const fixed = input.fixedCosts + input.salaries + (i === 1 ? input.setupCosts : 0);
    const operatingProfit = revenueNet - input.marketingBudget - serviceCost - commissions - fixed;
    const tax = operatingProfit > 0 ? operatingProfit * input.taxRate / 100 : 0;
    const netProfit = operatingProfit - tax;
    cumulative += netProfit;
    cash += netProfit;
    out.push({
      month: i,
      subscribers: Math.round(subs),
      newSubs: r2(newPerMonth),
      churned: r2(churned),
      revenueGross: r2(revenueGross),
      revenueNet: r2(revenueNet),
      marketing: input.marketingBudget,
      serviceCost: r2(serviceCost),
      commissions: r2(commissions),
      fixed: r2(fixed),
      operatingProfit: r2(operatingProfit),
      tax: r2(tax),
      netProfit: r2(netProfit),
      cumulativeProfit: r2(cumulative),
      cash: r2(cash),
      coachesNeeded: Math.ceil(subs / Math.max(1, input.subsPerCoach)),
    });
  }
  return out;
}

/** First month with positive operating profit, or null. */
export function breakEvenMonth(rows: ForecastMonth[]) {
  return rows.find((r) => r.operatingProfit > 0)?.month ?? null;
}

/** Steady-state subscribers = new per month / churn rate. */
export function steadyStateSubscribers(input: ForecastInputs) {
  const newPerMonth = input.cac && input.cac > 0 ? input.marketingBudget / input.cac : (input.marketingBudget / input.costPerLead) * input.conversionRate / 100;
  return input.churnRate > 0 ? newPerMonth / (input.churnRate / 100) : Infinity;
}
