import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Check } from "lucide-react";
import { publicPlans } from "@/lib/public-plans";
import { PLAN_FREQUENCY } from "@/lib/site-content";
import { Button } from "@/components/ui/button";
import { PageHero, Section } from "@/components/site/section";
import { LeadForm } from "@/components/site/lead-form";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ slug: string }> };

const FOR_WHOM: Record<string, string[]> = {
  "plus-savings": ["רוצים סדר בכסף ותקציב חודשי ברור", "חוסכים למטרה: טיול, רכב, לימודים או קרן חירום", "מעדיפים להתחיל בצעד קטן ופשוט"],
  "plus-income": ["רוצים גם לחסוך וגם לרכוש מיומנות דיגיטלית", "מתכננים הכנסה נוספת אחרי השחרור (או עם היתר עבודה)", "אוהבים ללמוד בקצב אישי עם משוב"],
  "plus-premium": ["רוצים ליווי צמוד ותדיר", "מעוניינים בקורסים מתקדמים כמו אוטומציות ו-AI", "רוצים לסיים עם עבודת גמר ותיק עבודות"],
};

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { slug } = await params;
  const plan = (await publicPlans()).find((p) => p.slug === slug);
  return plan ? { title: plan.name, description: `${plan.tagline} — ₪${plan.price} לחודש, ביטול בכל עת.` } : { title: "מסלול לא נמצא" };
}

export default async function PlanPage({ params }: P) {
  const { slug } = await params;
  const plans = await publicPlans();
  const plan = plans.find((p) => p.slug === slug);
  if (!plan) notFound();
  return (
    <>
      <PageHero title={plan.name} subtitle={plan.tagline} />
      <Section title="מה כלול">
        <div className="grid gap-8 md:grid-cols-[1.3fr_1fr]">
          <div className="space-y-6">
            <ul className="grid gap-3 sm:grid-cols-2">{plan.benefits.map((b) => <li key={b} className="flex gap-2 rounded-xl border bg-card p-4 text-sm"><Check className="size-5 shrink-0 text-success" aria-hidden />{b}</li>)}</ul>
            <div><h3 className="mb-2 font-semibold">מתאים לכם אם…</h3><ul className="list-disc space-y-1 ps-5 text-sm text-muted-foreground">{(FOR_WHOM[plan.slug] ?? []).map((t) => <li key={t}>{t}</li>)}</ul></div>
            <p className="text-xs text-muted-foreground">התכנים חינוכיים ואינם ייעוץ השקעות. עבודה בתשלום במהלך שירות סדיר מחייבת היתר עבודה לפי הנהלים.</p>
          </div>
          <aside className="h-fit space-y-4 rounded-2xl border bg-card p-6 shadow-sm">
            <div><span className="font-display text-4xl font-extrabold">₪{plan.price}</span><span className="text-muted-foreground"> / חודש</span></div>
            <p className="text-xs text-muted-foreground">כולל מע״מ · {PLAN_FREQUENCY[plan.slug]} · ביטול בכל עת</p>
            <Button asChild size="lg" className="w-full"><Link href={`/register?plan=${plan.slug}`}>הצטרפות ל{plan.name}</Link></Button>
            <Button asChild variant="outline" className="w-full"><Link href="/quiz">לא בטוחים? בדיקת התאמה</Link></Button>
            <div className="flex justify-center gap-3 text-xs">{plans.filter((p) => p.slug !== plan.slug).map((p) => <Link key={p.slug} href={`/plans/${p.slug}`} className="underline">{p.name}</Link>)}</div>
          </aside>
        </div>
      </Section>
      <Section title="רוצים לדבר עם נציג?" muted><div className="mx-auto max-w-lg rounded-2xl border bg-card p-6"><LeadForm planSlug={plan.slug} compact /></div></Section>
    </>
  );
}
