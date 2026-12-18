"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Calculator, Pencil, PiggyBank, Plus, Trash2, Upload } from "lucide-react";
import type { PersonalCategory } from "@prisma/client";
import { Button } from "../ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Input, Select, Field } from "../ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent, Progress } from "../ui/misc";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "../ui/dialog";
import { ChartCard, TrendChart, BarsChart, DonutChart } from "../dash/charts";
import { CAT_EMOJI, CAT_LABEL, EXPENSE_CATEGORIES, INCOME_CATEGORIES, GOAL_TYPES } from "@/lib/personal";
import { savingsCalculator } from "@/lib/savings";
import { deleteGoalAction, deleteTransactionAction, depositToGoalAction, importTransactionsCsvAction, saveBudgetAction, saveGoalAction, saveTransactionAction } from "@/lib/actions/customer";
import { formatDate } from "@/lib/utils";
import { cn } from "@/lib/utils";

type Txn = { id: string; type: "INCOME" | "EXPENSE"; category: PersonalCategory; amount: number; description: string | null; occurredAt: string; isRecurring: boolean };
type Goal = { id: string; type: string; name: string; target: number; current: number; targetDate: string; pct: number; monthly: number; projected: string | null };
const ils = (n: number) => `₪${Math.round(n).toLocaleString("he-IL")}`;

