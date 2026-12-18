"use client";
import { useState } from "react";
import { Sparkles, Plus, Trash2, CheckCircle2, Circle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../ui/card";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Input, Textarea } from "../ui/input";
import { useAct } from "../dash/use-act";
import { savePlanAction, createClientTaskAction, saveCoachNotesAction, aiDraftSummaryAction } from "@/lib/actions/coach";
import { staffBookMeetingAction, cancelMeetingAction, completeMeetingAction } from "@/lib/actions/coaching";
import { formatDate, formatTime, TZ } from "@/lib/utils";

export function PlanEditor({ customerId, plan, canWrite }: { customerId: string; plan: { id: string; status: string; content: { summary: string; steps: string[] } } | null; canWrite: boolean }) {
  const [summary, setSummary] = useState(plan?.content.summary ?? "");
  const [steps, setSteps] = useState<string[]>(plan?.content.steps ?? [""]);
  const [pending, act] = useAct();
  const save = (approve: boolean) => act(() => savePlanAction(customerId, plan?.id ?? null, { summary, steps: steps.filter((s) => s.trim()) }, approve));
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2">תוכנית אישית {plan && <Badge variant={plan.status === "DRAFT" ? "warning" : "success"}>{plan.status === "DRAFT" ? "טיוטה — ממתינה לאישורך" : "אושרה"}</Badge>}</CardTitle>
        <CardDescription>הלקוח רואה את התוכנית רק לאחר אישור שלך. ללא המלצות השקעה.</CardDescription></CardHeader>
      <CardContent className="space-y-3">
        <Textarea aria-label="תקציר התוכנית" rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} disabled={!canWrite} />
        {steps.map((s, i) => (
          <div key={i} className="flex gap-2"><span className="mt-2 text-sm text-muted-foreground">{i + 1}.</span><Input aria-label={`צעד ${i + 1}`} value={s} onChange={(e) => setSteps(steps.map((x, j) => (j === i ? e.target.value : x)))} disabled={!canWrite} />
            {canWrite && <Button size="icon" variant="ghost" aria-label="הסרת צעד" onClick={() => setSteps(steps.filter((_, j) => j !== i))}><Trash2 className="size-4" /></Button>}</div>
        ))}
        {canWrite && <div className="flex flex-wrap gap-2">
          <Button variant="ghost" size="sm" onClick={() => setSteps([...steps, ""])}><Plus className="size-4" />צעד</Button>
          <Button variant="outline" size="sm" disabled={pending} onClick={() => save(false)}>שמירת טיוטה</Button>
          <Button variant="success" size="sm" disabled={pending || summary.length < 5} onClick={() => save(true)}>אישור ושליחה ללקוח</Button>
        </div>}
      </CardContent>
    </Card>
  );
}

export function AiDraft({ customerId, enabled }: { customerId: string; enabled: boolean }) {
  const [text, setText] = useState("");
  const [pending, act] = useAct();
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2"><Sparkles className="size-4 text-success" />טיוטת סיכום AI</CardTitle><CardDescription>טיוטה פנימית למלווה בלבד. מבוססת על נתונים מצטברים ובהסכמת הלקוח.</CardDescription></CardHeader>
      <CardContent className="space-y-2">
        <Button size="sm" variant="outline" disabled={!enabled || pending} onClick={() => act(() => aiDraftSummaryAction(customerId), (r) => setText(r.ok ? String(r.data ?? "") : ""))}>{pending ? "מכין טיוטה..." : "יצירת טיוטה"}</Button>
        {text && <div className="whitespace-pre-wrap rounded-xl bg-secondary p-3 text-sm">{text}</div>}
      </CardContent>
    </Card>
  );
}

export function CoachNotes({ customerId, notes }: { customerId: string; notes: string }) {
  const [v, setV] = useState(notes);
  const [pending, act] = useAct();
  return (
    <Card>
      <CardHeader><CardTitle>הערות פנימיות</CardTitle><CardDescription>לא מוצגות ללקוח</CardDescription></CardHeader>
      <CardContent className="space-y-2"><Textarea aria-label="הערות" rows={4} value={v} onChange={(e) => setV(e.target.value)} /><Button size="sm" disabled={pending} onClick={() => act(() => saveCoachNotesAction(customerId, v))}>שמירה</Button></CardContent>
    </Card>
  );
}

