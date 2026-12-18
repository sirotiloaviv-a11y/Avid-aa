import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const base = process.env.APP_URL ?? "http://localhost:3000";
  // Demo/staging environments are never indexed.
  if (process.env.APP_ENV !== "production") return { rules: { userAgent: "*", disallow: "/" } };
  return { rules: { userAgent: "*", allow: "/", disallow: ["/dashboard", "/app", "/api", "/checkout", "/security", "/invite"] }, sitemap: `${base}/sitemap.xml` };
}
