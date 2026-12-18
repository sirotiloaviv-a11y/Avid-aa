"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Bot, Building2, Check, LayoutGrid, Loader2, OctagonX, Play, Power, Send, ShieldAlert, X } from "lucide-react";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../ui/card";
import { Input, Select, Textarea, Field } from "../ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "../ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../ui/misc";
import { IsoOffice, STATUS_HE, type OfficeAgent } from "./iso-office";
import { AI_TOOLS } from "@/lib/ai/permissions";
import { decideApprovalAction, emergencyStopAction, sendAgentInstructionAction, toggleAgentAction, updateAgentSettingsAction } from "@/lib/actions/ai";
import { formatDateTime } from "@/lib/utils";
import { useEvents } from "../shell/use-events";

export interface AgentView extends OfficeAgent {
  department: string; description: string; provider: string; model: string; permissions: string[];
  dailyBudget: number; monthlyBudget: number; costDay: number; costMonth: number; completed: number;
  tasks: { id: string; instruction: string; status: string; result: string | null; error: string | null; createdAt: string }[];
}
export interface ApprovalView { id: string; agentName: string; action: string; summary: string; createdAt: string }

const statusVariant = (s: string) => (s === "WORKING" ? "default" : s === "ERROR" ? "danger" : s === "AWAITING_APPROVAL" ? "warning" : s === "DISABLED" ? "muted" : "success");

