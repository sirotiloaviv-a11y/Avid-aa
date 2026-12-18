"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { LogOut, Shield, LifeBuoy, FileText, Trash2, Pause, Play, XCircle, ArrowLeftRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Avatar, Switch } from "../ui/misc";
import { Input, Textarea, Select, Field } from "../ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "../ui/dialog";
import { cancelMySubscriptionAction, pauseMySubscriptionAction, resumeMySubscriptionAction, changeMyPlanAction, openTicketAction, setConsentAction, requestDataDeletionAction } from "@/lib/actions/customer";
import { logoutAction } from "@/lib/actions/auth";
import { formatILS } from "@/lib/money";
import { formatDate } from "@/lib/utils";

type Sub = { id: string; status: string; planId: string; planName: string; price: number; periodEnd: string | null; nextBillingAt: string | null; cancelAtPeriodEnd: boolean; pausedUntil: string | null };
const SUB_ST: Record<string, { l: string; v: "success" | "warning" | "danger" | "muted" }> = { ACTIVE: { l: "פעיל", v: "success" }, PAST_DUE: { l: "תשלום נכשל", v: "danger" }, PAUSED: { l: "מוקפא", v: "warning" }, CANCELED: { l: "בוטל", v: "muted" } };
const T_ST: Record<string, string> = { NEW: "חדשה", IN_PROGRESS: "בטיפול", WAITING_CUSTOMER: "ממתינה לך", ESCALATED: "הועברה לטיפול בכיר", RESOLVED: "נפתרה", CLOSED: "סגורה" };
const TOPICS = [["GENERAL", "כללי"], ["PAYMENT", "תשלום"], ["SUBSCRIPTION", "מנוי"], ["COURSE", "קורס"], ["TECHNICAL", "תקלה טכנית"], ["COACH", "מלווה"], ["REFUND", "החזר"], ["CANCELLATION", "ביטול"]] as const;

type R = { ok: boolean; error?: string; message?: string };

