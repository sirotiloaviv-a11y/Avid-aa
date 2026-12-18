"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Archive, Copy, Link2, Merge, PhoneCall, Send, UserCog } from "lucide-react";
import { Button } from "../ui/button";
import { Input, Select, Textarea, Field } from "../ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "../ui/dialog";
import { addLeadNoteAction, archiveLeadAction, assignLeadAction, logCallAction, mergeLeadsAction, sendPaymentLinkAction, updateLeadAction } from "@/lib/actions/crm";
import { STAGES } from "@/lib/crm";
import type { LeadStage } from "@prisma/client";
import { moveLeadAction } from "@/lib/actions/crm";

function useAct() {
  const [pending, start] = useTransition();
  const router = useRouter();
  const run = (fn: () => Promise<{ ok: boolean; error?: string; message?: string }>, after?: () => void) => start(async () => {
    const r = await fn();
    if (r.ok) { if (r.message) toast.success(r.message); after?.(); router.refresh(); } else toast.error(r.error);
  });
  return { pending, run };
}

export function NoteForm({ leadId }: { leadId: string }) {
  const { pending, run } = useAct();
  const [text, setText] = useState("");
  const [type, setType] = useState<"NOTE" | "MESSAGE" | "EMAIL">("NOTE");
  return (
    <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); run(() => addLeadNoteAction(leadId, text, type), () => setText("")); }}>
      <Textarea aria-label="הערה חדשה" placeholder="הוספת הערה, סיכום שיחה או הודעה…" value={text} onChange={(e) => setText(e.target.value)} />
      <div className="flex gap-2">
        <Select aria-label="סוג" value={type} onChange={(e) => setType(e.target.value as never)} className="w-36"><option value="NOTE">הערה</option><option value="MESSAGE">הודעה</option><option value="EMAIL">אימייל</option></Select>
        <Button type="submit" disabled={pending || !text.trim()}><Send />שמירה</Button>
      </div>
    </form>
  );
}

export function StageSelect({ leadId, stage }: { leadId: string; stage: LeadStage }) {
  const { pending, run } = useAct();
  return (
    <Select aria-label="סטטוס הליד" value={stage} disabled={pending} onChange={(e) => run(() => moveLeadAction(leadId, e.target.value as LeadStage))} className="w-48">
      {STAGES.map((s) => <option key={s.key} value={s.key} disabled={s.key === "WON" && stage !== "WON"}>{s.label}</option>)}
    </Select>
  );
}

export function LeadToolbar({ leadId, archived, plans, owners, canAssign, canMerge, canPay }: { leadId: string; archived: boolean; plans: { id: string; name: string; price: string }[]; owners: { id: string; name: string }[]; canAssign: boolean; canMerge: boolean; canPay: boolean }) {
  const { pending, run } = useAct();
  const [link, setLink] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap gap-2">
      <Dialog>
        <DialogTrigger asChild><Button variant="outline"><PhoneCall />תיעוד שיחה</Button></DialogTrigger>
        <DialogContent>
          <DialogHeader><DialogTitle>תיעוד שיחה</DialogTitle><DialogDescription>תמלול נשמר רק אם הלקוח הסכים להקלטה</DialogDescription></DialogHeader>
          <form className="space-y-3" action={(fd) => run(() => logCallAction(leadId, { durationMin: Number(fd.get("d")), outcome: fd.get("o") as never, recordingConsent: fd.get("c") === "on", transcript: String(fd.get("t") ?? "") }))}>
            <Field label="משך (דקות)" htmlFor="d"><Input id="d" name="d" type="number" min={0} defaultValue={5} /></Field>
            <Field label="תוצאה" htmlFor="o"><Select id="o" name="o"><option value="COMPLETED">הושלמה</option><option value="NO_ANSWER">לא ענה</option><option value="BUSY">תפוס</option><option value="VOICEMAIL">תא קולי</option></Select></Field>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="c" />הלקוח הסכים להקלטה ולתמלול</label>
            <Field label="תמלול / סיכום (אופציונלי)" htmlFor="t"><Textarea id="t" name="t" /></Field>
            <Button type="submit" disabled={pending} className="w-full">שמירה</Button>
          </form>
        </DialogContent>
      </Dialog>
      {canPay && (
        <Dialog onOpenChange={() => setLink(null)}>
          <DialogTrigger asChild><Button><Link2 />קישור תשלום</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>יצירת קישור תשלום מאובטח</DialogTitle><DialogDescription>הלקוח משלם בעמוד המאובטח של ספק הסליקה. אין להזין פרטי אשראי במערכת.</DialogDescription></DialogHeader>
            {link ? (
              <div className="space-y-3">
                <Input readOnly value={link} dir="ltr" aria-label="קישור תשלום" />
                <Button className="w-full" onClick={() => { navigator.clipboard.writeText(link); toast.success("הקישור הועתק — שלחו ללקוח לאחר אישורו"); }}><Copy />העתקת קישור</Button>
              </div>
            ) : (
              <form className="space-y-3" action={(fd) => run(async () => { const r = await sendPaymentLinkAction(leadId, String(fd.get("plan")), String(fd.get("coupon") ?? "") || undefined); if (r.ok && r.data) setLink(r.data.url); return r; })}>
                <Field label="מסלול" htmlFor="plan"><Select id="plan" name="plan">{plans.map((p) => <option key={p.id} value={p.id}>{p.name} — ₪{p.price}</option>)}</Select></Field>
                <Field label="קופון (אופציונלי)" htmlFor="coupon"><Input id="coupon" name="coupon" dir="ltr" /></Field>
                <Button type="submit" disabled={pending} className="w-full">יצירת קישור</Button>
              </form>
            )}
          </DialogContent>
        </Dialog>
      )}
      {canAssign && (
        <Select aria-label="העברת ליד לעובד" defaultValue="" onChange={(e) => e.target.value && run(() => assignLeadAction(leadId, e.target.value))} className="w-44">
          <option value="" disabled>העברה לעובד…</option>
          {owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </Select>
      )}
      {canMerge && (
        <Dialog>
          <DialogTrigger asChild><Button variant="outline"><Merge />מיזוג כפילות</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>מיזוג ליד כפול לתוך הליד הזה</DialogTitle><DialogDescription>הדביקו את מזהה הליד הכפול (מופיע בכתובת של כרטיס הליד)</DialogDescription></DialogHeader>
            <form className="space-y-3" action={(fd) => run(() => mergeLeadsAction(leadId, String(fd.get("dup"))))}>
              <Input name="dup" required aria-label="מזהה ליד כפול" dir="ltr" />
              <Button type="submit" variant="destructive" disabled={pending} className="w-full">מיזוג</Button>
            </form>
          </DialogContent>
        </Dialog>
      )}
      <Button variant="ghost" disabled={pending} onClick={() => run(() => archiveLeadAction(leadId, !archived))}><Archive />{archived ? "שחזור מארכיון" : "ארכיון"}</Button>
    </div>
  );
}

export function FollowUpForm({ leadId, value }: { leadId: string; value: string | null }) {
  const { pending, run } = useAct();
  return (
    <form className="flex gap-2" action={(fd) => run(() => updateLeadAction(leadId, { nextFollowUpAt: String(fd.get("f") ?? "") }))}>
      <Input type="datetime-local" name="f" defaultValue={value?.slice(0, 16) ?? ""} aria-label="מועד חזרה" />
      <Button type="submit" variant="outline" disabled={pending}><UserCog />עדכון</Button>
    </form>
  );
}
