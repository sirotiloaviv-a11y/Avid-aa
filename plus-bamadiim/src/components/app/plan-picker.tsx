"use client";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Check, Lock } from "lucide-react";
import { Button } from "../ui/button";
import { startCheckoutAction } from "@/lib/actions/customer";
import { formatILS } from "@/lib/money";
import { cn } from "@/lib/utils";

export function PlanPicker({ plans, initial }: { plans: { slug: string; name: string; tagline: string | null; price: number; benefits: string[] }[]; initial?: string }) {
  const [sel, setSel] = useState(initial && plans.some((p) => p.slug === initial) ? initial : plans[1]?.slug ?? plans[0]?.slug);
  const [pending, start] = useTransition();
  const pay = () => start(async () => {
    const r = await startCheckoutAction(sel!);
    if (r.ok && r.data) window.location.href = r.data as string; else if (!r.ok) toast.error(r.error);
  });
  return (
    <div className="space-y-3">
      <div role="radiogroup" aria-label="מסלולים" className="space-y-3">
        {plans.map((p) => (
          <button key={p.slug} role="radio" aria-checked={sel === p.slug} onClick={() => setSel(p.slug)} className={cn("w-full rounded-2xl border-2 bg-card p-4 text-right transition", sel === p.slug ? "border-success shadow-lg" : "border-transparent")}>
            <div className="flex items-baseline justify-between"><span className="font-display text-lg font-bold">{p.name}</span><span className="text-xl font-bold tabular-nums">{formatILS(p.price)}<span className="text-xs font-normal text-muted-foreground"> / חודש</span></span></div>
            {p.tagline && <p className="text-sm text-muted-foreground">{p.tagline}</p>}
            <ul className="mt-2 space-y-1 text-sm">{p.benefits.map((b) => <li key={b} className="flex gap-2"><Check className="size-4 shrink-0 text-success" />{b}</li>)}</ul>
          </button>
        ))}
      </div>
      <Button size="lg" className="w-full" variant="success" disabled={pending || !sel} onClick={pay}><Lock className="size-4" />למעבר לתשלום מאובטח</Button>
      <p className="text-center text-[11px] text-muted-foreground">התשלום מתבצע בעמוד המאובטח של חברת הסליקה. איננו שומרים פרטי כרטיס אשראי.</p>
    </div>
  );
}