export function ProfileView({ user, sub, plans, achievements, tickets, invoices, consents, deletionPending }: {
  user: { first: string; last: string; avatar: string | null; email: string; phone: string | null; twoFactor: boolean };
  sub: Sub | null; plans: { id: string; name: string; price: number }[];
  achievements: { key: string; label: string; emoji: string; description: string; earned: boolean }[];
  tickets: { id: string; subject: string; status: string; createdAt: string }[];
  invoices: { id: string; number: string; amount: number; issuedAt: string; url: string | null }[];
  consents: { MARKETING: boolean; AI_PROCESSING: boolean }; deletionPending: boolean;
}) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [ticket, setTicket] = useState({ topic: "GENERAL", subject: "", body: "" });
  const [ticketOpen, setTicketOpen] = useState(false);
  const run = (p: Promise<R>, after?: () => void) => start(async () => { const r = await p; if (r.ok) { toast.success(r.message ?? "נשמר"); after?.(); router.refresh(); } else toast.error(r.error); });

  return (
    <div className="space-y-4">
      <section className="flex items-center gap-3">
        <Avatar src={user.avatar} first={user.first} last={user.last} className="size-16" />
        <div><h1 className="font-display text-2xl font-bold">{user.first} {user.last}</h1><p className="text-sm text-muted-foreground" dir="ltr">{user.email}</p></div>
      </section>

      <Card id="plan">
        <CardHeader><CardTitle className="text-base">המנוי שלי</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {sub ? (
            <>
              <div className="flex items-center justify-between"><div><div className="font-semibold">{sub.planName}</div><div className="text-sm text-muted-foreground">{formatILS(sub.price)} לחודש</div></div><Badge variant={SUB_ST[sub.status]?.v ?? "muted"}>{SUB_ST[sub.status]?.l ?? sub.status}</Badge></div>
              {sub.status === "ACTIVE" && sub.nextBillingAt && <p className="text-xs text-muted-foreground">החיוב הבא: {formatDate(sub.nextBillingAt)}</p>}
              {sub.status === "CANCELED" && sub.periodEnd && <p className="text-xs text-muted-foreground">הגישה נשמרת עד {formatDate(sub.periodEnd)}. לא יבוצעו חיובים נוספים.</p>}
              {sub.status === "PAUSED" && sub.pausedUntil && <p className="text-xs text-muted-foreground">מוקפא עד {formatDate(sub.pausedUntil)}</p>}
              {sub.status === "PAST_DUE" && <p className="text-xs text-danger">החיוב האחרון נכשל. ננסה שוב אוטומטית; אפשר לפנות לתמיכה לעדכון אמצעי תשלום.</p>}
              <div className="flex flex-wrap gap-2">
                {(sub.status === "ACTIVE" || sub.status === "PAST_DUE") && (
                  <Dialog>
                    <DialogTrigger asChild><Button size="sm" variant="outline"><ArrowLeftRight className="size-4" />החלפת מסלול</Button></DialogTrigger>
                    <DialogContent>
                      <DialogHeader><DialogTitle>החלפת מסלול</DialogTitle><DialogDescription>המחיר החדש ייכנס לתוקף מהחיוב הבא.</DialogDescription></DialogHeader>
                      <div className="grid gap-2">{plans.map((p) => <Button key={p.id} variant={p.id === sub.planId ? "secondary" : "outline"} disabled={pending || p.id === sub.planId} onClick={() => run(changeMyPlanAction(sub.id, p.id))}>{p.name} · {formatILS(p.price)}</Button>)}</div>
                    </DialogContent>
                  </Dialog>
                )}
                {sub.status === "ACTIVE" && <Button size="sm" variant="outline" disabled={pending} onClick={() => run(pauseMySubscriptionAction(sub.id, 1))}><Pause className="size-4" />הקפאה לחודש</Button>}
                {sub.status === "PAUSED" && <Button size="sm" variant="success" disabled={pending} onClick={() => run(resumeMySubscriptionAction(sub.id))}><Play className="size-4" />חידוש מנוי</Button>}
                {sub.status !== "CANCELED" && (
                  <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
                    <DialogTrigger asChild><Button size="sm" variant="ghost" className="text-danger"><XCircle className="size-4" />ביטול מנוי</Button></DialogTrigger>
                    <DialogContent>
                      <DialogHeader><DialogTitle>ביטול המנוי</DialogTitle><DialogDescription>הביטול מיידי ולא יבוצעו חיובים נוספים. הגישה נשמרת עד סוף התקופה ששולמה.</DialogDescription></DialogHeader>
                      <Field label="נשמח לדעת למה (לא חובה)" htmlFor="reason"><Textarea id="reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={500} /></Field>
                      <p className="text-xs text-muted-foreground">אם הסיבה היא תקופה עמוסה — אפשר גם להקפיא לחודש במקום. זו רק אפשרות; הבחירה שלך.</p>
                      <div className="flex gap-2"><Button variant="destructive" className="flex-1" disabled={pending} onClick={() => run(cancelMySubscriptionAction(sub.id, reason || undefined), () => setCancelOpen(false))}>אישור ביטול</Button><Button variant="outline" onClick={() => setCancelOpen(false)}>חזרה</Button></div>
                    </DialogContent>
                  </Dialog>
                )}
                {sub.status === "CANCELED" && <Button size="sm" asChild><Link href="/app/subscribe">הצטרפות מחדש</Link></Button>}
              </div>
            </>
          ) : <Button asChild><Link href="/app/subscribe">בחירת מסלול</Link></Button>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">ההישגים שלי</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-4 gap-2">
          {achievements.map((a) => (
            <div key={a.key} title={a.description} className={`flex flex-col items-center rounded-xl p-2 text-center ${a.earned ? "bg-success/10" : "opacity-40 grayscale"}`}>
              <span className="text-2xl" aria-hidden>{a.emoji}</span><span className="mt-1 text-[11px] leading-tight">{a.label}</span><span className="sr-only">{a.earned ? "הושג" : "טרם הושג"}: {a.description}</span>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between"><CardTitle className="flex items-center gap-2 text-base"><LifeBuoy className="size-4" />פניות לתמיכה</CardTitle>
          <Dialog open={ticketOpen} onOpenChange={setTicketOpen}>
            <DialogTrigger asChild><Button size="sm">פנייה חדשה</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>פנייה חדשה</DialogTitle></DialogHeader>
              <div className="grid gap-3">
                <Field label="נושא" htmlFor="tp"><Select id="tp" value={ticket.topic} onChange={(e) => setTicket({ ...ticket, topic: e.target.value })}>{TOPICS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
                <Field label="כותרת" htmlFor="ts"><Input id="ts" value={ticket.subject} onChange={(e) => setTicket({ ...ticket, subject: e.target.value })} maxLength={120} /></Field>
                <Field label="פירוט" htmlFor="tb"><Textarea id="tb" rows={4} value={ticket.body} onChange={(e) => setTicket({ ...ticket, body: e.target.value })} /></Field>
                <Button disabled={pending} onClick={() => run(openTicketAction(ticket), () => { setTicketOpen(false); setTicket({ topic: "GENERAL", subject: "", body: "" }); })}>שליחה</Button>
              </div>
            </DialogContent>
          </Dialog>
        </CardHeader>
        <CardContent>
          <ul className="divide-y text-sm">{tickets.map((t) => <li key={t.id} className="flex justify-between py-2"><span>{t.subject}</span><Badge variant="muted">{T_ST[t.status] ?? t.status}</Badge></li>)}</ul>
          {!tickets.length && <p className="text-sm text-muted-foreground">אין פניות פתוחות.</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2 text-base"><FileText className="size-4" />חשבוניות</CardTitle></CardHeader>
        <CardContent>
          <ul className="divide-y text-sm">{invoices.map((i) => <li key={i.id} className="flex justify-between py-2"><span>{i.number} · {formatDate(i.issuedAt)}</span><span className="tabular-nums">{formatILS(i.amount)}</span></li>)}</ul>
          {!invoices.length && <p className="text-sm text-muted-foreground">אין חשבוניות עדיין.</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Shield className="size-4" />פרטיות ואבטחה</CardTitle></CardHeader>
        <CardContent className="space-y-4 text-sm">
          <label className="flex items-center justify-between gap-3"><span>קבלת עדכונים ותוכן שיווקי</span><Switch checked={consents.MARKETING} onCheckedChange={(v) => run(setConsentAction("MARKETING", v))} aria-label="הסכמה לדיוור" /></label>
          <label className="flex items-center justify-between gap-3"><span>שימוש בכלי AI על המידע הכלכלי שלי (לטובת תובנות אישיות)</span><Switch checked={consents.AI_PROCESSING} onCheckedChange={(v) => run(setConsentAction("AI_PROCESSING", v))} aria-label="הסכמה לעיבוד AI" /></label>
          <Link href="/security" className="flex items-center justify-between rounded-xl border p-3 hover:bg-accent"><span>אימות דו-שלבי וחיבורים פעילים</span><Badge variant={user.twoFactor ? "success" : "muted"}>{user.twoFactor ? "מופעל" : "כבוי"}</Badge></Link>
          <div className="flex flex-wrap gap-2 pt-2">
            <Button variant="outline" size="sm" disabled={pending || deletionPending} onClick={() => { if (confirm("לשלוח בקשה למחיקת המידע שלך?")) run(requestDataDeletionAction()); }}><Trash2 className="size-4" />{deletionPending ? "בקשת מחיקה בטיפול" : "בקשה למחיקת מידע"}</Button>
            <form action={logoutAction}><Button variant="ghost" size="sm" type="submit"><LogOut className="size-4" />התנתקות</Button></form>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
