import { Mail, Clock } from "lucide-react";
import { LeadForm } from "@/components/site/lead-form";
import { PageHero, Section } from "@/components/site/section";

export const metadata = { title: "צור קשר", description: "השאירו פרטים ונחזור אליכם." };

export default async function ContactPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const utm = { source: sp.utm_source?.slice(0, 80), medium: sp.utm_medium?.slice(0, 80), campaign: sp.utm_campaign?.slice(0, 80) };
  return (
    <>
      <PageHero title="צור קשר" subtitle="השאירו פרטים ונציג/ה יחזרו אליכם. לקוחות קיימים — הכי מהיר דרך הצ׳אט באפליקציה." />
      <Section title="נשמח לשמוע מכם">
        <div className="grid gap-8 md:grid-cols-[1.2fr_1fr]">
          <div className="rounded-2xl border bg-card p-6 shadow-sm"><LeadForm utm={utm} /></div>
          <aside className="space-y-4 text-sm">
            <div className="flex gap-3 rounded-2xl border bg-card p-5"><Clock className="size-5 shrink-0 text-primary" /><div><b>שעות פעילות</b><p className="text-muted-foreground">א׳–ה׳, 09:00–20:00</p></div></div>
            <div className="flex gap-3 rounded-2xl border bg-card p-5"><Mail className="size-5 shrink-0 text-primary" /><div><b>לקוחות קיימים</b><p className="text-muted-foreground">פניות שירות, חיובים וביטולים — דרך האפליקציה (פרופיל ← פנייה חדשה).</p></div></div>
            <p className="text-xs text-muted-foreground">לעולם לא נבקש פרטי אשראי בטלפון או בצ׳אט, ולא נבקש מידע צבאי.</p>
          </aside>
        </div>
      </Section>
    </>
  );
}
