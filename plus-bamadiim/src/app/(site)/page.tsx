import Link from "next/link";
import { Wallet, PiggyBank, HeartHandshake, GraduationCap, Trophy, ShieldCheck, ArrowLeft, MessageSquareQuote, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { publicPlans } from "@/lib/public-plans";
import { HERO, HOW_IT_WORKS, FEATURES } from "@/lib/site-content";
import { PlanCards } from "@/components/site/plan-cards";
import { ComparisonTable } from "@/components/site/comparison-table";
import { SavingsCalculator } from "@/components/site/savings-calculator";
import { AppDemo } from "@/components/site/app-demo";
import { FaqList, faqJsonLd } from "@/components/site/faq-list";
import { LeadForm } from "@/components/site/lead-form";
import { Section } from "@/components/site/section";

export const dynamic = "force-dynamic";
const ICONS: Record<string, LucideIcon> = { Wallet, PiggyBank, HeartHandshake, GraduationCap, Trophy, ShieldCheck };

export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const [plans, sp] = await Promise.all([publicPlans(), searchParams]);
  const utm = { source: sp.utm_source?.slice(0, 80), medium: sp.utm_medium?.slice(0, 80), campaign: sp.utm_campaign?.slice(0, 80) };
  const org = { "@context": "https://schema.org", "@type": "Organization", name: "פלוס במדים", slogan: "מתגייסים עם חלומות. משתחררים עם פלוס.", founder: { "@type": "Person", name: "אביב סנאנס" } };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify([org, faqJsonLd()]) }} />
      {/* Hero */}
      <section className="relative overflow-hidden bg-olive-950 text-white">
        <div className="absolute inset-0 bg-grid opacity-30" aria-hidden />
        <div className="absolute -left-32 top-10 size-[28rem] rounded-full bg-olive-500/30 blur-3xl" aria-hidden />
        <div className="absolute -bottom-20 right-0 size-80 rounded-full bg-success/15 blur-3xl" aria-hidden />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 md:grid-cols-[1.2fr_1fr] md:py-24">
          <div className="space-y-6">
            <p className="inline-flex rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-olive-100/80">מתגייסים עם חלומות. משתחררים עם פלוס.</p>
            <h1 className="font-display text-5xl font-extrabold leading-[1.05] md:text-6xl">{HERO.title}</h1>
            <p className="max-w-xl text-lg text-olive-100/80">{HERO.subtitle}</p>
            <div className="flex flex-wrap gap-3">
              <Button asChild size="lg" className="bg-success text-olive-950 hover:bg-success/90"><Link href="/quiz">{HERO.primary}<ArrowLeft className="size-4" /></Link></Button>
              <Button asChild size="lg" variant="outline" className="border-white/30 bg-transparent text-white hover:bg-white/10"><Link href="/plans">{HERO.secondary}</Link></Button>
            </div>
            <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-olive-100/70"><li>✓ בלי מידע צבאי</li><li>✓ ביטול בכל עת</li><li>✓ לא שומרים פרטי אשראי</li></ul>
          </div>
          <div className="hidden md:block"><AppDemo /></div>
        </div>
      </section>

      <Section id="how" eyebrow="איך זה עובד" title="שלושה צעדים לעתיד כלכלי מסודר">
        <ol className="grid gap-4 md:grid-cols-3">
          {HOW_IT_WORKS.map((s, i) => <li key={s.title} className="rounded-2xl border bg-card p-6"><span className="grid size-10 place-items-center rounded-full bg-primary font-display text-lg font-bold text-primary-foreground">{i + 1}</span><h3 className="mt-4 text-lg font-semibold">{s.title}</h3><p className="mt-2 text-sm text-muted-foreground">{s.body}</p></li>)}
        </ol>
      </Section>

      <Section eyebrow="מה מקבלים" title="כל מה שצריך כדי להשתחרר עם פלוס" muted>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => { const I = ICONS[f.icon]; return <div key={f.title} className="rounded-2xl border bg-card p-6"><I className="size-6 text-primary" aria-hidden /><h3 className="mt-3 font-semibold">{f.title}</h3><p className="mt-1 text-sm text-muted-foreground">{f.body}</p></div>; })}
        </div>
      </Section>

      <Section id="calculator" eyebrow="מחשבון חיסכון" title="כמה תוכלו לחסוך עד השחרור?">
        <SavingsCalculator />
      </Section>

      <Section id="plans" eyebrow="מסלולים" title="בוחרים מסלול שמתאים לכם" muted>
        <PlanCards plans={plans} />
        <div className="mt-10"><ComparisonTable plans={plans} /></div>
      </Section>

      <Section eyebrow="האפליקציה" title="הכסף, היעדים והלמידה — במקום אחד">
        <div className="grid items-center gap-10 md:grid-cols-2">
          <ul className="space-y-4">
            {["דשבורד אישי עם יתרה, תקציב והתקדמות", "יעדי חיסכון עם אבני דרך והישגים", "קורסים, תרגילים ותעודות סיום", "צ׳אט ופגישות עם המלווה", "עובדת גם בנייד כאפליקציה (PWA)"].map((t) => <li key={t} className="flex gap-3"><span className="mt-1 size-2 shrink-0 rounded-full bg-success" aria-hidden />{t}</li>)}
          </ul>
          <AppDemo />
        </div>
      </Section>

      <Section eyebrow="הצוות" title="מי אנחנו" muted>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl border bg-card p-6"><div className="grid size-14 place-items-center rounded-full bg-primary font-display text-xl font-bold text-primary-foreground">א״ס</div><h3 className="mt-3 font-semibold">אביב סנאנס</h3><p className="text-sm text-muted-foreground">מייסד ומנכ״ל</p></div>
          <div className="rounded-2xl border bg-card p-6"><HeartHandshake className="size-8 text-primary" /><h3 className="mt-3 font-semibold">מלווים כלכליים</h3><p className="text-sm text-muted-foreground">מלווים אישיים לבניית תקציב, חיסכון והרגלים כלכליים.</p></div>
          <div className="rounded-2xl border bg-card p-6"><GraduationCap className="size-8 text-primary" /><h3 className="mt-3 font-semibold">מדריכים דיגיטליים</h3><p className="text-sm text-muted-foreground">מלווים את הלמידה, נותנים משוב על עבודות ובונים איתכם תיק עבודות.</p></div>
        </div>
        <p className="mt-4 text-sm"><Link href="/about" className="underline">עוד עלינו</Link></p>
      </Section>

      <Section eyebrow="המלצות" title="מה אומרים עלינו">
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed bg-card p-10 text-center">
          <MessageSquareQuote className="size-8 text-muted-foreground" aria-hidden />
          <p className="max-w-lg text-sm text-muted-foreground">כאן יוצגו רק המלצות אמיתיות של לקוחות, באישורם ובשמם. אנחנו לא מפרסמים המלצות או נתוני הצלחה מומצאים.</p>
        </div>
      </Section>

      <Section eyebrow="שאלות נפוצות" title="יש שאלות? יש תשובות" muted>
        <FaqList limit={5} />
        <p className="mt-4 text-sm"><Link href="/faq" className="underline">לכל השאלות</Link></p>
      </Section>

      <Section id="lead" eyebrow="מתחילים" title="רוצים לשמוע עוד? השאירו פרטים">
        <div className="mx-auto max-w-lg rounded-2xl border bg-card p-6 shadow-sm"><LeadForm utm={utm} /></div>
      </Section>
    </>
  );
}
