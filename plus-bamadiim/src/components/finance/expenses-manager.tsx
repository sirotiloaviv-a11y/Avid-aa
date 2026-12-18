"use client";
import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus, Trash2, Pencil, Download } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../ui/card";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Input, Select, Field } from "../ui/input";
import { Switch, Progress } from "../ui/misc";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../ui/dialog";
import { Table, THead, TBody, TR, TH, TD } from "../ui/table";
import { useAct } from "../dash/use-act";
import { saveExpenseAction, deleteExpenseAction, toggleTemplateAction, saveBudgetLineAction, saveFinanceSettingsAction } from "@/lib/actions/finance";
import { EXPENSE_CATEGORY_LABEL, EXPENSE_CATEGORIES } from "@/lib/finance-labels";
import { formatILS } from "@/lib/money";
import { formatDate } from "@/lib/utils";

type Exp = { id: string; category: string; description: string; vendor: string | null; amount: number; vatAmount: number; isDirectCost: boolean; incurredAt: string };
type Tpl = { id: string; category: string; description: string; vendor: string | null; amount: number; isActive: boolean };
type Bud = { id: string; name: string; category: string; amount: number; actual: number };

const empty = () => ({ category: "PAID_MARKETING", description: "", vendor: "", amount: "", vatAmount: "0", isDirectCost: false, incurredAt: new Date().toISOString().slice(0, 10), kind: "ACTUAL" as "ACTUAL" | "RECURRING_TEMPLATE" });

