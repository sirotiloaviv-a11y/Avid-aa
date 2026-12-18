/** Savings goal math — pure functions shared by UI, API and tests. */
export const MILESTONES = [50, 75, 90, 100] as const;

export function monthsBetween(from: Date, to: Date) {
  const months = (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth()) + (to.getDate() >= from.getDate() ? 0 : -1);
  return Math.max(0, months);
}

export function goalProgress(current: number, target: number) {
  if (target <= 0) return 100;
  return Math.min(100, Math.max(0, (current / target) * 100));
}

export function requiredMonthly(current: number, target: number, targetDate: Date, now = new Date()) {
  const remaining = Math.max(0, target - current);
  const months = Math.max(1, monthsBetween(now, targetDate));
  return Math.ceil((remaining / months) * 100) / 100;
}

/** Projected completion date at a given monthly saving rate, or null if never. */
export function projectedCompletion(current: number, target: number, monthlySaving: number, now = new Date()) {
  if (current >= target) return now;
  if (monthlySaving <= 0) return null;
  const months = Math.ceil((target - current) / monthlySaving);
  const d = new Date(now);
  d.setMonth(d.getMonth() + months);
  return d;
}

/** Milestones newly crossed (returns those > lastMilestone and <= progress). */
export function newMilestones(progressPct: number, lastMilestone: number) {
  return MILESTONES.filter((m) => m > lastMilestone && progressPct >= m);
}

/** Savings calculator: how much per month to reach `target` by `months`, with optional monthly interest (simple display only). */
export function savingsCalculator(target: number, months: number, startAmount = 0) {
  const remaining = Math.max(0, target - startAmount);
  const perMonth = months > 0 ? remaining / months : remaining;
  return { perMonth: Math.ceil(perMonth), perWeek: Math.ceil(perMonth / 4.33), perDay: Math.ceil(perMonth / 30) };
}
