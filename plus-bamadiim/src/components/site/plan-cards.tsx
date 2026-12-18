import Link from "next/link";
import { Check } from "lucide-react";
import { Button } from "../ui/button";
import { cn } from "@/lib/utils";
import { PLAN_FREQUENCY } from "@/lib/site-content";
import type { PublicPlan } from "@/lib/public-plans";

export function PlanCards({ plans }: { plans: PublicPlan[] }) {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {plans.map((p) => {
        const featured = p.slug === "plus-income";
        return (
          <article key={p.slug} className={cn("relative flex flex-col rounded-2xl border bg-card p-6 shadow-sm", featured && "border-primary ring-2 ring-primary/30")}>
            {featured && <span className="absolute -top-3 right-6 rounded-full bg-primary px-3 py-0.5 text-xs font-medium text-primary-foreground">הכי מבוקש</span>}
            <h3 className="font-display text-xl font-bold">{p.name}</h3>
            <p className="mt-1 min-h-10 text-sm text-muted-foreground">{p.tagline}</p>
            <div className="my-4"><span className="font-display text-4xl font-extrabold tabular-nums">₪{p.price}</span><span className="text-sm text-muted-foreground"> / חודש</span></div>
            <p className="mb-3 text-xs text-muted-foreground">כולל מע״מ · {PLAN_FREQUENCY[p.slug] ?? "ליווי אישי"} · ביטול בכל עת</p>
            <ul className="mb-6 flex-1 space-y-2 text-sm">{p.benefits.map((b) => <li key={b} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />{b}</li>)}</ul>
            <div className="grid gap-2">
              <Button asChild variant={featured ? "default" : "outline"}><Link href={`/register?plan=${p.slug}`}>הצטרפות</Link></Button>
              <Button asChild variant="ghost" size="sm"><Link href={`/plans/${p.slug}`}>פרטים נוספים</Link></Button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
