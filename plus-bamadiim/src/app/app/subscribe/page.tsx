import { redirect } from "next/navigation";
import { requirePage } from "@/lib/session";
import { db } from "@/lib/db";
import { PlanPicker } from "@/components/app/plan-picker";

export const dynamic = "force-dynamic";
export const metadata = { title: "בחירת מסלול" };

export default async function SubscribePage({ searchParams }: { searchParams: Promise<{ plan?: string }> }) {
  const user = await requirePage("self.app");
  if (!user.customerId) redirect("/");
  const active = await db.subscription.findFirst({ where: { customerId: user.customerId, status: { in: ["ACTIVE", "PAST_DUE", "PAUSED"] } } });
  if (active) redirect("/app/profile");
  const { plan } = await searchParams;
  const plans = await db.plan.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } });
  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl font-bold">בוחרים מסלול ומתחילים</h1>
      <p className="text-sm text-muted-foreground">חיוב חודשי, ללא התחייבות. אפשר לבטל בכל רגע מתוך האפליקציה.</p>
      <PlanPicker initial={plan} plans={plans.map((p) => ({ slug: p.slug, name: p.name, tagline: p.tagline, price: Number(p.monthlyPrice), benefits: p.benefits }))} />
    </div>
  );
}
