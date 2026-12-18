import { Check, Minus } from "lucide-react";
import { COMPARISON } from "@/lib/site-content";
import type { PublicPlan } from "@/lib/public-plans";

export function ComparisonTable({ plans }: { plans: PublicPlan[] }) {
  const order = ["plus-savings", "plus-income", "plus-premium"];
  const cols = order.map((s) => plans.find((p) => p.slug === s));
  return (
    <div className="overflow-x-auto rounded-2xl border bg-card">
      <table className="w-full min-w-[560px] text-sm">
        <caption className="sr-only">השוואת מסלולים</caption>
        <thead><tr className="border-b"><th scope="col" className="p-4 text-start font-medium text-muted-foreground">מה כלול</th>{cols.map((p, i) => <th key={order[i]} scope="col" className="p-4 text-center"><div className="font-display font-bold">{p?.name ?? "—"}</div>{p && <div className="text-xs font-normal text-muted-foreground">₪{p.price} / חודש</div>}</th>)}</tr></thead>
        <tbody>{COMPARISON.map((row) => (
          <tr key={row.label} className="border-b last:border-0">
            <th scope="row" className="p-4 text-start font-normal">{row.label}</th>
            {row.values.map((v, i) => <td key={i} className="p-4 text-center">{v === true ? <Check className="mx-auto size-5 text-success" aria-label="כלול" /> : v === false ? <Minus className="mx-auto size-5 text-muted-foreground/50" aria-label="לא כלול" /> : <span className="text-xs">{v}</span>}</td>)}
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}
