import { cache } from "react";
import { db } from "./db";

/** Active plans for the public site. Prices come from the DB (editable by the CEO). */
export const publicPlans = cache(async () => {
  const plans = await db.plan.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } });
  return plans.map((p) => ({ slug: p.slug, name: p.name, tagline: p.tagline ?? "", price: Number(p.monthlyPrice), benefits: p.benefits }));
});
export type PublicPlan = Awaited<ReturnType<typeof publicPlans>>[number];
