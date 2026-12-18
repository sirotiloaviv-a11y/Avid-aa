"use client";
import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../ui/card";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Input, Textarea, Field } from "../ui/input";
import { Switch } from "../ui/misc";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "../ui/dialog";
import { useAct } from "../dash/use-act";
import { savePlanAction, createCouponAction, toggleCouponAction, staffSubscriptionAction, requestRefundAction, decideRefundAction, retryEventAction, runReconcileAction } from "@/lib/actions/billing";
import { formatILS } from "@/lib/money";
import { formatDate } from "@/lib/utils";

type Plan = { id: string; name: string; tagline: string; monthlyPrice: number; benefits: string[]; isActive: boolean; subscribers: number };

function PlanDialog({ plan }: { plan: Plan }) {
  const [p, setP] = useState(plan);
  const [open, setOpen] = useState(false);
  const [pending, act] = useAct();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="outline"><Pencil className="size-4" />עריכה</Button></DialogTrigger>
      <DialogContent side="right">
        <DialogHeader><DialogTitle>עריכת מסלול</DialogTitle><DialogDescription>שינוי מחיר חל על מצטרפים חדשים; מנויים קיימים שומרים על מחיר ההצטרפות.</DialogDescription></DialogHeader>
        <div className="space-y-3">
          <Field label="שם" htmlFor="pn"><Input id="pn" value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} /></Field>
          <Field label="תיאור קצר" htmlFor="pt"><Input id="pt" value={p.tagline} onChange={(e) => setP({ ...p, tagline: e.target.value })} /></Field>
          <Field label="מחיר חודשי כולל מע״מ (₪)" htmlFor="pp"><Input id="pp" type="number" value={p.monthlyPrice} onChange={(e) => setP({ ...p, monthlyPrice: Number(e.target.value) })} /></Field>
          <Field label="הטבות (שורה לכל הטבה)" htmlFor="pb"><Textarea id="pb" rows={6} value={p.benefits.join("\n")} onChange={(e) => setP({ ...p, benefits: e.target.value.split("\n") })} /></Field>
          <label className="flex items-center justify-between text-sm">פעיל למכירה<Switch checked={p.isActive} onCheckedChange={(v) => setP({ ...p, isActive: v })} aria-label="פעיל" /></label>
          <Button className="w-full" disabled={pending} onClick={() => act(() => savePlanAction(p.id, { ...p, benefits: p.benefits.map((b) => b.trim()).filter(Boolean) }), () => setOpen(false))}>שמירה</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function PlansEditor({ plans, canEdit }: { plans: Plan[]; canEdit: boolean }) {
  return (
    <div className="grid gap-3 md:grid-cols-3">
      {plans.map((p) => (
        <Card key={p.id} className={p.isActive ? "" : "opacity-60"}>
          <CardHeader><CardTitle className="flex items-center justify-between">{p.name}{!p.isActive && <Badge variant="muted">לא פעיל</Badge>}</CardTitle><CardDescription>{p.tagline}</CardDescription></CardHeader>
          <CardContent className="space-y-3">
            <div className="font-display text-3xl font-bold tabular-nums">{formatILS(p.monthlyPrice)}<span className="text-sm font-normal text-muted-foreground"> / חודש</span></div>
            <div className="text-xs text-muted-foreground">{p.subscribers} מנויים פעילים</div>
            <ul className="list-disc space-y-0.5 pr-4 text-sm">{p.benefits.map((b) => <li key={b}>{b}</li>)}</ul>
            {canEdit && <PlanDialog plan={p} />}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export function CouponsPanel({ coupons, canEdit }: { coupons: { id: string; code: string; percentOff: number | null; amountOff: number | null; redemptions: number; maxRedemptions: number | null; validUntil: string | null; isActive: boolean }[]; canEdit: boolean }) {
  const [c, setC] = useState({ code: "", type: "percent", value: "", max: "", until: "" });
  const [pending, act] = useAct();
  return (
    <Card>
      <CardHeader><CardTitle>קופונים</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        {coupons.map((x) => (
          <div key={x.id} className="flex items-center justify-between rounded-xl border p-2 text-sm">
            <div><span className="font-mono font-semibold" dir="ltr">{x.code}</span> · {x.percentOff ? `${x.percentOff}%` : formatILS(x.amountOff ?? 0)}<div className="text-[11px] text-muted-foreground">{x.redemptions}{x.maxRedemptions ? `/${x.maxRedemptions}` : ""} מימושים{x.validUntil ? ` · עד ${formatDate(x.validUntil)}` : ""}</div></div>
            {canEdit && <Switch checked={x.isActive} onCheckedChange={(v) => act(() => toggleCouponAction(x.id, v))} aria-label={`הפעלת ${x.code}`} />}
          </div>
        ))}
        {canEdit && (
          <div className="grid grid-cols-2 gap-2 border-t pt-3">
            <Input aria-label="קוד" placeholder="קוד (WELCOME10)" dir="ltr" value={c.code} onChange={(e) => setC({ ...c, code: e.target.value })} className="col-span-2" />
            <select aria-label="סוג הנחה" value={c.type} onChange={(e) => setC({ ...c, type: e.target.value })} className="h-10 rounded-xl border bg-background px-2 text-sm"><option value="percent">אחוז</option><option value="amount">סכום ₪</option></select>
            <Input aria-label="ערך" type="number" placeholder="ערך" value={c.value} onChange={(e) => setC({ ...c, value: e.target.value })} />
            <Input aria-label="מקסימום מימושים" type="number" placeholder="מקס׳ מימושים" value={c.max} onChange={(e) => setC({ ...c, max: e.target.value })} />
            <Input aria-label="בתוקף עד" type="date" value={c.until} onChange={(e) => setC({ ...c, until: e.target.value })} />
            <Button className="col-span-2" size="sm" disabled={pending || !c.code || !c.value} onClick={() => act(() => createCouponAction({ code: c.code, ...(c.type === "percent" ? { percentOff: Number(c.value) } : { amountOff: Number(c.value) }), maxRedemptions: c.max ? Number(c.max) : undefined, validUntil: c.until || undefined }), () => setC({ code: "", type: "percent", value: "", max: "", until: "" }))}><Plus className="size-4" />יצירת קופון</Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function SubActions({ id, status }: { id: string; status: string }) {
  const [pending, act] = useAct();
  return (
    <div className="flex gap-1">
      {status === "ACTIVE" && <Button size="sm" variant="ghost" disabled={pending} onClick={() => act(() => staffSubscriptionAction(id, "pause"))}>הקפאה</Button>}
      {status === "PAUSED" && <Button size="sm" variant="ghost" disabled={pending} onClick={() => act(() => staffSubscriptionAction(id, "resume"))}>חידוש</Button>}
      {(status === "ACTIVE" || status === "PAST_DUE" || status === "PAUSED") && <Button size="sm" variant="ghost" className="text-danger" disabled={pending} onClick={() => { const r = prompt("סיבת ביטול (לבקשת הלקוח):"); if (r !== null) act(() => staffSubscriptionAction(id, "cancel", r || undefined)); }}>ביטול</Button>}
    </div>
  );
}

export function RefundRequest({ paymentId, max }: { paymentId: string; max: number }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(String(max));
  const [reason, setReason] = useState("");
  const [pending, act] = useAct();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="ghost">בקשת החזר</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>בקשת החזר</DialogTitle><DialogDescription>הבקשה תועבר לאישור המנכ״ל לפני ביצוע מול ספק הסליקה.</DialogDescription></DialogHeader>
        <Field label={`סכום (עד ${formatILS(max)})`} htmlFor="ra"><Input id="ra" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        <Field label="סיבה" htmlFor="rr"><Textarea id="rr" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        <Button disabled={pending} onClick={() => act(() => requestRefundAction(paymentId, amount, reason), () => setOpen(false))}>שליחה לאישור</Button>
      </DialogContent>
    </Dialog>
  );
}

export function RefundDecision({ id }: { id: string }) {
  const [pending, act] = useAct();
  return <div className="flex gap-1"><Button size="sm" variant="success" disabled={pending} onClick={() => { if (confirm("לאשר ולבצע את ההחזר מול ספק הסליקה?")) act(() => decideRefundAction(id, true)); }}>אישור</Button><Button size="sm" variant="ghost" disabled={pending} onClick={() => act(() => decideRefundAction(id, false))}>דחייה</Button></div>;
}

export function RetryEvent({ id }: { id: string }) {
  const [pending, act] = useAct();
  return <Button size="sm" variant="outline" disabled={pending} onClick={() => act(() => retryEventAction(id))}>הרצה מחדש</Button>;
}

export function ReconcileButton() {
  const [res, setRes] = useState<{ stalePending: number; failedEvents: number; unfulfilled: number; checkedAt: string } | null>(null);
  const [pending, act] = useAct();
  return (
    <div className="space-y-2">
      <Button size="sm" disabled={pending} onClick={() => act(() => runReconcileAction(), (r) => { if (r.ok && r.data) setRes(r.data); })}>הרצת בדיקת התאמות</Button>
      {res && <ul className="space-y-1 text-sm"><li>תשלומים תקועים מעל 24 שעות: <b>{res.stalePending}</b></li><li>אירועים שנכשלו: <b>{res.failedEvents}</b></li><li>תשלומים ללא הפעלת מנוי: <b>{res.unfulfilled}</b></li></ul>}
    </div>
  );
}
