import type { MetadataRoute } from "next";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.APP_URL ?? "http://localhost:3000";
  const statics = ["", "/plans", "/about", "/faq", "/contact", "/quiz", "/privacy", "/terms", "/cancellation", "/accessibility"];
  const [plans, lps] = await Promise.all([db.plan.findMany({ where: { isActive: true }, select: { slug: true } }), db.landingPage.findMany({ where: { isPublished: true }, select: { slug: true } })]);
  return [...statics, ...plans.map((p) => `/plans/${p.slug}`), ...lps.map((l) => `/lp/${l.slug}`)].map((p) => ({ url: `${base}${p}`, changeFrequency: "weekly" as const, priority: p === "" ? 1 : 0.7 }));
}
