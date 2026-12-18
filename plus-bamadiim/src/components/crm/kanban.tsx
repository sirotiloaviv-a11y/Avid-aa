"use client";
import Link from "next/link";
import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import { Phone, CalendarClock } from "lucide-react";
import type { LeadStage } from "@prisma/client";
import { STAGES } from "@/lib/crm";
import { moveLeadAction } from "@/lib/actions/crm";
import { cn, formatDate } from "@/lib/utils";

export interface KanbanLead { id: string; name: string; phone: string; stage: LeadStage; source: string; owner: string | null; plan: string | null; followUp: string | null; overdue: boolean }

/** Drag & drop board. Keyboard / screen-reader users can move a card with the stage selector on each card. */
export function Kanban({ leads }: { leads: KanbanLead[] }) {
  const [pending, start] = useTransition();
  const [items, setOptimistic] = useOptimistic(leads, (state, { id, stage }: { id: string; stage: LeadStage }) => state.map((l) => (l.id === id ? { ...l, stage } : l)));
  const move = (id: string, stage: LeadStage) => start(async () => {
    setOptimistic({ id, stage });
    const r = await moveLeadAction(id, stage);
    if (!r.ok) toast.error(r.error);
  });
  return (
    <div className="flex gap-3 overflow-x-auto pb-4 scrollbar-thin" aria-busy={pending}>
      {STAGES.map((s) => {
        const col = items.filter((l) => l.stage === s.key);
        return (
          <section key={s.key} aria-label={s.label} className="flex w-72 shrink-0 flex-col rounded-2xl border bg-secondary/50"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { const id = e.dataTransfer.getData("text/plain"); if (id) move(id, s.key); }}>
            <header className="flex items-center gap-2 px-3 py-3">
              <span className={cn("size-2.5 rounded-full", s.color)} aria-hidden />
              <h2 className="text-sm font-semibold">{s.label}</h2>
              <span className="mr-auto rounded-full bg-card px-2 text-xs tabular-nums text-muted-foreground">{col.length}</span>
            </header>
            <ul className="flex max-h-[68vh] flex-col gap-2 overflow-y-auto px-2 pb-2 scrollbar-thin">
              {col.slice(0, 60).map((l) => (
                <li key={l.id} draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", l.id)} className="cursor-grab rounded-xl border bg-card p-3 shadow-sm transition-shadow hover:shadow-md active:cursor-grabbing">
                  <Link href={`/dashboard/crm/${l.id}`} className="block font-medium hover:underline">{l.name}</Link>
                  <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground" dir="ltr" style={{ justifyContent: "flex-end" }}>{l.phone}<Phone className="size-3" /></div>
                  <div className="mt-2 flex flex-wrap gap-1 text-[11px]">
                    <span className="rounded-md bg-secondary px-1.5 py-0.5">{l.source}</span>
                    {l.plan && <span className="rounded-md bg-olive-100 px-1.5 py-0.5 text-olive-600 dark:bg-olive-700 dark:text-olive-100">{l.plan}</span>}
                  </div>
                  {l.followUp && <div className={cn("mt-2 flex items-center gap-1 text-[11px]", l.overdue ? "text-danger" : "text-muted-foreground")}><CalendarClock className="size-3" />חזרה: {formatDate(l.followUp)}</div>}
                  <div className="mt-2 flex items-center justify-between gap-2 border-t pt-2">
                    <span className="truncate text-[11px] text-muted-foreground">{l.owner ?? "לא משויך"}</span>
                    <select aria-label={`העברת ${l.name} לשלב`} value={l.stage} onChange={(e) => move(l.id, e.target.value as LeadStage)} className="rounded-md border bg-card px-1 py-0.5 text-[11px]">
                      {STAGES.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
                    </select>
                  </div>
                </li>
              ))}
              {col.length > 60 && <li className="py-2 text-center text-xs text-muted-foreground">ועוד {col.length - 60} — השתמשו בתצוגת טבלה</li>}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