export function AiCenter({ agents, approvals, roomOf, emergency, canManage, canApprove }: { agents: AgentView[]; approvals: ApprovalView[]; roomOf: Record<string, string>; emergency: boolean; canManage: boolean; canApprove: boolean }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [view, setView] = useState("office");
  const [pending, start] = useTransition();
  const router = useRouter();
  useEvents((e) => { if (e.type === "ai.task") router.refresh(); });
  const agent = agents.find((a) => a.id === selected) ?? null;
  const departments = useMemo(() => [...new Set(agents.map((a) => a.department))], [agents]);
  const act = (fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) => start(async () => { const r = await fn(); if (r.ok) { if (r.message) toast.success(r.message); router.refresh(); } else toast.error(r.error); });
  const totalDay = agents.reduce((s, a) => s + a.costDay, 0), totalMonth = agents.reduce((s, a) => s + a.costMonth, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Tabs value={view} onValueChange={setView}><TabsList><TabsTrigger value="office"><Building2 />משרד</TabsTrigger><TabsTrigger value="grid"><LayoutGrid />דשבורד</TabsTrigger></TabsList></Tabs>
        <Badge variant="muted">עלות היום ${totalDay.toFixed(2)} · החודש ${totalMonth.toFixed(2)}</Badge>
        {emergency && <Badge variant="danger"><OctagonX className="size-3" />עצירת חירום פעילה</Badge>}
        {canManage && (
          <Button variant={emergency ? "success" : "destructive"} className="mr-auto" disabled={pending} onClick={() => act(() => emergencyStopAction(!emergency))}>
            {emergency ? <><Play />הפעלה מחדש של כל הסוכנים</> : <><OctagonX />עצירת חירום — כל הסוכנים</>}
          </Button>
        )}
      </div>

      {approvals.length > 0 && (
        <Card className="border-warning/50">
          <CardHeader><CardTitle className="flex items-center gap-2"><ShieldAlert className="size-4 text-warning" />ממתין לאישור אנושי ({approvals.length})</CardTitle><CardDescription>סוכנים לעולם לא מבצעים פעולות כאלה בעצמם</CardDescription></CardHeader>
          <CardContent className="space-y-2">
            {approvals.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center gap-2 rounded-xl border p-3 text-sm">
                <Badge variant="warning">{AI_TOOLS[a.action as keyof typeof AI_TOOLS] ?? a.action}</Badge>
                <span className="flex-1">{a.summary}</span>
                <span className="text-xs text-muted-foreground">{formatDateTime(a.createdAt)}</span>
                {canApprove && <><Button size="sm" variant="success" disabled={pending} onClick={() => act(() => decideApprovalAction(a.id, true))}><Check />אישור</Button><Button size="sm" variant="outline" disabled={pending} onClick={() => act(() => decideApprovalAction(a.id, false))}><X />דחייה</Button></>}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {view === "office" ? (
        <IsoOffice agents={agents} roomOf={roomOf} onSelect={setSelected} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {agents.map((a) => (
            <button key={a.id} onClick={() => setSelected(a.id)} className="rounded-2xl border bg-card p-4 text-start transition hover:-translate-y-0.5 hover:shadow-lg">
              <div className="flex items-center gap-3">
                <span className="flex size-11 items-center justify-center rounded-full bg-secondary text-2xl" aria-hidden>{a.avatar}</span>
                <span className="flex-1"><span className="block font-semibold">{a.name}</span><span className="text-xs text-muted-foreground">{a.department}</span></span>
                <Badge variant={statusVariant(a.status)}>{STATUS_HE[a.status]}</Badge>
              </div>
              <p className="mt-3 line-clamp-2 text-sm text-muted-foreground">{a.currentTask ?? a.description}</p>
              <div className="mt-3 flex gap-3 text-xs text-muted-foreground"><span>{a.completed} משימות</span><span>${a.costMonth.toFixed(2)} החודש</span><span>{a.provider === "sandbox" ? "Sandbox" : a.model}</span></div>
            </button>
          ))}
        </div>
      )}

      {canManage && (
        <Card>
          <CardHeader><CardTitle>הוראה למחלקה</CardTitle><CardDescription>נשלחת לכל הסוכנים הפעילים במחלקה. פעולות רגישות ייצרו בקשת אישור.</CardDescription></CardHeader>
          <CardContent>
            <form className="flex flex-wrap gap-2" action={(fd) => act(() => sendAgentInstructionAction({ department: String(fd.get("dep")) }, String(fd.get("ins"))))}>
              <Select name="dep" aria-label="מחלקה" className="w-44">{departments.map((d) => <option key={d}>{d}</option>)}</Select>
              <Input name="ins" placeholder="לדוגמה: הכינו סיכום שבועי" aria-label="הוראה" className="min-w-60 flex-1" />
              <Button type="submit" disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : <Send />}שליחה</Button>
            </form>
          </CardContent>
        </Card>
      )}

      <Dialog open={!!agent} onOpenChange={(o) => !o && setSelected(null)}>
        {agent && (
          <DialogContent side="right" className="max-w-xl">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2"><span className="text-3xl" aria-hidden>{agent.avatar}</span>{agent.name}</DialogTitle>
              <DialogDescription>{agent.department} · {agent.description}</DialogDescription>
            </DialogHeader>
            <div className="mb-4 flex flex-wrap gap-2">
              <Badge variant={statusVariant(agent.status)}>{STATUS_HE[agent.status]}</Badge>
              <Badge variant="muted">היום ${agent.costDay.toFixed(3)} / ${agent.dailyBudget}</Badge>
              <Badge variant="muted">החודש ${agent.costMonth.toFixed(3)} / ${agent.monthlyBudget}</Badge>
              <Badge variant="outline">{agent.provider === "sandbox" ? "Sandbox (ללא ספק)" : `${agent.provider} · ${agent.model}`}</Badge>
            </div>
            {agent.currentTask && <p className="mb-3 rounded-xl bg-secondary p-3 text-sm"><b>משימה נוכחית:</b> {agent.currentTask}</p>}
            <Tabs defaultValue="chat">
              <TabsList className="mb-3"><TabsTrigger value="chat"><Bot />צ&apos;אט</TabsTrigger><TabsTrigger value="history">היסטוריה</TabsTrigger>{canManage && <TabsTrigger value="settings">הגדרות</TabsTrigger>}</TabsList>
              <TabsContent value="chat" className="space-y-3">
                <div className="max-h-80 space-y-3 overflow-y-auto scrollbar-thin">
                  {[...agent.tasks].reverse().map((t) => (
                    <div key={t.id} className="space-y-1.5">
                      <div className="mr-auto w-fit max-w-[85%] rounded-2xl rounded-tl-sm bg-primary px-3 py-2 text-sm text-primary-foreground">{t.instruction}</div>
                      <div className="w-fit max-w-[90%] whitespace-pre-wrap rounded-2xl rounded-tr-sm bg-secondary px-3 py-2 text-sm">{t.result ?? t.error ?? (t.status === "RUNNING" ? "…" : "")}</div>
                    </div>
                  ))}
                </div>
                {canManage && (
                  <form className="flex gap-2" action={(fd) => act(() => sendAgentInstructionAction({ agentId: agent.id }, String(fd.get("m"))))}>
                    <Textarea name="m" rows={2} placeholder="הוראה לסוכן…" aria-label="הוראה לסוכן" disabled={agent.status === "DISABLED"} />
                    <Button type="submit" size="icon" disabled={pending || agent.status === "DISABLED"} aria-label="שליחה">{pending ? <Loader2 className="animate-spin" /> : <Send />}</Button>
                  </form>
                )}
              </TabsContent>
              <TabsContent value="history">
                <ul className="space-y-2 text-sm">
                  {agent.tasks.map((t) => <li key={t.id} className="flex justify-between gap-2 rounded-xl border p-2"><span className="line-clamp-1">{t.instruction}</span><Badge variant={t.status === "COMPLETED" ? "success" : t.status === "FAILED" ? "danger" : "warning"}>{t.status}</Badge></li>)}
                  {!agent.tasks.length && <li className="text-muted-foreground">אין היסטוריה עדיין — הסוכן פועל רק כשמגיעה הוראה אמיתית</li>}
                </ul>
              </TabsContent>
              {canManage && (
                <TabsContent value="settings">
                  <form className="space-y-3" action={(fd) => act(() => updateAgentSettingsAction(agent.id, { provider: fd.get("provider") as never, model: String(fd.get("model")), dailyBudget: Number(fd.get("dailyBudget")), monthlyBudget: Number(fd.get("monthlyBudget")), permissions: fd.getAll("perm").map(String) }))}>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="ספק AI" htmlFor="provider"><Select id="provider" name="provider" defaultValue={agent.provider}><option value="sandbox">Sandbox</option><option value="openai">OpenAI</option><option value="anthropic">Anthropic</option></Select></Field>
                      <Field label="מודל" htmlFor="model"><Input id="model" name="model" defaultValue={agent.model} dir="ltr" /></Field>
                      <Field label="תקציב יומי ($)" htmlFor="dailyBudget"><Input id="dailyBudget" name="dailyBudget" type="number" step="0.5" defaultValue={agent.dailyBudget} /></Field>
                      <Field label="תקציב חודשי ($)" htmlFor="monthlyBudget"><Input id="monthlyBudget" name="monthlyBudget" type="number" step="1" defaultValue={agent.monthlyBudget} /></Field>
                    </div>
                    <fieldset className="rounded-xl border p-3">
                      <legend className="px-1 text-sm font-medium">הרשאות (מינימום נחוץ)</legend>
                      <div className="grid gap-1.5 sm:grid-cols-2">
                        {Object.entries(AI_TOOLS).map(([k, v]) => <label key={k} className="flex items-center gap-2 text-xs"><input type="checkbox" name="perm" value={k} defaultChecked={agent.permissions.includes(k)} />{v}{k.startsWith("action.") && <span className="text-warning">(דורש אישור)</span>}</label>)}
                      </div>
                    </fieldset>
                    <div className="flex gap-2">
                      <Button type="submit" disabled={pending}>שמירה</Button>
                      <Button type="button" variant={agent.status === "DISABLED" ? "success" : "destructive"} disabled={pending} onClick={() => act(() => toggleAgentAction(agent.id, agent.status === "DISABLED"))}><Power />{agent.status === "DISABLED" ? "הפעלה" : "עצירה"}</Button>
                    </div>
                  </form>
                </TabsContent>
              )}
            </Tabs>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
