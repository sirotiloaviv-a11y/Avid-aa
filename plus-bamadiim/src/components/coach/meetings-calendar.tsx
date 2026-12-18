"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Video, Plus, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../ui/card";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Tabs, TabsList, TabsTrigger } from "../ui/misc";
import { useAct } from "../dash/use-act";
import { saveAvailabilityAction, cancelMeetingAction } from "@/lib/actions/coaching";
import { cn, TZ } from "@/lib/utils";

type M = { id: string; customerId: string; title: string; who: string; coach: string; startsAt: string; endsAt: string; status: string; videoUrl: string | null };
type View = "day" | "week" | "month";
const DAYS = ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ש׳"];
const key = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const hm = (iso: string) => new Intl.DateTimeFormat("he-IL", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
const STATUS: Record<string, string> = { SCHEDULED: "bg-success/15 border-success/40", RESCHEDULED: "bg-warning/15 border-warning/40", CANCELED: "bg-muted line-through opacity-60", COMPLETED: "bg-secondary", NO_SHOW: "bg-danger/10 border-danger/30" };

function addDays(d: Date, n: number) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }

export function MeetingsCalendar({ meetings, availability, canEditAvailability, showCoach }: { meetings: M[]; availability: { weekday: number; startMin: number; endMin: number }[]; canEditAvailability: boolean; showCoach: boolean }) {
  const [view, setView] = useState<View>("week");
  const [anchor, setAnchor] = useState(() => new Date());
  const [pending, act] = useAct();
  const byDay = useMemo(() => { const m = new Map<string, M[]>(); for (const x of meetings) { const k = key(new Date(x.startsAt)); m.set(k, [...(m.get(k) ?? []), x]); } return m; }, [meetings]);

  const days: Date[] = useMemo(() => {
    if (view === "day") return [anchor];
    if (view === "week") { const s = addDays(anchor, -anchor.getDay()); return Array.from({ length: 7 }, (_, i) => addDays(s, i)); }
    const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
    const s = addDays(first, -first.getDay());
    return Array.from({ length: 42 }, (_, i) => addDays(s, i));
  }, [view, anchor]);
  const step = (dir: number) => setAnchor((a) => view === "month" ? new Date(a.getFullYear(), a.getMonth() + dir, 1) : addDays(a, dir * (view === "week" ? 7 : 1)));
  const title = new Intl.DateTimeFormat("he-IL", { timeZone: TZ, month: "long", year: "numeric", ...(view === "day" ? { day: "numeric", weekday: "long" } : {}) }).format(anchor);
  const today = key(new Date());

  const Item = ({ m }: { m: M }) => (
    <div className={cn("group rounded-lg border p-1.5 text-xs", STATUS[m.status])}>
      <div className="flex items-center gap-1"><span className="font-semibold tabular-nums">{hm(m.startsAt)}</span><Link href={`/dashboard/coach/clients/${m.customerId}`} className="truncate hover:underline">{m.who}</Link></div>
      {showCoach && <div className="text-[10px] text-muted-foreground">מלווה: {m.coach}</div>}
      {view !== "month" && (m.status === "SCHEDULED" || m.status === "RESCHEDULED") && new Date(m.startsAt) > new Date() && (
        <div className="mt-1 flex gap-1">
          {m.videoUrl && <a href={m.videoUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-success"><Video className="size-3" />קישור</a>}
          <button className="text-danger opacity-70 hover:opacity-100" disabled={pending} onClick={() => act(() => cancelMeetingAction(m.id))}>ביטול</button>
        </div>
      )}
    </div>
  );

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Button size="icon" variant="outline" aria-label="הקודם" onClick={() => step(-1)}><ChevronRight className="size-4" /></Button>
            <Button size="sm" variant="outline" onClick={() => setAnchor(new Date())}>היום</Button>
            <Button size="icon" variant="outline" aria-label="הבא" onClick={() => step(1)}><ChevronLeft className="size-4" /></Button>
            <CardTitle className="mr-2 text-lg">{title}</CardTitle>
          </div>
          <Tabs value={view} onValueChange={(v) => setView(v as View)}><TabsList><TabsTrigger value="day">יום</TabsTrigger><TabsTrigger value="week">שבוע</TabsTrigger><TabsTrigger value="month">חודש</TabsTrigger></TabsList></Tabs>
        </CardHeader>
        <CardContent>
          <div className={cn("grid gap-1.5", view === "day" ? "grid-cols-1" : "grid-cols-7")}>
            {view !== "day" && DAYS.map((d) => <div key={d} className="text-center text-xs font-medium text-muted-foreground">{d}</div>)}
            {days.map((d) => {
              const k = key(d);
              const list = byDay.get(k) ?? [];
              const out = view === "month" && d.getMonth() !== anchor.getMonth();
              return (
                <div key={k} className={cn("rounded-xl border p-1.5", view === "month" ? "min-h-24" : "min-h-64", out && "opacity-40", k === today && "border-success ring-1 ring-success/40")}>
                  <div className="mb-1 text-xs font-semibold tabular-nums">{d.getDate()}</div>
                  <div className="space-y-1">{(view === "month" ? list.slice(0, 3) : list).map((m) => <Item key={m.id} m={m} />)}{view === "month" && list.length > 3 && <button className="text-[10px] text-muted-foreground" onClick={() => { setAnchor(d); setView("day"); }}>+{list.length - 3} נוספות</button>}</div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
      {canEditAvailability && <AvailabilityEditor initial={availability} />}
    </div>
  );
}

function toHM(min: number) { return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`; }
function fromHM(s: string) { const [h, m] = s.split(":").map(Number); return h * 60 + (m || 0); }

function AvailabilityEditor({ initial }: { initial: { weekday: number; startMin: number; endMin: number }[] }) {
  const [slots, setSlots] = useState(initial);
  const [pending, act] = useAct();
  return (
    <Card>
      <CardHeader><CardTitle>הזמינות השבועית שלי</CardTitle><CardDescription>לקוחות יכולים לקבוע פגישות רק בחלונות אלו</CardDescription></CardHeader>
      <CardContent className="space-y-2">
        {slots.map((s, i) => (
          <div key={i} className="flex items-center gap-1.5">
            <select aria-label="יום" value={s.weekday} onChange={(e) => setSlots(slots.map((x, j) => j === i ? { ...x, weekday: Number(e.target.value) } : x))} className="h-9 rounded-lg border bg-background px-1 text-sm">{DAYS.map((d, n) => <option key={n} value={n}>{d}</option>)}</select>
            <input aria-label="משעה" type="time" value={toHM(s.startMin)} onChange={(e) => setSlots(slots.map((x, j) => j === i ? { ...x, startMin: fromHM(e.target.value) } : x))} className="h-9 rounded-lg border bg-background px-1 text-sm" />
            <span>–</span>
            <input aria-label="עד שעה" type="time" value={toHM(s.endMin)} onChange={(e) => setSlots(slots.map((x, j) => j === i ? { ...x, endMin: fromHM(e.target.value) } : x))} className="h-9 rounded-lg border bg-background px-1 text-sm" />
            <Button size="icon" variant="ghost" aria-label="הסרה" onClick={() => setSlots(slots.filter((_, j) => j !== i))}><Trash2 className="size-4" /></Button>
          </div>
        ))}
        <div className="flex gap-2 pt-2"><Button size="sm" variant="ghost" onClick={() => setSlots([...slots, { weekday: 0, startMin: 540, endMin: 720 }])}><Plus className="size-4" />חלון</Button><Button size="sm" disabled={pending} onClick={() => act(() => saveAvailabilityAction(slots))}>שמירה</Button></div>
        <Badge variant="muted">פגישה = 45 דקות</Badge>
      </CardContent>
    </Card>
  );
}