export function ExpensesManager({ expenses, templates, budgets, settings, canSettings }: { expenses: Exp[]; templates: Tpl[]; budgets: Bud[]; settings: { vatRate: number; corporateTaxRate: number; initialCapital: number; businessCoachingTriggerProfit: number }; canSettings: boolean }) {
  const [editing, setEditing] = useState<{ id: string | null; v: ReturnType<typeof empty> } | null>(null);
  const [s, setS] = useState(settings);
  const [pending, act] = useAct();
  const router = useRouter();
  const sp = useSearchParams();
  const total = useMemo(() => expenses.reduce((a, e) => a + e.amount, 0), [expenses]);
  const plannedTotal = budgets.reduce((a, b) => a + b.amount, 0);

  const exportCsv = () => {
    const rows = [["תאריך", "קטגוריה", "תיאור", "ספק", "סכום", "מע״מ", "עלות ישירה"], ...expenses.map((e) => [e.incurredAt.slice(0, 10), EXPENSE_CATEGORY_LABEL[e.category], e.description, e.vendor ?? "", e.amount, e.vatAmount, e.isDirectCost ? "כן" : "לא"])];
    const csv = "\uFEFF" + rows.map((r) => r.map((c) => { const v = String(c); const safe = /^[=+\-@]/.test(v) ? `'${v}` : v; return `"${safe.replace(/"/g, '""')}"`; }).join(",")).join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = "expenses.csv"; a.click();
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
        <Card>
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
            <div><CardTitle>הוצאות בפועל</CardTitle><CardDescription>{expenses.length} רשומות · סה״כ {formatILS(total)}</CardDescription></div>
            <div className="flex flex-wrap gap-2">
              <Select aria-label="סינון קטגוריה" value={sp.get("cat") ?? ""} onChange={(e) => router.push(`?${new URLSearchParams({ ...(e.target.value ? { cat: e.target.value } : {}) })}`)} className="h-9 w-40"><option value="">כל הקטגוריות</option>{EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{EXPENSE_CATEGORY_LABEL[c]}</option>)}</Select>
              <Button size="sm" variant="outline" onClick={exportCsv}><Download className="size-4" />ייצוא</Button>
              <Button size="sm" onClick={() => setEditing({ id: null, v: empty() })}><Plus className="size-4" />הוצאה</Button>
            </div>
          </CardHeader>
          <CardContent className="max-h-[560px] overflow-auto">
            <Table>
              <THead><TR><TH>תאריך</TH><TH>קטגוריה</TH><TH>תיאור</TH><TH>סכום</TH><TH>מע״מ</TH><TH /></TR></THead>
              <TBody>{expenses.map((e) => (
                <TR key={e.id}>
                  <TD className="text-xs tabular-nums">{formatDate(e.incurredAt)}</TD>
                  <TD><Badge variant="muted">{EXPENSE_CATEGORY_LABEL[e.category]}</Badge>{e.isDirectCost && <Badge variant="warning" className="mr-1">ישירה</Badge>}</TD>
                  <TD className="text-sm">{e.description}{e.vendor && <span className="block text-xs text-muted-foreground">{e.vendor}</span>}</TD>
                  <TD className="tabular-nums">{formatILS(e.amount)}</TD><TD className="text-xs tabular-nums">{formatILS(e.vatAmount)}</TD>
                  <TD className="whitespace-nowrap">
                    <Button size="icon" variant="ghost" aria-label="עריכה" onClick={() => setEditing({ id: e.id, v: { category: e.category, description: e.description, vendor: e.vendor ?? "", amount: String(e.amount), vatAmount: String(e.vatAmount), isDirectCost: e.isDirectCost, incurredAt: e.incurredAt.slice(0, 10), kind: "ACTUAL" } })}><Pencil className="size-4" /></Button>
                    <Button size="icon" variant="ghost" aria-label="מחיקה" onClick={() => { if (confirm("למחוק את ההוצאה?")) act(() => deleteExpenseAction(e.id)); }}><Trash2 className="size-4" /></Button>
                  </TD>
                </TR>
              ))}</TBody>
            </Table>
          </CardContent>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>תקציב מתוכנן — 3 חודשים</CardTitle><CardDescription>תכנון בלבד ({formatILS(plannedTotal)}). אינו נרשם כהוצאה.</CardDescription></CardHeader>
            <CardContent className="space-y-3">
              {budgets.map((b) => (
                <div key={b.id} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-sm"><span>{b.name}</span>
                    <input aria-label={`תקציב ${b.name}`} type="number" defaultValue={b.amount} onBlur={(e) => { const v = Number(e.target.value); if (v !== b.amount) act(() => saveBudgetLineAction(b.id, v)); }} className="h-8 w-24 rounded-lg border bg-background px-2 text-left text-sm tabular-nums" /></div>
                  {b.category !== "RESERVE" && <><Progress value={b.amount ? (b.actual / b.amount) * 100 : 0} label={`ניצול ${b.name}`} indicatorClassName={b.actual > b.amount ? "from-danger to-danger" : undefined} /><div className="text-[11px] text-muted-foreground">בפועל בקטגוריה: {formatILS(b.actual)}</div></>}
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>הוצאות חוזרות ועתידיות</CardTitle><CardDescription>הפעלה ידנית בלבד ע״י המנכ״ל. אין תשלום אוטומטי.</CardDescription></CardHeader>
            <CardContent className="space-y-3">
              {templates.map((t) => (
                <div key={t.id} className="flex items-center justify-between gap-2 rounded-xl border p-3 text-sm">
                  <div><div className="font-medium">{t.description}</div><div className="text-xs text-muted-foreground">{formatILS(t.amount)} לחודש · {EXPENSE_CATEGORY_LABEL[t.category]}</div></div>
                  <div className="flex items-center gap-2"><Badge variant={t.isActive ? "success" : "muted"}>{t.isActive ? "פעילה" : "לא פעילה"}</Badge>{canSettings && <Switch checked={t.isActive} disabled={pending} onCheckedChange={(v) => { if (confirm(v ? "להפעיל את ההוצאה החוזרת? תירשם הוצאה חודשית (ללא ביצוע תשלום)." : "להשהות את ההוצאה החוזרת?")) act(() => toggleTemplateAction(t.id, v)); }} aria-label={`הפעלת ${t.description}`} />}</div>
                </div>
              ))}
              <Button size="sm" variant="ghost" onClick={() => setEditing({ id: null, v: { ...empty(), kind: "RECURRING_TEMPLATE" } })}><Plus className="size-4" />תבנית חוזרת</Button>
            </CardContent>
          </Card>
          {canSettings && (
            <Card>
              <CardHeader><CardTitle>הגדרות פיננסיות</CardTitle><CardDescription>שיעורי מס ניתנים לעדכון — לאמת מול רו״ח</CardDescription></CardHeader>
              <CardContent className="grid grid-cols-2 gap-3">
                <Field label="מע״מ (%)" htmlFor="vat"><Input id="vat" type="number" step="0.1" value={Math.round(s.vatRate * 1000) / 10} onChange={(e) => setS({ ...s, vatRate: Number(e.target.value) / 100 })} /></Field>
                <Field label="מס חברות (%)" htmlFor="ct"><Input id="ct" type="number" step="0.1" value={Math.round(s.corporateTaxRate * 1000) / 10} onChange={(e) => setS({ ...s, corporateTaxRate: Number(e.target.value) / 100 })} /></Field>
                <Field label="הון התחלתי (₪)" htmlFor="ic"><Input id="ic" type="number" value={s.initialCapital} onChange={(e) => setS({ ...s, initialCapital: Number(e.target.value) })} /></Field>
                <Field label="סף התראת ליווי עסקי (₪)" htmlFor="bt"><Input id="bt" type="number" value={s.businessCoachingTriggerProfit} onChange={(e) => setS({ ...s, businessCoachingTriggerProfit: Number(e.target.value) })} /></Field>
                <Button className="col-span-2" disabled={pending} onClick={() => act(() => saveFinanceSettingsAction(s))}>שמירה</Button>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent side="right">
          <DialogHeader><DialogTitle>{editing?.v.kind === "RECURRING_TEMPLATE" ? "תבנית הוצאה חוזרת" : editing?.id ? "עריכת הוצאה" : "הוצאה חדשה"}</DialogTitle></DialogHeader>
          {editing && (
            <div className="space-y-3">
              <Field label="קטגוריה" htmlFor="ec"><Select id="ec" value={editing.v.category} onChange={(e) => setEditing({ ...editing, v: { ...editing.v, category: e.target.value } })}>{EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{EXPENSE_CATEGORY_LABEL[c]}</option>)}</Select></Field>
              <Field label="תיאור" htmlFor="ed"><Input id="ed" value={editing.v.description} onChange={(e) => setEditing({ ...editing, v: { ...editing.v, description: e.target.value } })} /></Field>
              <Field label="ספק" htmlFor="ev"><Input id="ev" value={editing.v.vendor} onChange={(e) => setEditing({ ...editing, v: { ...editing.v, vendor: e.target.value } })} /></Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="סכום כולל (₪)" htmlFor="ea"><Input id="ea" type="number" value={editing.v.amount} onChange={(e) => setEditing({ ...editing, v: { ...editing.v, amount: e.target.value, vatAmount: String(Math.round((Number(e.target.value) * s.vatRate / (1 + s.vatRate)) * 100) / 100) } })} /></Field>
                <Field label="מתוכו מע״מ" htmlFor="et"><Input id="et" type="number" value={editing.v.vatAmount} onChange={(e) => setEditing({ ...editing, v: { ...editing.v, vatAmount: e.target.value } })} /></Field>
              </div>
              <Field label="תאריך" htmlFor="ei"><Input id="ei" type="date" value={editing.v.incurredAt} onChange={(e) => setEditing({ ...editing, v: { ...editing.v, incurredAt: e.target.value } })} /></Field>
              <label className="flex items-center justify-between text-sm">עלות ישירה (משתנה לכל לקוח)<Switch checked={editing.v.isDirectCost} onCheckedChange={(v) => setEditing({ ...editing, v: { ...editing.v, isDirectCost: v } })} aria-label="עלות ישירה" /></label>
              <Button className="w-full" disabled={pending} onClick={() => act(() => saveExpenseAction(editing.id, { ...editing.v, amount: Number(editing.v.amount), vatAmount: Number(editing.v.vatAmount), vendor: editing.v.vendor || undefined, category: editing.v.category as never }), () => setEditing(null))}>שמירה</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
