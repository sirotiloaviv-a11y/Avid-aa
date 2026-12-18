"use client";
import { useMemo, useState } from "react";
import { ShieldCheck } from "lucide-react";
import type { RoleKey } from "@prisma/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../ui/card";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Input, Field, Select, Textarea } from "../ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "../ui/dialog";
import { useAct } from "../dash/use-act";
import { setPermissionOverrideAction, changeRoleAction, saveOperationalSettingsAction, decideDeletionAction } from "@/lib/actions/settings";

const ROLE_OPTS: [RoleKey, string][] = [["ADMIN", "מנהל מערכת"], ["SALES_MANAGER", "מנהל מכירות"], ["SALES_REP", "איש מכירות"], ["FINANCIAL_COACH", "מלווה כלכלי"], ["DIGITAL_MENTOR", "מדריך דיגיטלי"], ["SUPPORT", "שירות לקוחות"], ["MARKETING_MANAGER", "מנהל שיווק"], ["FINANCE_MANAGER", "מנהל כספים"]];

export function RoleSelect({ userId, role, canAdmin }: { userId: string; role: RoleKey; canAdmin: boolean }) {
  const [pending, act] = useAct();
  return (
    <Select aria-label="תפקיד" className="h-8 w-40 text-sm" value={role} disabled={pending} onChange={(e) => {
      const next = e.target.value as RoleKey;
      if (confirm("שינוי תפקיד מאפס חריגות הרשאה ומנתק את המשתמש. להמשיך?")) act(() => changeRoleAction(userId, next));
      else e.target.value = role;
    }}>
      {ROLE_OPTS.filter(([k]) => k !== "ADMIN" || canAdmin || role === "ADMIN").map(([k, l]) => <option key={k} value={k}>{l}</option>)}
    </Select>
  );
}

