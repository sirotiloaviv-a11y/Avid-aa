"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Button } from "../ui/button";
import { Progress } from "../ui/misc";
import { LeadForm, type Utm } from "./lead-form";
import { cn } from "@/lib/utils";

type Q = { key: string; title: string; multi?: boolean; options: [string, string][] };
const QUESTIONS: Q[] = [
  { key: "goals", title: "מה הכי חשוב לכם עכשיו?", multi: true, options: [["save", "לחסוך למטרה"], ["budget", "לעשות סדר בהוצאות"], ["skill", "ללמוד מיומנות דיגיטלית"], ["income", "להתכונן להכנסה אחרי השחרור"], ["debt", "לצאת ממינוס"]] },
  { key: "budgetState", title: "איך הייתם מתארים את המצב הכלכלי היום?", options: [["minus", "בדרך כלל במינוס"], ["zero", "גומרים את החודש בדיוק"], ["some", "חוסכים קצת, לא באופן קבוע"], ["regular", "חוסכים באופן קבוע"]] },
  { key: "skills", title: "כמה מעניין אתכם ללמוד מיומנות דיגיטלית?", options: [["no", "פחות מעניין כרגע"], ["maybe", "אולי, אם יהיה זמן"], ["yes", "מאוד מעניין"], ["advanced", "רוצה ללמוד לעומק (אוטומציות, AI)"]] },
  { key: "support", title: "כמה ליווי הייתם רוצים?", options: [["light", "פגישה פעם בחודש מספיקה"], ["mid", "פעם בשבועיים"], ["close", "ליווי צמוד, כל שבוע"]] },
  { key: "hours", title: "כמה זמן פנוי יש לכם בשבוע ללמידה?", options: [["1", "עד שעה"], ["3", "1–3 שעות"], ["5", "3–5 שעות"], ["8", "יותר מ-5 שעות"]] },
];

function recommend(a: Record<string, string | string[]>): { slug: string; name: string; why: string } {
  const goals = (a.goals as string[]) ?? [];
  if (a.support === "close" || a.skills === "advanced") return { slug: "plus-premium", name: "פלוס פרימיום", why: "ביקשתם ליווי צמוד או למידה מתקדמת — פרימיום כולל פגישה שבועית וקורסי אוטומציות ו-AI." };
  if (a.skills === "yes" || goals.includes("skill") || goals.includes("income")) return { slug: "plus-income", name: "פלוס בהכנסה", why: "אתם רוצים גם סדר כלכלי וגם מיומנות דיגיטלית — זה בדיוק השילוב של המסלול." };
  return { slug: "plus-savings", name: "פלוס בחיסכון", why: "המיקוד שלכם הוא תקציב וחיסכון — מסלול פשוט עם מלווה אישי ואפליקציה." };
}

export function FitQuiz({ utm }: { utm: Utm }) {
  const [step, setStep] = useState(0);
  const [a, setA] = useState<Record<string, string | string[]>>({});
  const done = step >= QUESTIONS.length;
  const q = QUESTIONS[step];
  const value = q ? a[q.key] : undefined;
  const answered = q ? (q.multi ? ((value as string[]) ?? []).length > 0 : !!value) : true;
  function pick(v: string) {
    if (!q) return;
    if (q.multi) { const cur = (a[q.key] as string[]) ?? []; setA({ ...a, [q.key]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] }); }
    else { setA({ ...a, [q.key]: v }); setTimeout(() => setStep((s) => s + 1), 180); }
  }
  if (done) {
    const r = recommend(a);
    return (
      <div className="space-y-6">
        <div className="rounded-2xl border border-primary/40 bg-primary/5 p-6">
          <p className="text-sm text-muted-foreground">המסלול שנראה הכי מתאים לכם</p>
          <h2 className="mt-1 font-display text-3xl font-extrabold">{r.name}</h2>
          <p className="mt-2 text-sm">{r.why}</p>
          <div className="mt-4 flex flex-wrap gap-2"><Button asChild><Link href={`/register?plan=${r.slug}`}>הצטרפות עכשיו</Link></Button><Button asChild variant="outline"><Link href={`/plans/${r.slug}`}>פרטי המסלול</Link></Button></div>
          <p className="mt-3 text-xs text-muted-foreground">זו המלצה כללית לפי התשובות שלכם, לא התחייבות. נציג/ה ישמחו לעזור לבחור.</p>
        </div>
        <div className="rounded-2xl border bg-card p-6"><h3 className="mb-3 font-semibold">רוצים שנחזור אליכם?</h3><LeadForm utm={utm} planSlug={r.slug} quiz={{ ...a, recommended: r.slug }} cta="שלחו לי את ההתאמה" /></div>
        <button type="button" className="text-sm underline" onClick={() => { setA({}); setStep(0); }}>להתחיל מחדש</button>
      </div>
    );
  }
  return (
    <div className="space-y-6">
      <Progress value={(step / QUESTIONS.length) * 100} label={`שאלה ${step + 1} מתוך ${QUESTIONS.length}`} />
      <fieldset>
        <legend className="mb-4 font-display text-2xl font-bold">{q.title}{q.multi && <span className="ms-2 text-sm font-normal text-muted-foreground">(אפשר לבחור כמה)</span>}</legend>
        <div className="grid gap-2">
          {q.options.map(([v, label]) => {
            const on = q.multi ? ((value as string[]) ?? []).includes(v) : value === v;
            return <button key={v} type="button" role={q.multi ? "checkbox" : "radio"} aria-checked={on} onClick={() => pick(v)} className={cn("rounded-xl border bg-card p-4 text-start transition hover:border-primary", on && "border-primary bg-primary/10 font-medium")}>{label}</button>;
          })}
        </div>
      </fieldset>
      <div className="flex justify-between">
        <Button variant="ghost" disabled={step === 0} onClick={() => setStep(step - 1)}><ArrowRight className="size-4" />הקודם</Button>
        {q.multi && <Button disabled={!answered} onClick={() => setStep(step + 1)}>הבא<ArrowLeft className="size-4" /></Button>}
      </div>
      <p className="text-xs text-muted-foreground">השאלון לא כולל שום מידע צבאי. התשובות נשמרות רק אם תבחרו להשאיר פרטים.</p>
    </div>
  );
}
