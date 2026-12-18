"use client";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Button } from "../ui/button";
import { Input, Select, Field } from "../ui/input";
import { useAct } from "../dash/use-act";
import { saveGoalAction, deleteGoalAction } from "@/lib/actions/goals";

export function GoalForm({ employees, metrics, periods }: { employees: { id: string; name: string }[]; metrics: [string, string][]; periods: [string, string][] }) {
  const [f, setF] = useState({ metric: "REVENUE", period: "MONTHLY", target: "", employeeId: "" });
  const [pending, act] = useAct();
  return (
    <Card><CardHeader><CardTitle>יעד חדש</CardTitle></CardHeader><CardContent className="space-y-3">
      <Field label="מדד" htmlFor="gm"><Select id="gm" value={f.metric} onChange={(e) => setF({ ...f, metric: e.target.value })}>{metrics.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
      <Field label="תקופה" htmlFor="gp"><Select id="gp" value={f.period} onChange={(e) => setF({ ...f, period: e.target.value })}>{periods.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
      <Field label="יעד" htmlFor="gt" hint={f.metric === "CONVERSION" ? "באחוזים" : f.metric === "REVENUE" || f.metric === "PROFIT" ? "בש״ח" : undefined}><Input id="gt" type="number" value={f.target} onChange={(e) => setF({ ...f, target: e.target.value })} /></Field>
      <Field label="עובד (לא חובה)" htmlFor="ge"><Select id="ge" value={f.employeeId} onChange={(e) => setF({ ...f, employeeId: e.target.value })}><option value="">יעד חברה</option>{employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</Select></Field>
      <Button disabled={pending || !f.target} onClick={() => act(() => saveGoalAction({ ...f, target: Number(f.target), employeeId: f.employeeId || undefined }), () => setF({ ...f, target: "" }))}>שמירה</Button>
    </CardContent></Card>
  );
}

export function DeleteGoal({ id }: { id: string }) {
  const [pending, act] = useAct();
  return <Button size="icon" variant="ghost" aria-label="מחיקת יעד" disabled={pending} onClick={() => act(() => deleteGoalAction(id))}><Trash2 className="size-3.5" /></Button>;
}