export function MoneyApp({ txns, budgets, goals, series, breakdown, compare }: { txns: Txn[]; budgets: { category: PersonalCategory; monthly: number; spent: number }[]; goals: Goal[]; series: Record<string, number | string>[]; breakdown: { name: string; value: number }[]; compare: { cur: { income: number; expense: number }; prev: { income: number; expense: number } } }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const [editing, setEditing] = useState<Txn | "new" | null>(null);
  const [goalEdit, setGoalEdit] = useState<Goal | "new" | null>(null);
  const [type, setType] = useState<"INCOME" | "EXPENSE">("EXPENSE");
  const act = (fn: () => Promise<{ ok: boolean; error?: string; message?: string }>, after?: () => void) => start(async () => { const r = await fn(); if (r.ok) { if (r.message) toast.success(r.message); after?.(); router.refresh(); } else toast.error(r.error); });
  const budgetMap = new Map(budgets.map((b) => [b.category, b]));
  const [calc, setCalc] = useState({ target: 20000, months: 12, start: 0 });
  const c = savingsCalculator(calc.target, calc.months, calc.start);
  const expDelta = compare.prev.expense ? ((compare.cur.expense - compare.prev.expense) / compare.prev.expense) * 100 : 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-bold">הכסף שלי</h1>
        <Button size="sm" onClick={() => { setType("EXPENSE"); setEditing("new"); }}><Plus />תנועה</Button>
      </div>
      <Tabs defaultValue="txns">
        <TabsList className="grid w-full grid-cols-4"><TabsTrigger value="txns">תנועות</TabsTrigger><TabsTrigger value="budget">תקציב</TabsTrigger><TabsTrigger value="goals">יעדים</TabsTrigger><TabsTrigger value="charts">גרפים</TabsTrigger></TabsList>

        <TabsContent value="txns" className="mt-4 space-y-3">
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed p-3 text-sm text-muted-foreground hover:bg-accent">
            <Upload className="size-4" />ייבוא CSV (date,type,category,amount,description)
            <input type="file" accept=".csv" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) act(async () => { const r = await importTransactionsCsvAction(await f.text()); return r.ok ? { ok: true, message: `יובאו ${r.data} תנועות` } : r; }); }} />
          </label>
          <ul className="divide-y rounded-2xl border bg-card">
            {txns.length === 0 && <li className="p-6 text-center text-sm text-muted-foreground">אין תנועות עדיין — הוסיפו את הראשונה</li>}
            {txns.slice(0, 60).map((t) => (
              <li key={t.id} className="flex items-center gap-3 px-3 py-2.5">
                <span className="flex size-9 items-center justify-center rounded-full bg-secondary text-lg" aria-hidden>{CAT_EMOJI[t.category]}</span>
                <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{t.description || CAT_LABEL[t.category]}</span><span className="text-xs text-muted-foreground">{formatDate(t.occurredAt)}{t.isRecurring && " · קבוע"}</span></span>
                <span className={cn("font-semibold tabular-nums", t.type === "INCOME" ? "text-success" : "")}>{t.type === "INCOME" ? "+" : "-"}{ils(t.amount)}</span>
                <button onClick={() => { setType(t.type); setEditing(t); }} className="rounded-lg p-1.5 hover:bg-accent" aria-label="עריכה"><Pencil className="size-3.5" /></button>
                <button onClick={() => act(() => deleteTransactionAction(t.id))} className="rounded-lg p-1.5 text-danger hover:bg-danger/10" aria-label="מחיקה"><Trash2 className="size-3.5" /></button>
              </li>
            ))}
          </ul>
        </TabsContent>

        <TabsContent value="budget" className="mt-4 space-y-2">
          {EXPENSE_CATEGORIES.map((cat) => {
            const b = budgetMap.get(cat.key);
            const spent = b?.spent ?? 0;
            const pct = b?.monthly ? (spent / b.monthly) * 100 : 0;
            return (
              <Card key={cat.key}><CardContent className="p-3">
                <div className="flex items-center gap-2">
                  <span aria-hidden>{cat.emoji}</span><span className="flex-1 text-sm font-medium">{cat.label}</span>
                  <Input type="number" min={0} aria-label={`תקציב ${cat.label}`} defaultValue={b?.monthly ?? ""} placeholder="תקציב" className="h-8 w-24" onBlur={(e) => e.target.value !== String(b?.monthly ?? "") && act(() => saveBudgetAction(cat.key, Number(e.target.value)))} />
                </div>
                {b && <><Progress value={pct} className="mt-2" indicatorClassName={pct > 100 ? "bg-danger" : pct > 85 ? "bg-warning" : undefined} label={`ניצול תקציב ${cat.label}`} /><div className="mt-1 text-xs text-muted-foreground">{ils(spent)} מתוך {ils(b.monthly)}{pct > 100 && " · חריגה"}</div></>}
              </CardContent></Card>
            );
          })}
        </TabsContent>

        <TabsContent value="goals" className="mt-4 space-y-3">
          <Button variant="outline" className="w-full" onClick={() => setGoalEdit("new")}><PiggyBank />יעד חיסכון חדש</Button>
          {goals.map((g) => (
            <Card key={g.id}><CardContent className="space-y-2 p-4">
              <div className="flex items-center gap-2"><span className="text-xl" aria-hidden>{GOAL_TYPES.find((t) => t.key === g.type)?.emoji}</span><span className="flex-1 font-semibold">{g.name}</span>
                <button onClick={() => setGoalEdit(g)} className="rounded-lg p-1.5 hover:bg-accent" aria-label="עריכת יעד"><Pencil className="size-3.5" /></button>
                <button onClick={() => act(() => deleteGoalAction(g.id))} className="rounded-lg p-1.5 text-danger hover:bg-danger/10" aria-label="מחיקת יעד"><Trash2 className="size-3.5" /></button></div>
              <Progress value={g.pct} label={`התקדמות ${g.name}`} />
              <div className="grid grid-cols-2 gap-1 text-xs text-muted-foreground">
                <span>נחסך: <b className="text-foreground">{ils(g.current)}</b> / {ils(g.target)}</span><span>{Math.round(g.pct)}%</span>
                <span>תאריך יעד: {formatDate(g.targetDate)}</span><span>נדרש בחודש: <b className="text-foreground">{ils(g.monthly)}</b></span>
                <span className="col-span-2">תחזית השלמה (לפי קצב החיסכון שלך): {g.projected ? formatDate(g.projected) : "אין מספיק נתונים"}</span>
              </div>
              <form className="flex gap-2" action={(fd) => act(async () => { const r = await depositToGoalAction(g.id, Number(fd.get("amt"))); return r.ok ? { ok: true, message: r.data?.length ? `🎉 עברת אבן דרך: ${r.data.join("%, ")}%` : "עודכן" } : r; })}>
                <Input name="amt" type="number" placeholder="סכום להפקדה (או מינוס למשיכה)" aria-label="סכום להפקדה" className="h-9" />
                <Button size="sm" type="submit" disabled={pending}>עדכון</Button>
              </form>
            </CardContent></Card>
          ))}
          <Card><CardHeader><CardTitle className="flex items-center gap-2"><Calculator className="size-4" />מחשבון חיסכון עד תאריך יעד</CardTitle></CardHeader><CardContent className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <Field label="יעד (₪)" htmlFor="ct"><Input id="ct" type="number" value={calc.target} onChange={(e) => setCalc({ ...calc, target: Number(e.target.value) })} /></Field>
              <Field label="חודשים" htmlFor="cm"><Input id="cm" type="number" min={1} value={calc.months} onChange={(e) => setCalc({ ...calc, months: Number(e.target.value) })} /></Field>
              <Field label="יש לי כבר" htmlFor="cs"><Input id="cs" type="number" value={calc.start} onChange={(e) => setCalc({ ...calc, start: Number(e.target.value) })} /></Field>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center" aria-live="polite">
              {[["בחודש", c.perMonth], ["בשבוע", c.perWeek], ["ביום", c.perDay]].map(([l, v]) => <div key={String(l)} className="rounded-xl bg-secondary p-2"><div className="font-display text-lg font-bold">{ils(Number(v))}</div><div className="text-xs text-muted-foreground">{l}</div></div>)}
            </div>
            <p className="text-[11px] text-muted-foreground">חישוב פשוט ללא ריבית. אין זו המלצת השקעה.</p>
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="charts" className="mt-4 space-y-3">
          <Card><CardContent className="grid grid-cols-2 gap-2 p-4 text-sm">
            <div>הוצאות החודש: <b>{ils(compare.cur.expense)}</b></div>
            <div className={expDelta > 0 ? "text-danger" : "text-success"}>{expDelta > 0 ? "▲" : "▼"} {Math.abs(expDelta).toFixed(0)}% לעומת חודש קודם</div>
          </CardContent></Card>
          <ChartCard title="התפלגות הוצאות — החודש" rows={breakdown} columns={[{ key: "name", label: "קטגוריה" }, { key: "value", label: "סכום", format: "ils" }]} format="ils"><DonutChart data={breakdown.slice(0, 5).concat(breakdown.length > 5 ? [{ name: "אחר", value: breakdown.slice(5).reduce((a, b) => a + b.value, 0) }] : [])} format="ils" /></ChartCard>
          <ChartCard title="הכנסות מול הוצאות" rows={series} columns={[{ key: "label", label: "חודש" }, { key: "income", label: "הכנסות", format: "ils" }, { key: "expense", label: "הוצאות", format: "ils" }]} format="ils"><BarsChart data={series} x="label" series={[{ key: "income", label: "הכנסות" }, { key: "expense", label: "הוצאות" }]} format="ils" /></ChartCard>
          <ChartCard title="מגמת חיסכון מצטבר" rows={series} columns={[{ key: "label", label: "חודש" }, { key: "cumulative", label: "מצטבר", format: "ils" }]} format="ils"><TrendChart area data={series} x="label" series={[{ key: "cumulative", label: "חיסכון מצטבר" }]} format="ils" /></ChartCard>
          <ChartCard title="עמידה בתקציב" rows={budgets.map((b) => ({ name: CAT_LABEL[b.category], monthly: b.monthly, spent: Math.round(b.spent) }))} columns={[{ key: "name", label: "קטגוריה" }, { key: "monthly", label: "תקציב", format: "ils" }, { key: "spent", label: "בפועל", format: "ils" }]} format="ils">
            <BarsChart horizontal data={budgets.map((b) => ({ name: CAT_LABEL[b.category], monthly: b.monthly, spent: Math.round(b.spent) }))} x="name" series={[{ key: "monthly", label: "תקציב" }, { key: "spent", label: "בפועל" }]} format="ils" />
          </ChartCard>
        </TabsContent>
      </Tabs>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editing === "new" ? "תנועה חדשה" : "עריכת תנועה"}</DialogTitle><DialogDescription>הנתונים פרטיים ונגישים רק לך ולמלווה שלך</DialogDescription></DialogHeader>
          {editing && (
            <form className="space-y-3" action={(fd) => act(() => saveTransactionAction({ type, category: fd.get("category") as never, amount: Number(fd.get("amount")), description: String(fd.get("description") ?? ""), occurredAt: String(fd.get("occurredAt")), isRecurring: fd.get("isRecurring") === "on" }, editing === "new" ? undefined : editing.id), () => setEditing(null))}>
              <Tabs value={type} onValueChange={(v) => setType(v as never)}><TabsList className="grid w-full grid-cols-2"><TabsTrigger value="EXPENSE">הוצאה</TabsTrigger><TabsTrigger value="INCOME">הכנסה</TabsTrigger></TabsList></Tabs>
              <Field label="סכום (₪)" htmlFor="amount"><Input id="amount" name="amount" type="number" step="0.01" min="0.01" required inputMode="decimal" defaultValue={editing !== "new" ? editing.amount : ""} /></Field>
              <Field label="קטגוריה" htmlFor="category"><Select id="category" name="category" defaultValue={editing !== "new" ? editing.category : undefined}>{(type === "EXPENSE" ? EXPENSE_CATEGORIES : INCOME_CATEGORIES).map((c) => <option key={c.key} value={c.key}>{c.emoji} {c.label}</option>)}</Select></Field>
              <Field label="תיאור" htmlFor="description"><Input id="description" name="description" defaultValue={editing !== "new" ? editing.description ?? "" : ""} /></Field>
              <Field label="תאריך" htmlFor="occurredAt"><Input id="occurredAt" name="occurredAt" type="date" required defaultValue={(editing !== "new" ? editing.occurredAt : new Date().toISOString()).slice(0, 10)} /></Field>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isRecurring" defaultChecked={editing !== "new" && editing.isRecurring} />{type === "EXPENSE" ? "הוצאה קבועה" : "הכנסה קבועה"} (חודשית)</label>
              <Button type="submit" className="w-full" disabled={pending}>שמירה</Button>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!goalEdit} onOpenChange={(o) => !o && setGoalEdit(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{goalEdit === "new" ? "יעד חיסכון חדש" : "עריכת יעד"}</DialogTitle></DialogHeader>
          {goalEdit && (
            <form className="space-y-3" action={(fd) => act(() => saveGoalAction({ type: fd.get("type") as never, name: String(fd.get("name")), target: Number(fd.get("target")), current: Number(fd.get("current") || 0), targetDate: String(fd.get("targetDate")) }, goalEdit === "new" ? undefined : goalEdit.id), () => setGoalEdit(null))}>
              <Field label="סוג" htmlFor="type"><Select id="type" name="type" defaultValue={goalEdit !== "new" ? goalEdit.type : "TRIP"}>{GOAL_TYPES.map((t) => <option key={t.key} value={t.key}>{t.emoji} {t.label}</option>)}</Select></Field>
              <Field label="שם היעד" htmlFor="gname"><Input id="gname" name="name" required defaultValue={goalEdit !== "new" ? goalEdit.name : ""} /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="סכום יעד" htmlFor="target"><Input id="target" name="target" type="number" required defaultValue={goalEdit !== "new" ? goalEdit.target : ""} /></Field>
                <Field label="סכום נוכחי" htmlFor="current"><Input id="current" name="current" type="number" defaultValue={goalEdit !== "new" ? goalEdit.current : 0} /></Field>
              </div>
              <Field label="תאריך יעד" htmlFor="targetDate"><Input id="targetDate" name="targetDate" type="date" required defaultValue={goalEdit !== "new" ? goalEdit.targetDate.slice(0, 10) : ""} /></Field>
              <Button type="submit" className="w-full" disabled={pending}>שמירה</Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
