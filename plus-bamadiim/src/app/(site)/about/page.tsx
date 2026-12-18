import Link from "next/link";
import { Button } from "@/components/ui/button";
import { PageHero, Section } from "@/components/site/section";

export const metadata = { title: "אודות", description: "פלוס במדים — ליווי כלכלי ומיומנויות דיגיטליות לחיילים בשירות." };

export default function AboutPage() {
  return (
    <>
      <PageHero title="אודות פלוס במדים" subtitle="מתגייסים עם חלומות. משתחררים עם פלוס." />
      <Section title="למה הקמנו את פלוס במדים">
        <div className="max-w-3xl space-y-4 leading-relaxed">
          <p>השירות הצבאי הוא תקופה שבה רבים מקבלים לראשונה הכנסה קבועה — ויחד איתה החלטות כלכליות ראשונות. פלוס במדים נבנתה כדי לתת לחיילות ולחיילים כלים פשוטים לנהל את הכסף, לחסוך למטרות שחשובות להם ולפתח מיומנויות דיגיטליות — כבר במהלך השירות.</p>
          <p>אנחנו משלבים ליווי אישי של מלווה כלכלי, אפליקציה לניהול תקציב ויעדים, ומסלולי למידה מעשיים. המטרה: שביום השחרור תהיה לכם תוכנית, חיסכון וכיוון.</p>
        </div>
      </Section>
      <Section title="העקרונות שלנו" muted>
        <ul className="grid gap-4 md:grid-cols-2">
          {[["שקיפות", "מחיר ברור, בלי אותיות קטנות, וביטול בכל עת בלחיצה."], ["פרטיות", "לא מבקשים מידע צבאי, לא שומרים פרטי אשראי, ונותנים שליטה על המידע."], ["חינוך, לא ייעוץ", "מלמדים התנהלות כלכלית. לא נותנים המלצות השקעה אישיות ולא מבטיחים רווחים."], ["אמת", "לא מפרסמים המלצות או נתוני הצלחה מומצאים."]].map(([t, b]) => <li key={t} className="rounded-2xl border bg-card p-6"><h3 className="font-semibold">{t}</h3><p className="mt-1 text-sm text-muted-foreground">{b}</p></li>)}
        </ul>
      </Section>
      <Section title="המייסד">
        <div className="flex max-w-3xl items-center gap-5 rounded-2xl border bg-card p-6"><div className="grid size-16 shrink-0 place-items-center rounded-full bg-primary font-display text-2xl font-bold text-primary-foreground">א״ס</div><div><h3 className="text-lg font-semibold">אביב סנאנס</h3><p className="text-sm text-muted-foreground">מייסד ומנכ״ל פלוס במדים</p></div></div>
        <p className="mt-6 text-xs text-muted-foreground">פלוס במדים היא חברה פרטית ואינה קשורה לצה״ל או למשרד הביטחון.</p>
        <Button asChild className="mt-6"><Link href="/quiz">בדיקת התאמה בחינם</Link></Button>
      </Section>
    </>
  );
}
