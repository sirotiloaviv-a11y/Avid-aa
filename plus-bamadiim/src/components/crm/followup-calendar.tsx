import Link from "next/link";
import { cn } from "@/lib/utils";
import { israelParts } from "@/lib/time";

/** Month calendar of follow-up dates (server component). */
export function FollowupCalendar({ leads }: { leads: { id: string; name: string; followUp: string | null }[] }) {
  const p = israelParts();
  const first = new Date(Date.UTC(p.year, p.month, 1));
  const days = new Date(Date.UTC(p.year, p.month + 1, 0)).getUTCDate();
  const byDay = new Map<number, typeof leads>();
  for (const l of leads) {
    if (!l.followUp) continue;
    const d = israelParts(new Date(l.followUp));
    if (d.year === p.year && d.month === p.month) byDay.set(d.day, [...(byDay.get(d.day) ?? []), l]);
  }
  const cells = [...Array(first.getUTCDay()).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  return (
    <div className="rounded-2xl border bg-card p-4">
      <div className="mb-3 font-semibold">{new Intl.DateTimeFormat("he-IL", { month: "long", year: "numeric" }).format(first)} — מועדי חזרה</div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground">{["א", "ב", "ג", "ד", "ה", "ו", "ש"].map((d) => <div key={d} className="py-1">{d}</div>)}</div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((d, i) => (
          <div key={i} className={cn("min-h-24 rounded-xl border p-1.5 text-start", !d && "border-transparent", d === p.day && "border-olive-500 bg-olive-500/5")}>
            {d && <div className="text-xs font-semibold">{d}</div>}
            {d && (byDay.get(d) ?? []).slice(0, 3).map((l) => <Link key={l.id} href={`/dashboard/crm/${l.id}`} className="mt-0.5 block truncate rounded bg-secondary px-1 text-[11px] hover:bg-accent">{l.name}</Link>)}
            {d && (byDay.get(d)?.length ?? 0) > 3 && <div className="text-[10px] text-muted-foreground">+{(byDay.get(d)?.length ?? 0) - 3}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}
