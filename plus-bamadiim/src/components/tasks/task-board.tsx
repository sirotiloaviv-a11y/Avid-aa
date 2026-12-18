"use client";
import { useState } from "react";
import Link from "next/link";
import { Plus, CalendarClock, Plane } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Input, Select, Field } from "../ui/input";
import { Avatar } from "../ui/misc";
import { useAct } from "../dash/use-act";
import { createTaskAction, setTaskStatusAction } from "@/lib/actions/tasks";
import { requestLeaveAction } from "@/lib/actions/hr";
import { cn, formatDate } from "@/lib/utils";

type T = { id: string; title: string; description: string | null; status: string; dueAt: string | null; assignee: { id: string; name: string; avatar: string | null; first: string; last: string } | null };
const COLS = [["TODO", "לביצוע"], ["IN_PROGRESS", "בתהליך"], ["DONE", "הושלם"]] as const;

export function TaskBoard({ tasks, people, view, meId, leaves, isEmployee }: { tasks: T[]; people: { id: string; name: string }[]; view: "mine" | "team"; meId: string; leaves: { id: string; start: string; end: string; status: string }[]; isEmployee: boolean }) {
  const [f, setF] = useState({ title: "", assigneeId: meId, dueAt: "" });
  const [lv, setLv] = useState({ start: "", end: "", reason: "" });
  const [drag, setDrag] = useState<string | null>(null);
  const [pending, act] = useAct();
  const now = Date.now();
  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
      <div className="space-y-3">
        <div className="flex gap-1 rounded-xl bg-secondary p-1 text-sm">{[["mine", "המשימות שלי"], ["team", "לוח הצוות"]].map(([k, l]) => <Link key={k} href={`?view=${k}`} className={cn("rounded-lg px-3 py-1.5", view === k ? "bg-card font-medium shadow-sm" : "text-muted-foreground")}>{l}</Link>)}</div>
        <div className="grid gap-3 md:grid-cols-3">
          {COLS.map(([st, label]) => (
            <section key={st} aria-label={label} className="rounded-2xl border bg-secondary/40 p-2" onDragOver={(e) => e.preventDefault()} onDrop={() => { if (drag) act(() => setTaskStatusAction(drag, st)); setDrag(null); }}>
              <h2 className="mb-2 flex items-center justify-between px-1 text-sm font-semibold">{label}<Badge variant="muted">{tasks.filter((t) => t.status === st).length}</Badge></h2>
              <div className="space-y-2">
                {tasks.filter((t) => t.status === st).map((t) => {
                  const late = t.dueAt && new Date(t.dueAt).getTime() < now && st !== "DONE";
                  return (
                    <article key={t.id} draggable onDragStart={() => setDrag(t.id)} className="cursor-grab rounded-xl border bg-card p-3 text-sm shadow-sm active:cursor-grabbing">
                      <div className={cn("font-medium", st === "DONE" && "text-muted-foreground line-through")}>{t.title}</div>
                      {t.description && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{t.description}</p>}
                      <div className="mt-2 flex items-center gap-2 text-xs">
                        {t.assignee && <Avatar src={t.assignee.avatar} first={t.assignee.first} last={t.assignee.last} className="size-6" />}
                        {t.dueAt && <span className={cn("flex items-center gap-1", late ? "text-danger" : "text-muted-foreground")}><CalendarClock className="size-3" />{formatDate(t.dueAt)}</span>}
                        <select aria-label={`סטטוס ${t.title}`} value={t.status} disabled={pending} onChange={(e) => act(() => setTaskStatusAction(t.id, e.target.value as never))} className="mr-auto h-7 rounded-lg border bg-background px-1 text-xs">{COLS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}<option value="CANCELED">ביטול</option></select>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
      <div className="space-y-4">
        <Card><CardHeader><CardTitle>משימה חדשה</CardTitle></CardHeader><CardContent className="space-y-3">
          <Field label="כותרת" htmlFor="tt"><Input id="tt" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
          <Field label="אחראי" htmlFor="ta"><Select id="ta" value={f.assigneeId} onChange={(e) => setF({ ...f, assigneeId: e.target.value })}>{people.map((p) => <option key={p.id} value={p.id}>{p.id === meId ? "אני" : p.name}</option>)}</Select></Field>
          <Field label="תאריך יעד" htmlFor="td"><Input id="td" type="date" value={f.dueAt} onChange={(e) => setF({ ...f, dueAt: e.target.value })} /></Field>
          <Button disabled={pending || f.title.length < 2} onClick={() => act(() => createTaskAction({ ...f, dueAt: f.dueAt || undefined }), () => setF({ title: "", assigneeId: meId, dueAt: "" }))}><Plus className="size-4" />יצירה</Button>
        </CardContent></Card>
        {isEmployee && (
          <Card><CardHeader><CardTitle className="flex items-center gap-2"><Plane className="size-4" />בקשת חופשה</CardTitle></CardHeader><CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-2"><Field label="מתאריך" htmlFor="ls"><Input id="ls" type="date" value={lv.start} onChange={(e) => setLv({ ...lv, start: e.target.value })} /></Field><Field label="עד" htmlFor="le"><Input id="le" type="date" value={lv.end} onChange={(e) => setLv({ ...lv, end: e.target.value })} /></Field></div>
            <Field label="סיבה (לא חובה)" htmlFor="lr"><Input id="lr" value={lv.reason} onChange={(e) => setLv({ ...lv, reason: e.target.value })} /></Field>
            <Button size="sm" disabled={pending || !lv.start || !lv.end} onClick={() => act(() => requestLeaveAction(lv.start, lv.end, lv.reason), () => setLv({ start: "", end: "", reason: "" }))}>שליחה</Button>
            <ul className="space-y-1 text-xs">{leaves.map((l) => <li key={l.id} className="flex justify-between"><span>{formatDate(l.start)}–{formatDate(l.end)}</span><Badge variant={l.status === "APPROVED" ? "success" : l.status === "REJECTED" ? "danger" : "warning"}>{{ PENDING: "ממתין", APPROVED: "אושר", REJECTED: "נדחה" }[l.status]}</Badge></li>)}</ul>
          </CardContent></Card>
        )}
      </div>
    </div>
  );
}