type Perm = { key: string; module: string; description: string };
export function PermissionsDialog({ userId, name, roleLabel, rolePerms, overrides, catalog, grantable }: { userId: string; name: string; roleLabel: string; rolePerms: string[]; overrides: { key: string; allow: boolean }[]; catalog: Perm[]; grantable: string[] }) {
  const [pending, act] = useAct();
  const [filter, setFilter] = useState("");
  const ov = new Map(overrides.map((o) => [o.key, o.allow]));
  const groups = useMemo(() => {
    const m = new Map<string, Perm[]>();
    for (const p of catalog) if (!filter || p.description.includes(filter) || p.key.includes(filter)) m.set(p.module, [...(m.get(p.module) ?? []), p]);
    return [...m.entries()];
  }, [catalog, filter]);
  return (
    <Dialog>
      <DialogTrigger asChild><Button size="sm" variant="outline"><ShieldCheck className="size-4" />הרשאות</Button></DialogTrigger>
      <DialogContent side="right" className="max-w-xl">
        <DialogHeader><DialogTitle>הרשאות — {name}</DialogTitle><DialogDescription>תפקיד: {roleLabel}. &quot;ברירת מחדל&quot; = לפי התפקיד. ניתן להעניק רק הרשאות שיש לך.</DialogDescription></DialogHeader>
        <Input aria-label="סינון הרשאות" placeholder="סינון…" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <div className="max-h-[65vh] space-y-4 overflow-y-auto pe-1">
          {groups.map(([mod, perms]) => (
            <section key={mod}>
              <h3 className="mb-1 text-xs font-semibold text-muted-foreground">{mod}</h3>
              <ul className="divide-y rounded-lg border">
                {perms.map((p) => {
                  const fromRole = rolePerms.includes(p.key);
                  const mode = ov.has(p.key) ? (ov.get(p.key) ? "allow" : "deny") : "default";
                  const effective = mode === "default" ? fromRole : mode === "allow";
                  return (
                    <li key={p.key} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                      <div className="min-w-0"><div>{p.description}</div><div className="font-mono text-[11px] text-muted-foreground" dir="ltr">{p.key}</div></div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Badge variant={effective ? "success" : "muted"}>{effective ? "מותר" : "חסום"}</Badge>
                        <Select aria-label={`מצב ${p.description}`} className="h-8 w-32 text-xs" value={mode} disabled={pending} onChange={(e) => act(() => setPermissionOverrideAction(userId, p.key, e.target.value as "default" | "allow" | "deny"))}>
                          <option value="default">ברירת מחדל ({fromRole ? "מותר" : "חסום"})</option>
                          {(grantable.includes(p.key) || mode === "allow") && <option value="allow">הענקה</option>}
                          <option value="deny">חסימה</option>
                        </Select>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

const DAYS = ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ש׳"];
export function OperationalSettings({ initial }: { initial: { companyName: string; telegramReportHour: number; chatStart: number; chatEnd: number; chatDays: number[] } }) {
  const [s, setS] = useState(initial);
  const [pending, act] = useAct();
  return (
    <Card>
      <CardHeader><CardTitle>הגדרות תפעול</CardTitle><CardDescription>שעות פעילות הצ׳אט קובעות מתי נשלחת הודעת &quot;מחוץ לשעות&quot;. הדוח היומי לטלגרם נשלח בשעון ישראל.</CardDescription></CardHeader>
      <CardContent className="space-y-3">
        <Field label="שם החברה" htmlFor="os-n"><Input id="os-n" value={s.companyName} onChange={(e) => setS({ ...s, companyName: e.target.value })} /></Field>
        <Field label="שעת דוח טלגרם יומי" htmlFor="os-t"><Input id="os-t" type="number" min={0} max={23} value={s.telegramReportHour} onChange={(e) => setS({ ...s, telegramReportHour: Number(e.target.value) })} /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="צ׳אט — משעה" htmlFor="os-s"><Input id="os-s" type="number" min={0} max={23} value={s.chatStart} onChange={(e) => setS({ ...s, chatStart: Number(e.target.value) })} /></Field>
          <Field label="עד שעה" htmlFor="os-e"><Input id="os-e" type="number" min={1} max={24} value={s.chatEnd} onChange={(e) => setS({ ...s, chatEnd: Number(e.target.value) })} /></Field>
        </div>
        <fieldset><legend className="mb-1 text-sm font-medium">ימי פעילות</legend><div className="flex flex-wrap gap-1">{DAYS.map((d, i) => { const on = s.chatDays.includes(i); return <button key={d} type="button" aria-pressed={on} onClick={() => setS({ ...s, chatDays: on ? s.chatDays.filter((x) => x !== i) : [...s.chatDays, i].sort() })} className={`size-9 rounded-lg border text-sm ${on ? "border-primary bg-primary text-primary-foreground" : ""}`}>{d}</button>; })}</div></fieldset>
        <Button className="w-full" disabled={pending} onClick={() => act(() => saveOperationalSettingsAction(s))}>שמירה</Button>
      </CardContent>
    </Card>
  );
}

export function DeletionDecision({ id }: { id: string }) {
  const [pending, act] = useAct();
  const [note, setNote] = useState("");
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="outline">טיפול</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>בקשת מחיקת מידע</DialogTitle><DialogDescription>אישור הוא פעולה בלתי הפיכה: מידע פיננסי אישי נמחק, פרטי הזיהוי ממוסכים והחשבון מושבת.</DialogDescription></DialogHeader>
        <Field label="הערה (חובה בדחייה)" htmlFor="dd-n"><Textarea id="dd-n" rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <div className="flex gap-2">
          <Button variant="destructive" className="flex-1" disabled={pending} onClick={() => confirm("לאשר מחיקה בלתי הפיכה?") && act(() => decideDeletionAction(id, true, note || undefined), () => setOpen(false))}>אישור ומחיקה</Button>
          <Button variant="outline" className="flex-1" disabled={pending} onClick={() => act(() => decideDeletionAction(id, false, note), () => setOpen(false))}>דחייה</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
