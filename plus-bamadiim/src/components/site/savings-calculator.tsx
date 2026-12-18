"use client";
import { useState } from "react";
import { PiggyBank } from "lucide-react";

const fmt = (n: number) => `₪${Math.round(n).toLocaleString("he-IL")}`;

/** Simple savings calculator: monthly amount × months. No returns assumed, no investment advice. */
export function SavingsCalculator() {
  const [monthly, setMonthly] = useState(500);
  const [months, setMonths] = useState(18);
  const total = monthly * months;
  const goals = [["טיסה ותרמיל לטיול הגדול", 15000], ["קרן חירום ל-3 חודשים", 12000], ["רישיון נהיגה", 7000], ["מחשב נייד לעבודה", 5000]] as const;
  return (
    <div className="grid gap-6 rounded-2xl border bg-card p-6 md:grid-cols-2">
      <div className="space-y-6">
        <div>
          <label htmlFor="calc-m" className="flex justify-between text-sm font-medium">כמה אפשר לחסוך בחודש?<span className="tabular-nums">{fmt(monthly)}</span></label>
          <input id="calc-m" type="range" min={100} max={3000} step={50} value={monthly} onChange={(e) => setMonthly(Number(e.target.value))} className="mt-2 w-full accent-[var(--primary)]" />
        </div>
        <div>
          <label htmlFor="calc-n" className="flex justify-between text-sm font-medium">כמה חודשים עד השחרור?<span className="tabular-nums">{months}</span></label>
          <input id="calc-n" type="range" min={1} max={36} value={months} onChange={(e) => setMonths(Number(e.target.value))} className="mt-2 w-full accent-[var(--primary)]" />
        </div>
        <p className="text-xs text-muted-foreground">חישוב פשוט של סכום החיסכון בלבד, ללא הנחת תשואה. אינו ייעוץ השקעות.</p>
      </div>
      <div className="flex flex-col justify-center rounded-xl bg-olive-950 p-6 text-white" aria-live="polite">
        <div className="flex items-center gap-2 text-sm text-olive-100/70"><PiggyBank className="size-4" />בשחרור יהיו לך</div>
        <div className="font-display text-5xl font-extrabold tabular-nums text-success">{fmt(total)}</div>
        <ul className="mt-4 space-y-1.5 text-sm">
          {goals.map(([g, cost]) => <li key={g} className="flex justify-between gap-2"><span>{g}</span><span className={total >= cost ? "text-success" : "text-olive-100/50"}>{total >= cost ? "✓ אפשרי" : `${Math.min(100, Math.round((total / cost) * 100))}%`}</span></li>)}
        </ul>
        <p className="mt-3 text-[11px] text-olive-100/50">עלויות היעדים להמחשה בלבד.</p>
      </div>
    </div>
  );
}