export function ClientTasks({ customerId, tasks }: { customerId: string; tasks: { id: string; title: string; status: string; dueAt: string | null }[] }) {
  const [title, setTitle] = useState("");
  const [pending, act] = useAct();
  return (
    <Card>
      <CardHeader><CardTitle>משימות ללקוח</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); act(() => createClientTaskAction(customerId, title), () => setTitle("")); }}>
          <Input aria-label="משימה חדשה" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="משימה חדשה..." /><Button size="icon" type="submit" disabled={pending || title.length < 2} aria-label="הוספה"><Plus className="size-4" /></Button>
        </form>
        <ul className="space-y-1.5 text-sm">{tasks.map((t) => <li key={t.id} className="flex items-center gap-2">{t.status === "DONE" ? <CheckCircle2 className="size-4 text-success" /> : <Circle className="size-4 text-muted-foreground" />}<span className={t.status === "DONE" ? "text-muted-foreground line-through" : ""}>{t.title}</span>{t.dueAt && <span className="mr-auto text-xs text-muted-foreground">{formatDate(t.dueAt)}</span>}</li>)}</ul>
      </CardContent>
    </Card>
  );
}

export function StaffBooking({ customerId, slots, meetings }: { customerId: string; slots: { start: string }[]; meetings: { id: string; startsAt: string; status: string; summary: string | null }[] }) {
  const [slot, setSlot] = useState("");
  const [summaryFor, setSummaryFor] = useState<string | null>(null);
  const [summary, setSummary] = useState("");
  const [pending, act] = useAct();
  const fmt = new Intl.DateTimeFormat("he-IL", { timeZone: TZ, weekday: "short", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });
  const now = Date.now();
  return (
    <Card>
      <CardHeader><CardTitle>פגישות</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <div className="flex gap-2">
          <select aria-label="בחירת מועד" value={slot} onChange={(e) => setSlot(e.target.value)} className="h-10 flex-1 rounded-xl border bg-background px-2 text-sm"><option value="">בחירת מועד פנוי...</option>{slots.slice(0, 60).map((s) => <option key={s.start} value={s.start}>{fmt.format(new Date(s.start))}</option>)}</select>
          <Button disabled={!slot || pending} onClick={() => act(() => staffBookMeetingAction(customerId, slot), () => setSlot(""))}>קביעה</Button>
        </div>
        <ul className="space-y-2 text-sm">
          {meetings.map((m) => (
            <li key={m.id} className="rounded-xl border p-2">
              <div className="flex items-center gap-2"><span className="tabular-nums">{formatDate(m.startsAt)} {formatTime(m.startsAt)}</span><Badge variant="muted">{m.status}</Badge>
                {new Date(m.startsAt).getTime() > now && m.status !== "CANCELED" && <Button size="sm" variant="ghost" className="mr-auto" onClick={() => act(() => cancelMeetingAction(m.id))}>ביטול</Button>}
                {new Date(m.startsAt).getTime() <= now && (m.status === "SCHEDULED" || m.status === "RESCHEDULED") && <Button size="sm" variant="ghost" className="mr-auto" onClick={() => { setSummaryFor(m.id); setSummary(m.summary ?? ""); }}>סיכום</Button>}
              </div>
              {m.summary && <p className="mt-1 text-xs text-muted-foreground">{m.summary}</p>}
              {summaryFor === m.id && <div className="mt-2 space-y-2"><Textarea aria-label="סיכום פגישה" rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} /><div className="flex gap-2"><Button size="sm" onClick={() => act(() => completeMeetingAction(m.id, summary, "COMPLETED"), () => setSummaryFor(null))}>התקיימה</Button><Button size="sm" variant="outline" onClick={() => act(() => completeMeetingAction(m.id, summary, "NO_SHOW"), () => setSummaryFor(null))}>לא הגיע/ה</Button></div></div>}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
