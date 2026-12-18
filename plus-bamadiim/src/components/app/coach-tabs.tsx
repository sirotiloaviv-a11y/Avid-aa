"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CalendarDays, Video, X, RefreshCw } from "lucide-react";
import { ChatPanel, type ConversationSummary } from "../chat/chat-panel";
import { Tabs, TabsList, TabsTrigger, TabsContent, Avatar } from "../ui/misc";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { bookMyMeetingAction, cancelMeetingAction, rescheduleMeetingAction } from "@/lib/actions/coaching";
import { formatDate, formatTime, TZ } from "@/lib/utils";

type Meeting = { id: string; startsAt: string; endsAt: string; status: string; title: string; videoUrl: string | null; summary: string | null };
const ST: Record<string, { label: string; v: "success" | "muted" | "warning" | "danger" }> = { SCHEDULED: { label: "מתוכננת", v: "success" }, RESCHEDULED: { label: "הוזזה", v: "warning" }, CANCELED: { label: "בוטלה", v: "danger" }, COMPLETED: { label: "התקיימה", v: "muted" }, NO_SHOW: { label: "לא התקיימה", v: "muted" } };

function SlotPicker({ slots, onPick, busy }: { slots: { start: string }[]; onPick: (iso: string) => void; busy: boolean }) {
  const days = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const s of slots) { const k = new Intl.DateTimeFormat("he-IL", { timeZone: TZ, weekday: "short", day: "numeric", month: "numeric" }).format(new Date(s.start)); m.set(k, [...(m.get(k) ?? []), s.start]); }
    return [...m.entries()];
  }, [slots]);
  const [day, setDay] = useState(0);
  if (!days.length) return <p className="text-sm text-muted-foreground">אין כרגע מועדים פנויים בשבועיים הקרובים. אפשר לכתוב למלווה בצ׳אט.</p>;
  return (
    <div className="space-y-3">
      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="בחירת יום">
        {days.map(([d], i) => <button key={d} role="tab" aria-selected={i === day} onClick={() => setDay(i)} className={`shrink-0 rounded-xl border px-3 py-2 text-sm ${i === day ? "border-olive-500 bg-olive-500 text-white" : "bg-card"}`}>{d}</button>)}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {days[day]?.[1].map((iso) => <Button key={iso} variant="outline" size="sm" disabled={busy} onClick={() => onPick(iso)}>{formatTime(iso)}</Button>)}
      </div>
      <p className="text-[11px] text-muted-foreground">כל השעות לפי שעון ישראל · פגישה של 45 דקות</p>
    </div>
  );
}

export function CoachTabs({ meId, coach, conversations, meetings, slots, plan }: { meId: string; coach: { name: string; first: string; last: string; avatar: string | null; title: string } | null; conversations: ConversationSummary[]; meetings: Meeting[]; slots: { start: string; end: string }[]; plan: { summary: string; steps: string[] } | null }) {
  const [pending, start] = useTransition();
  const [moving, setMoving] = useState<string | null>(null);
  const router = useRouter();
  const now = Date.now();
  const upcoming = meetings.filter((m) => new Date(m.startsAt).getTime() > now && (m.status === "SCHEDULED" || m.status === "RESCHEDULED"));
  const past = meetings.filter((m) => !upcoming.includes(m)).reverse();
  const run = (p: Promise<{ ok: boolean; error?: string; message?: string }>) => start(async () => { const r = await p; if (r.ok) { toast.success(r.message ?? "בוצע"); setMoving(null); router.refresh(); } else toast.error(r.error); });

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        {coach ? <><Avatar src={coach.avatar} first={coach.first} last={coach.last} className="size-12" /><div><h1 className="font-display text-xl font-bold">{coach.name}</h1><p className="text-xs text-muted-foreground">{coach.title}</p></div></> : <h1 className="font-display text-xl font-bold">המלווה שלי</h1>}
      </div>
      <Tabs defaultValue="chat">
        <TabsList className="w-full"><TabsTrigger value="chat" className="flex-1">צ׳אט</TabsTrigger><TabsTrigger value="meetings" className="flex-1">פגישות</TabsTrigger><TabsTrigger value="plan" className="flex-1">התוכנית</TabsTrigger></TabsList>
        <TabsContent value="chat"><ChatPanel meId={meId} conversations={conversations} compact /></TabsContent>
        <TabsContent value="meetings" className="space-y-4">
          <Card><CardHeader><CardTitle className="flex items-center gap-2 text-base"><CalendarDays className="size-5" />{moving ? "בחירת מועד חדש" : "קביעת פגישה"}</CardTitle></CardHeader>
            <CardContent>{coach ? <SlotPicker slots={slots} busy={pending} onPick={(iso) => run(moving ? rescheduleMeetingAction(moving, iso) : bookMyMeetingAction(iso))} /> : <p className="text-sm text-muted-foreground">המלווה ישובץ לאחר הפעלת המנוי.</p>}
              {moving && <Button variant="ghost" size="sm" className="mt-2" onClick={() => setMoving(null)}>ביטול הזזה</Button>}
            </CardContent></Card>
          <section aria-label="פגישות קרובות" className="space-y-2">
            <h2 className="text-sm font-semibold">פגישות קרובות</h2>
            {upcoming.map((m) => (
              <Card key={m.id}><CardContent className="flex flex-wrap items-center gap-3 p-4">
                <div className="flex-1"><div className="font-medium">{m.title}</div><div className="text-sm text-muted-foreground">{formatDate(m.startsAt)} · {formatTime(m.startsAt)}–{formatTime(m.endsAt)}</div></div>
                <Badge variant={ST[m.status].v}>{ST[m.status].label}</Badge>
                <div className="flex w-full gap-2">
                  {m.videoUrl && <Button asChild size="sm" variant="success"><a href={m.videoUrl} target="_blank" rel="noreferrer"><Video className="size-4" />קישור לפגישה</a></Button>}
                  <Button size="sm" variant="outline" onClick={() => setMoving(m.id)}><RefreshCw className="size-4" />הזזה</Button>
                  <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(cancelMeetingAction(m.id))}><X className="size-4" />ביטול</Button>
                </div>
              </CardContent></Card>
            ))}
            {!upcoming.length && <p className="text-sm text-muted-foreground">אין פגישות קרובות.</p>}
          </section>
          {past.length > 0 && <section className="space-y-2"><h2 className="text-sm font-semibold">היסטוריה</h2>{past.slice(0, 10).map((m) => <div key={m.id} className="rounded-xl border bg-card p-3 text-sm"><div className="flex justify-between"><span>{formatDate(m.startsAt)}</span><Badge variant={ST[m.status].v}>{ST[m.status].label}</Badge></div>{m.summary && <p className="mt-1 text-xs text-muted-foreground">{m.summary}</p>}</div>)}</section>}
        </TabsContent>
        <TabsContent value="plan">
          <Card><CardContent className="space-y-3 p-5">
            {plan ? <><p>{plan.summary}</p><ol className="list-decimal space-y-1.5 pr-5 text-sm">{plan.steps.map((s) => <li key={s}>{s}</li>)}</ol></> : <p className="text-sm text-muted-foreground">התוכנית האישית שלך תופיע כאן אחרי שהמלווה יאשר אותה.</p>}
            <p className="text-[11px] text-muted-foreground">התוכנית היא כלי לימודי לניהול תקציב וחיסכון, ואינה מהווה ייעוץ השקעות.</p>
          </CardContent></Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
