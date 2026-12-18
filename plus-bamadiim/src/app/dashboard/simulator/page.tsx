import { requirePage } from "@/lib/session";
import { db } from "@/lib/db";
import { subscriptionStats } from "@/lib/finance";
import { resolveRange } from "@/lib/time";
import { getSettings } from "@/lib/settings";
import { PageHeader } from "@/components/dash/page-header";
import { Simulator } from "@/components/simulator/simulator";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "סימולטור עסקי" };

export default async function SimulatorPage() {
  await requirePage("company.simulator");
  const r = resolveRange("month");
  const [subs, settings, saved] = await Promise.all([subscriptionStats(r.from, r.to), getSettings(), db.businessForecast.findMany({ orderBy: { createdAt: "desc" }, take: 8 })]);
  return (
    <div className="space-y-6">
      <PageHeader title="סימולטור עסקי" description="תחזית בלבד — מבוססת על הנחות שאתה מזין. אינה הבטחה לתוצאות." />
      <Simulator current={{ subscribers: subs.active, arpu: Math.round(subs.arpu.toNumber()), churn: Math.round(subs.churnRate * 10) / 10, vat: settings.vatRate * 100, tax: settings.corporateTaxRate * 100 }}
        saved={saved.map((s) => ({ id: s.id, name: s.name, createdAt: formatDate(s.createdAt), inputs: s.inputs as never }))} />
    </div>
  );
}
