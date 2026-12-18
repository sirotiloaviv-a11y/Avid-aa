"use client";
import { useState } from "react";
import { UserPlus, Pencil, Ban, CheckCircle, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Button } from "../ui/button";
import { Input, Select, Field } from "../ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "../ui/dialog";
import { useAct } from "../dash/use-act";
import { inviteEmployeeAction, updateEmployeeAction, setEmployeeAccessAction, decideLeaveAction, addShiftAction, deleteShiftAction } from "@/lib/actions/hr";

type Opt = { id: string; name: string };
const ROLES = [["SALES_REP", "איש מכירות"], ["SALES_MANAGER", "מנהל מכירות"], ["FINANCIAL_COACH", "מלווה כלכלי"], ["DIGITAL_MENTOR", "מדריך דיגיטלי"], ["SUPPORT", "שירות לקוחות"], ["MARKETING_MANAGER", "מנהל שיווק"], ["FINANCE_MANAGER", "מנהל כספים"], ["ADMIN", "מנהל מערכת"]] as const;
const MODELS = [["NONE", "ללא"], ["FIXED", "סכום קבוע"], ["PERCENT", "אחוז"], ["TIERED", "מדורג"]] as const;

export function InviteDialog({ departments, managers }: { departments: Opt[]; managers: Opt[] }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ firstName: "", lastName: "", email: "", phone: "", role: "SALES_REP", departmentId: departments[0]?.id ?? "", title: "", managerId: "", baseSalary: "0", startDate: new Date().toISOString().slice(0, 10), commissionModel: "NONE" });
  const [pending, act] = useAct();
  const set = (k: keyof typeof f, v: string) => setF({ ...f, [k]: v });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button><UserPlus className="size-4" />הזמנת עובד</Button></DialogTrigger>
      <DialogContent side="right">
        <DialogHeader><DialogTitle>הזמנת עובד חדש</DialogTitle><DialogDescription>יישלח קישור חד-פעמי להגדרת סיסמה (במצב Sandbox — נשמר בדואר היוצא).</DialogDescription></DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <Field label="שם פרטי" htmlFor="if"><Input id="if" value={f.firstName} onChange={(e) => set("firstName", e.target.value)} /></Field>
          <Field label="שם משפחה" htmlFor="il"><Input id="il" value={f.lastName} onChange={(e) => set("lastName", e.target.value)} /></Field>
          <div className="col-span-2"><Field label="אימייל" htmlFor="ie"><Input id="ie" dir="ltr" type="email" value={f.email} onChange={(e) => set("email", e.target.value)} /></Field></div>
          <Field label="טלפון" htmlFor="ip"><Input id="ip" dir="ltr" value={f.phone} onChange={(e) => set("phone", e.target.value)} /></Field>
          <Field label="תפקיד במערכת" htmlFor="ir"><Select id="ir" value={f.role} onChange={(e) => set("role", e.target.value)}>{ROLES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
          <Field label="מחלקה" htmlFor="id"><Select id="id" value={f.departmentId} onChange={(e) => set("departmentId", e.target.value)}>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></Field>
          <Field label="תואר" htmlFor="it"><Input id="it" value={f.title} onChange={(e) => set("title", e.target.value)} /></Field>
          <Field label="מנהל ישיר" htmlFor="im"><Select id="im" value={f.managerId} onChange={(e) => set("managerId", e.target.value)}><option value="">—</option>{managers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select></Field>
          <Field label="תאריך התחלה" htmlFor="is"><Input id="is" type="date" value={f.startDate} onChange={(e) => set("startDate", e.target.value)} /></Field>
          <Field label="שכר בסיס (₪)" htmlFor="ib"><Input id="ib" type="number" value={f.baseSalary} onChange={(e) => set("baseSalary", e.target.value)} /></Field>
          <Field label="מודל עמלה" htmlFor="ic"><Select id="ic" value={f.commissionModel} onChange={(e) => set("commissionModel", e.target.value)}>{MODELS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
          <Button className="col-span-2" disabled={pending} onClick={() => act(() => inviteEmployeeAction(f as never), () => setOpen(false))}>שליחת הזמנה</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

type Emp = { id: string; name: string; status: string; title: string; departmentId: string; managerId: string | null; baseSalary: number; commissionModel: string; commissionFixed: number; commissionPct: number; maxClients: number; roundRobinWeight: number };

export function EmployeeRowActions({ emp, departments, managers }: { emp: Emp; departments: Opt[]; managers: Opt[] }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(emp);
  const [pending, act] = useAct();
  return (
    <div className="flex gap-1">
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild><Button size="icon" variant="ghost" aria-label={`עריכת ${emp.name}`}><Pencil className="size-4" /></Button></DialogTrigger>
        <DialogContent side="right">
          <DialogHeader><DialogTitle>{emp.name}</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2"><Field label="תואר" htmlFor="et"><Input id="et" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field></div>
            <Field label="מחלקה" htmlFor="ed"><Select id="ed" value={f.departmentId} onChange={(e) => setF({ ...f, departmentId: e.target.value })}>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></Field>
            <Field label="מנהל ישיר" htmlFor="em"><Select id="em" value={f.managerId ?? ""} onChange={(e) => setF({ ...f, managerId: e.target.value || null })}><option value="">—</option>{managers.filter((m) => m.id !== emp.id).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select></Field>
            <Field label="שכר בסיס" htmlFor="eb"><Input id="eb" type="number" value={f.baseSalary} onChange={(e) => setF({ ...f, baseSalary: Number(e.target.value) })} /></Field>
            <Field label="מודל עמלה" htmlFor="ec"><Select id="ec" value={f.commissionModel} onChange={(e) => setF({ ...f, commissionModel: e.target.value })}>{MODELS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
            <Field label="עמלה קבועה (₪)" htmlFor="efx"><Input id="efx" type="number" value={f.commissionFixed} onChange={(e) => setF({ ...f, commissionFixed: Number(e.target.value) })} /></Field>
            <Field label="עמלה (%)" htmlFor="epc"><Input id="epc" type="number" value={f.commissionPct} onChange={(e) => setF({ ...f, commissionPct: Number(e.target.value) })} /></Field>
            <Field label="מקס׳ לקוחות (מלווים)" htmlFor="emx"><Input id="emx" type="number" value={f.maxClients} onChange={(e) => setF({ ...f, maxClients: Number(e.target.value) })} /></Field>
            <Field label="משקל Round Robin" htmlFor="erw"><Input id="erw" type="number" value={f.roundRobinWeight} onChange={(e) => setF({ ...f, roundRobinWeight: Number(e.target.value) })} /></Field>
            <Button className="col-span-2" disabled={pending} onClick={() => act(() => updateEmployeeAction(emp.id, f as never), () => setOpen(false))}>שמירה</Button>
          </div>
        </DialogContent>
      </Dialog>
      {emp.status === "TERMINATED"
        ? <Button size="icon" variant="ghost" aria-label={`הפעלת גישה ל${emp.name}`} disabled={pending} onClick={() => act(() => setEmployeeAccessAction(emp.id, true))}><CheckCircle className="size-4 text-success" /></Button>
        : <Button size="icon" variant="ghost" aria-label={`חסימת גישה ל${emp.name}`} disabled={pending} onClick={() => { if (confirm(`לחסום את הגישה של ${emp.name}? כל החיבורים ינותקו מיד.`)) act(() => setEmployeeAccessAction(emp.id, false)); }}><Ban className="size-4 text-danger" /></Button>}
    </div>
  );
}

export function LeaveDecision({ id }: { id: string }) {
  const [pending, act] = useAct();
  return <div className="flex gap-1"><Button size="sm" variant="success" disabled={pending} onClick={() => act(() => decideLeaveAction(id, true))}>אישור</Button><Button size="sm" variant="ghost" disabled={pending} onClick={() => act(() => decideLeaveAction(id, false))}>דחייה</Button></div>;
}

export function ShiftForm({ employees }: { employees: Opt[] }) {
  const today = new Date().toISOString().slice(0, 10);
  const [f, setF] = useState({ employeeId: employees[0]?.id ?? "", date: today, start: "09:00", end: "17:00", note: "" });
  const [pending, act] = useAct();
  const iso = (d: string, t: string) => new Date(`${d}T${t}:00`).toISOString();
  return (
    <Card><CardHeader><CardTitle>הוספת משמרת</CardTitle></CardHeader><CardContent className="space-y-3">
      <Field label="עובד" htmlFor="se"><Select id="se" value={f.employeeId} onChange={(e) => setF({ ...f, employeeId: e.target.value })}>{employees.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select></Field>
      <Field label="תאריך" htmlFor="sd"><Input id="sd" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
      <div className="grid grid-cols-2 gap-2"><Field label="משעה" htmlFor="ss"><Input id="ss" type="time" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} /></Field><Field label="עד" htmlFor="sn"><Input id="sn" type="time" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} /></Field></div>
      <Field label="הערה" htmlFor="so"><Input id="so" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
      <Button disabled={pending} onClick={() => act(() => addShiftAction(f.employeeId, iso(f.date, f.start), iso(f.date, f.end), f.note))}>הוספה</Button>
    </CardContent></Card>
  );
}

export function DeleteShift({ id }: { id: string }) {
  const [pending, act] = useAct();
  return <Button size="icon" variant="ghost" aria-label="מחיקת משמרת" disabled={pending} onClick={() => act(() => deleteShiftAction(id))}><Trash2 className="size-4" /></Button>;
}
