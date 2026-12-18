"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { CalendarDays, Columns3, Download, Plus, Shuffle, Table2, Upload } from "lucide-react";
import { Button } from "../ui/button";
import { Input, Select, Field } from "../ui/input";
import { Tabs, TabsList, TabsTrigger } from "../ui/misc";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "../ui/dialog";
import { STAGES, SOURCE_LABEL } from "@/lib/crm";
import { autoAssignAction, createLeadAction, importLeadsCsvAction } from "@/lib/actions/crm";

export function CrmToolbar({ owners, plans, canAssign, canImport }: { owners: { id: string; name: string }[]; plans: { id: string; name: string }[]; canAssign: boolean; canImport: boolean }) {
  const sp = useSearchParams();
  const router = useRouter();
  const [pending, start] = useTransition();
  const set = (k: string, v: string) => { const p = new URLSearchParams(sp); if (v) p.set(k, v); else p.delete(k); router.push(`/dashboard/crm?${p}`); };
  const view = sp.get("view") ?? "kanban";
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <Tabs value={view} onValueChange={(v) => set("view", v)}>
        <TabsList>
          <TabsTrigger value="kanban"><Columns3 />Kanban</TabsTrigger>
          <TabsTrigger value="table"><Table2 />טבלה</TabsTrigger>
          <TabsTrigger value="calendar"><CalendarDays />יומן</TabsTrigger>
        </TabsList>
      </Tabs>
      <Input type="search" placeholder="חיפוש שם / טלפון…" defaultValue={sp.get("q") ?? ""} onKeyDown={(e) => e.key === "Enter" && set("q", (e.target as HTMLInputElement).value)} className="w-48" aria-label="חיפוש מתקדם" />
      {owners.length > 0 && (
        <Select aria-label="סינון לפי עובד" value={sp.get("owner") ?? ""} onChange={(e) => set("owner", e.target.value)} className="w-40">
          <option value="">כל העובדים</option><option value="none">לא משויכים</option>
          {owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </Select>
      )}
      <Select aria-label="סינון לפי סטטוס" value={sp.get("stage") ?? ""} onChange={(e) => set("stage", e.target.value)} className="w-40">
        <option value="">כל הסטטוסים</option>{STAGES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
      </Select>
      <Select aria-label="סינון לפי מקור" value={sp.get("source") ?? ""} onChange={(e) => set("source", e.target.value)} className="w-36">
        <option value="">כל המקורות</option>{Object.entries(SOURCE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </Select>
      <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={sp.get("archived") === "1"} onChange={(e) => set("archived", e.target.checked ? "1" : "")} />ארכיון</label>
      <div className="mr-auto flex gap-2">
        {canAssign && <Button variant="outline" disabled={pending} onClick={() => start(async () => { const r = await autoAssignAction(); if (r.ok) toast.success(`חולקו ${r.data} לידים`); else toast.error(r.error); })}><Shuffle />Round Robin</Button>}
        {canImport && <ImportDialog />}
        {canImport && <Button variant="outline" asChild><a href={`/api/crm/export?${sp}`}><Download />ייצוא Excel</a></Button>}
        <NewLeadDialog plans={plans} />
      </div>
    </div>
  );
}

function NewLeadDialog({ plans }: { plans: { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button><Plus />ליד חדש</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>יצירת ליד</DialogTitle><DialogDescription>הליד יוקצה אוטומטית לפי Round Robin</DialogDescription></DialogHeader>
        <form className="grid grid-cols-2 gap-3" action={(fd) => start(async () => {
          const r = await createLeadAction(Object.fromEntries(fd) as never);
          if (!r.ok) return void toast.error(r.error);
          toast.success(r.message);
          if (r.data?.possibleDuplicateId) toast.warning("שימו לב: קיים ליד עם טלפון דומה — אפשר למזג מכרטיס הליד");
          setOpen(false);
          router.push(`/dashboard/crm/${r.data?.id}`);
        })}>
          <Field label="שם פרטי" htmlFor="firstName"><Input id="firstName" name="firstName" required /></Field>
          <Field label="שם משפחה" htmlFor="lastName"><Input id="lastName" name="lastName" required /></Field>
          <Field label="טלפון" htmlFor="phone"><Input id="phone" name="phone" required dir="ltr" /></Field>
          <Field label="אימייל" htmlFor="email"><Input id="email" name="email" type="email" dir="ltr" /></Field>
          <Field label="מקור" htmlFor="source"><Select id="source" name="source">{Object.entries(SOURCE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
          <Field label="מסלול מבוקש" htmlFor="requestedPlanId"><Select id="requestedPlanId" name="requestedPlanId"><option value="">—</option>{plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
          <div className="col-span-2"><Field label="מטרות" htmlFor="goals"><Input id="goals" name="goals" /></Field></div>
          <label className="col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" name="marketingConsent" value="true" />הליד הסכים לקבל הודעות שיווקיות</label>
          <Button type="submit" disabled={pending} className="col-span-2">שמירה</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ImportDialog() {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="outline"><Upload />ייבוא CSV</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>ייבוא לידים מ-CSV</DialogTitle><DialogDescription>עמודות: firstName, lastName, phone, email, source. כפילויות לפי טלפון ידולגו.</DialogDescription></DialogHeader>
        <input type="file" accept=".csv,text/csv" aria-label="קובץ CSV" onChange={(e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          start(async () => {
            const r = await importLeadsCsvAction(await f.text());
            if (r.ok) { toast.success(`יובאו ${r.data?.created} לידים, דולגו ${r.data?.skipped}`); setOpen(false); } else toast.error(r.error);
          });
        }} disabled={pending} />
      </DialogContent>
    </Dialog>
  );
}
