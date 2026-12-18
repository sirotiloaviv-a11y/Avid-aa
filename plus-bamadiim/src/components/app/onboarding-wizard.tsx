"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import { ShieldCheck } from "lucide-react";
import { Button } from "../ui/button";
import { Input, Field } from "../ui/input";
import { Progress } from "../ui/misc";
import { Card, CardContent } from "../ui/card";
import { completeOnboardingAction } from "@/lib/actions/customer";
import { cn } from "@/lib/utils";

const GOALS = ["טיול אחרי הצבא", "רכב ראשון", "לימודים", "פתיחת עסק", "קרן חירום", "דירה בעתיד"];
const INTERESTS = ["עריכת וידאו", "עיצוב גרפי", "בניית אתרים", "שיווק דיגיטלי", "AI", "אוטומציות", "מכירות", "צילום"];
const SKILLS = ["עריכת סרטונים", "עיצוב גרפי", "בניית אתרים", "שיווק דיגיטלי", "בניית אוטומציות", "עוד לא יודע/ת"];

function Chips({ options, value, onChange, multi = true, label }: { options: string[]; value: string[]; onChange: (v: string[]) => void; multi?: boolean; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = value.includes(o);
        return <button type="button" key={o} aria-pressed={on} onClick={() => onChange(multi ? (on ? value.filter((x) => x !== o) : [...value, o]) : [o])} className={cn("rounded-full border px-3 py-1.5 text-sm transition", on ? "border-olive-500 bg-olive-500 text-white" : "bg-card hover:bg-accent")}>{o}</button>;
      })}
    </div>
  );
}

export function OnboardingWizard() {
  const [step, setStep] = useState(0);
  const [d, setD] = useState({ goals: [] as string[], monthlyIncome: "", fixedExpenses: "", variableExpenses: "", existingSavings: "", savingTarget: "", targetDate: "", interests: [] as string[], desiredSkill: [] as string[], weeklyHours: "4" });
  const [plan, setPlan] = useState<{ summary: string; steps: string[]; disclaimer: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const set = (k: string, v: unknown) => setD((x) => ({ ...x, [k]: v }));
  const steps = [
    { title: "מה המטרות שלך?", body: <Chips label="מטרות" options={GOALS} value={d.goals} onChange={(v) => set("goals", v)} /> },
    { title: "התמונה הכלכלית", body: (
      <div className="grid gap-3">
        <Field label="הכנסה חודשית (₪)" htmlFor="mi"><Input id="mi" type="number" inputMode="numeric" value={d.monthlyIncome} onChange={(e) => set("monthlyIncome", e.target.value)} /></Field>
        <Field label="הוצאות קבועות (₪)" htmlFor="fe" hint="טלפון, מנויים, תחבורה קבועה"><Input id="fe" type="number" inputMode="numeric" value={d.fixedExpenses} onChange={(e) => set("fixedExpenses", e.target.value)} /></Field>
        <Field label="הוצאות משתנות (₪)" htmlFor="ve" hint="אוכל, בילויים, קניות"><Input id="ve" type="number" inputMode="numeric" value={d.variableExpenses} onChange={(e) => set("variableExpenses", e.target.value)} /></Field>
      </div>) },
    { title: "חיסכון ויעד", body: (
      <div className="grid gap-3">
        <Field label="חיסכון קיים (₪)" htmlFor="es"><Input id="es" type="number" inputMode="numeric" value={d.existingSavings} onChange={(e) => set("existingSavings", e.target.value)} /></Field>
        <Field label="יעד חיסכון (₪)" htmlFor="st"><Input id="st" type="number" inputMode="numeric" value={d.savingTarget} onChange={(e) => set("savingTarget", e.target.value)} /></Field>
        <Field label="תאריך יעד" htmlFor="td"><Input id="td" type="date" value={d.targetDate} onChange={(e) => set("targetDate", e.target.value)} /></Field>
      </div>) },
    { title: "מה מעניין אותך ללמוד?", body: (
      <div className="space-y-4">
        <Chips label="תחומי עניין" options={INTERESTS} value={d.interests} onChange={(v) => set("interests", v)} />
        <div><div className="mb-2 text-sm font-medium">מקצוע דיגיטלי רצוי</div><Chips label="מקצוע רצוי" multi={false} options={SKILLS} value={d.desiredSkill} onChange={(v) => set("desiredSkill", v)} /></div>
        <Field label="זמינות שבועית כללית ללמידה (שעות)" htmlFor="wh"><Input id="wh" type="number" min={0} max={40} value={d.weeklyHours} onChange={(e) => set("weeklyHours", e.target.value)} /></Field>
      </div>) },
  ];
  const submit = () => start(async () => {
    const r = await completeOnboardingAction({ goals: d.goals, monthlyIncome: Number(d.monthlyIncome || 0), fixedExpenses: Number(d.fixedExpenses || 0), variableExpenses: Number(d.variableExpenses || 0), existingSavings: Number(d.existingSavings || 0), savingTarget: Number(d.savingTarget || 0), targetDate: d.targetDate || new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10), interests: d.interests, desiredSkill: d.desiredSkill[0], weeklyHours: Number(d.weeklyHours || 0) });
    if (r.ok && r.data) setPlan(r.data as never); else if (!r.ok) toast.error(r.error);
  });

  if (plan) return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl font-bold">טיוטת התוכנית האישית שלך ✨</h1>
      <Card><CardContent className="space-y-3 p-5">
        <p>{plan.summary}</p>
        <ol className="list-decimal space-y-1.5 pr-5 text-sm">{plan.steps.map((s) => <li key={s}>{s}</li>)}</ol>
        <p className="rounded-xl bg-secondary p-3 text-xs text-muted-foreground">{plan.disclaimer}</p>
      </CardContent></Card>
      <Button className="w-full" size="lg" onClick={() => router.push("/app")}>מעולה, בואו נתחיל</Button>
    </div>
  );

  return (
    <div className="space-y-5">
      <div><div className="mb-2 flex justify-between text-xs text-muted-foreground"><span>שלב {step + 1} מתוך {steps.length}</span></div><Progress value={((step + 1) / steps.length) * 100} label="התקדמות בשאלון" /></div>
      <p className="flex items-start gap-2 rounded-xl bg-olive-500/10 p-3 text-xs"><ShieldCheck className="size-4 shrink-0 text-success" />לא נשאל אותך על פרטי שירות, יחידה, מיקום או לוח פעילות. המידע הכלכלי פרטי ומשמש רק לבניית התוכנית שלך.</p>
      <AnimatePresence mode="wait">
        <motion.section key={step} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }} className="space-y-4">
          <h1 className="font-display text-2xl font-bold">{steps[step].title}</h1>
          {steps[step].body}
        </motion.section>
      </AnimatePresence>
      <div className="flex gap-2">
        {step > 0 && <Button variant="outline" onClick={() => setStep(step - 1)}>הקודם</Button>}
        {step < steps.length - 1 ? <Button className="flex-1" disabled={step === 0 && !d.goals.length} onClick={() => setStep(step + 1)}>הבא</Button> : <Button className="flex-1" variant="success" disabled={pending} onClick={submit}>יצירת תוכנית אישית</Button>}
      </div>
    </div>
  );
}
