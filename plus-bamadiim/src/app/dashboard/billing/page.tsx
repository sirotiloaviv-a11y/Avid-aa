import Link from "next/link";
import { CreditCard, Repeat, AlertTriangle, Undo2 } from "lucide-react";
import { requirePage } from "@/lib/session";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { getProvider, PROVIDERS } from "@/lib/billing/providers";
import { formatILS } from "@/lib/money";
import { formatDate, formatDateTime, cn } from "@/lib/utils";
import { PageHeader } from "@/components/dash/page-header";
import { KpiCard } from "@/components/dash/kpi-card";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { PlansEditor, CouponsPanel, SubActions, RefundRequest, RefundDecision, RetryEvent, ReconcileButton } from "@/components/billing/billing-widgets";

export const dynamic = "force-dynamic";
export const metadata = { title: "מנויים ותשלומים" };

const TABS = [["plans", "מסלולים וקופונים"], ["subs", "מנויים"], ["payments", "תשלומים"], ["refunds", "החזרים"], ["webhooks", "Webhooks והתאמות"]] as const;
const SUB: Record<string, "success" | "warning" | "danger" | "muted"> = { ACTIVE: "success", PAST_DUE: "danger", PAUSED: "warning", CANCELED: "muted", EXPIRED: "muted", PENDING: "muted" };

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ tab?: string; status?: string; q?: string }> }) {
  const user = await requirePage(["billing.subscriptions.read", "billing.plans.manage"]);
  const sp = await searchParams;
  const tab = TABS.some(([k]) => k === sp.tab) ? sp.tab! : "plans";
  const provider = getProvider();
  const [counts, pendingRefunds, failedEvents] = await Promise.all([
    db.subscription.groupBy({ by: ["status"], _count: true }),
    db.refund.count({ where: { status: "REQUESTED" } }),
    db.paymentEvent.count({ where: { status: "FAILED" } }),
  ]);
  const c = Object.fromEntries(counts.map((x) => [x.status, x._count]));
  const nameQ = sp.q ? { user: { OR: [{ firstName: { contains: sp.q, mode: "insensitive" as const } }, { lastName: { contains: sp.q, mode: "insensitive" as const } }, { email: { contains: sp.q, mode: "insensitive" as const } }] } } : {};

  return (
    <div className="space-y-6">
      <PageHeader title="מנויים ותשלומים" description={`ספק סליקה: ${provider.name} · מצב: ${provider.mode() === "sandbox" ? "Sandbox (ללא חיובים אמיתיים)" : provider.mode() === "live" ? "פעיל" : "לא מחובר"}`} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="מנויים פעילים" value={String(c.ACTIVE ?? 0)} icon={Repeat} />
        <KpiCard label="תשלום נכשל" value={String(c.PAST_DUE ?? 0)} icon={AlertTriangle} tone={c.PAST_DUE ? "danger" : "default"} />
        <KpiCard label="החזרים ממתינים לאישור" value={String(pendingRefunds)} icon={Undo2} tone={pendingRefunds ? "warning" : "default"} />
        <KpiCard label="אירועי Webhook שנכשלו" value={String(failedEvents)} icon={CreditCard} tone={failedEvents ? "warning" : "default"} />
      </div>
      <nav className="flex gap-1 overflow-x-auto rounded-xl bg-secondary p-1" aria-label="לשוניות">
        {TABS.map(([k, l]) => <Link key={k} href={`?tab=${k}`} aria-current={tab === k ? "page" : undefined} className={cn("whitespace-nowrap rounded-lg px-3 py-1.5 text-sm", tab === k ? "bg-card font-medium shadow-sm" : "text-muted-foreground")}>{l}</Link>)}
      </nav>
      {tab === "plans" && <PlansTab canEdit={can(user, "billing.plans.manage")} />}
      {tab === "subs" && <SubsTab canWrite={can(user, "billing.subscriptions.write")} status={sp.status} nameQ={nameQ} q={sp.q} />}
      {tab === "payments" && <PaymentsTab canRefund={can(user, "billing.refunds.request")} nameQ={nameQ} q={sp.q} />}
      {tab === "refunds" && <RefundsTab canApprove={can(user, "billing.refunds.approve")} />}
      {tab === "webhooks" && <WebhooksTab canRetry={can(user, "billing.subscriptions.write")} />}
    </div>
  );
}

async function PlansTab({ canEdit }: { canEdit: boolean }) {
  const [plans, coupons, history] = await Promise.all([db.plan.findMany({ orderBy: { sortOrder: "asc" }, include: { _count: { select: { subscriptions: { where: { status: { in: ["ACTIVE", "PAST_DUE"] } } } } } } }), db.coupon.findMany({ orderBy: { createdAt: "desc" } }), db.planPriceChange.findMany({ orderBy: { createdAt: "desc" }, take: 10, include: { plan: true } })]);
  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
      <PlansEditor canEdit={canEdit} plans={plans.map((p) => ({ id: p.id, name: p.name, tagline: p.tagline ?? "", monthlyPrice: Number(p.monthlyPrice), benefits: p.benefits, isActive: p.isActive, subscribers: p._count.subscriptions }))} />
      <div className="space-y-4">
        <CouponsPanel canEdit={canEdit} coupons={coupons.map((c) => ({ id: c.id, code: c.code, percentOff: c.percentOff, amountOff: c.amountOff ? Number(c.amountOff) : null, redemptions: c.redemptions, maxRedemptions: c.maxRedemptions, validUntil: c.validUntil?.toISOString() ?? null, isActive: c.isActive }))} />
        <Card><CardHeader><CardTitle>היסטוריית מחירים</CardTitle></CardHeader><CardContent className="space-y-1 text-sm">{history.map((h) => <div key={h.id} className="flex justify-between"><span>{h.plan.name}</span><span className="tabular-nums">{formatILS(h.oldPrice.toString())} ← {formatILS(h.newPrice.toString())} · {formatDate(h.createdAt)}</span></div>)}{!history.length && <p className="text-muted-foreground">אין שינויים</p>}</CardContent></Card>
      </div>
    </div>
  );
}

async function SubsTab({ canWrite, status, nameQ, q }: { canWrite: boolean; status?: string; nameQ: object; q?: string }) {
  const subs = await db.subscription.findMany({ where: { ...(status ? { status: status as never } : {}), customer: nameQ }, include: { plan: true, customer: { include: { user: { select: { firstName: true, lastName: true, email: true } } } } }, orderBy: { createdAt: "desc" }, take: 200 });
  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2"><CardTitle>מנויים</CardTitle>
        <form className="flex gap-2"><input type="hidden" name="tab" value="subs" /><input name="q" defaultValue={q} placeholder="חיפוש לקוח..." aria-label="חיפוש" className="h-9 rounded-xl border bg-background px-3 text-sm" /><select name="status" defaultValue={status ?? ""} aria-label="סטטוס" className="h-9 rounded-xl border bg-background px-2 text-sm"><option value="">כל הסטטוסים</option>{Object.keys(SUB).map((s) => <option key={s}>{s}</option>)}</select><button className="h-9 rounded-xl border px-3 text-sm">סינון</button></form>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <Table>
          <THead><TR><TH>לקוח</TH><TH>מסלול</TH><TH>מחיר</TH><TH>סטטוס</TH><TH>חיוב הבא</TH><TH>ניסיונות כושלים</TH><TH /></TR></THead>
          <TBody>{subs.map((s) => (
            <TR key={s.id}>
              <TD>{s.customer.user.firstName} {s.customer.user.lastName}<span className="block text-xs text-muted-foreground" dir="ltr">{s.customer.user.email}</span></TD>
              <TD className="text-xs">{s.plan.name}</TD><TD className="tabular-nums">{formatILS(s.priceAtSignup.toString())}</TD>
              <TD><Badge variant={SUB[s.status]}>{s.status}</Badge>{s.cancelReason && <span className="block max-w-40 truncate text-[10px] text-muted-foreground" title={s.cancelReason}>{s.cancelReason}</span>}</TD>
              <TD className="text-xs">{s.nextBillingAt ? formatDate(s.nextBillingAt) : "—"}</TD><TD>{s.failedAttempts}</TD>
              <TD>{canWrite && <SubActions id={s.id} status={s.status} />}</TD>
            </TR>
          ))}</TBody>
        </Table>
      </CardContent>
    </Card>
  );
}

async function PaymentsTab({ canRefund, nameQ, q }: { canRefund: boolean; nameQ: object; q?: string }) {
  const payments = await db.payment.findMany({ where: q ? { customer: nameQ } : {}, include: { customer: { include: { user: { select: { firstName: true, lastName: true } } } }, invoice: true }, orderBy: { createdAt: "desc" }, take: 200 });
  const ST: Record<string, "success" | "warning" | "danger" | "muted"> = { SUCCEEDED: "success", PENDING: "muted", FAILED: "danger", REFUNDED: "warning", PARTIALLY_REFUNDED: "warning" };
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between"><CardTitle>תשלומים</CardTitle><form className="flex gap-2"><input type="hidden" name="tab" value="payments" /><input name="q" defaultValue={q} placeholder="חיפוש לקוח..." aria-label="חיפוש" className="h-9 rounded-xl border bg-background px-3 text-sm" /></form></CardHeader>
      <CardContent className="overflow-x-auto">
        <Table>
          <THead><TR><TH>תאריך</TH><TH>לקוח</TH><TH>אסמכתא</TH><TH>ספק</TH><TH>סכום</TH><TH>סטטוס</TH><TH>חשבונית</TH><TH /></TR></THead>
          <TBody>{payments.map((p) => (
            <TR key={p.id}>
              <TD className="text-xs">{formatDateTime(p.paidAt ?? p.createdAt)}</TD>
              <TD>{p.customer ? `${p.customer.user.firstName} ${p.customer.user.lastName}` : "—"}</TD>
              <TD className="font-mono text-xs" dir="ltr">{p.reference}</TD><TD className="text-xs">{p.provider}</TD>
              <TD className="tabular-nums">{formatILS(p.amount.toString())}</TD>
              <TD><Badge variant={ST[p.status] ?? "muted"}>{p.status}</Badge>{p.failureReason && <span className="block text-[10px] text-danger">{p.failureReason}</span>}</TD>
              <TD className="text-xs">{p.invoice?.number ?? "—"}</TD>
              <TD>{canRefund && (p.status === "SUCCEEDED" || p.status === "PARTIALLY_REFUNDED") && <RefundRequest paymentId={p.id} max={Number(p.amount)} />}</TD>
            </TR>
          ))}</TBody>
        </Table>
      </CardContent>
    </Card>
  );
}

async function RefundsTab({ canApprove }: { canApprove: boolean }) {
  const refunds = await db.refund.findMany({ include: { payment: { include: { customer: { include: { user: { select: { firstName: true, lastName: true } } } } } } }, orderBy: { createdAt: "desc" }, take: 100 });
  return (
    <Card>
      <CardHeader><CardTitle>החזרים</CardTitle><CardDescription>כל החזר דורש אישור אנושי לפני שליחה לספק הסליקה. החזר מעדכן דוחות ומבטל עמלה רלוונטית.</CardDescription></CardHeader>
      <CardContent className="overflow-x-auto">
        <Table>
          <THead><TR><TH>תאריך</TH><TH>לקוח</TH><TH>סכום</TH><TH>סיבה</TH><TH>סטטוס</TH><TH /></TR></THead>
          <TBody>{refunds.map((r) => (
            <TR key={r.id}>
              <TD className="text-xs">{formatDateTime(r.createdAt)}</TD>
              <TD>{r.payment.customer ? `${r.payment.customer.user.firstName} ${r.payment.customer.user.lastName}` : "—"}</TD>
              <TD className="tabular-nums">{formatILS(r.amount.toString())}</TD><TD className="max-w-60 text-xs">{r.reason}</TD>
              <TD><Badge variant={r.status === "PROCESSED" ? "success" : r.status === "REQUESTED" ? "warning" : r.status === "REJECTED" ? "muted" : "default"}>{r.status}</Badge></TD>
              <TD>{canApprove && r.status === "REQUESTED" && <RefundDecision id={r.id} />}</TD>
            </TR>
          ))}</TBody>
        </Table>
        {!refunds.length && <p className="p-6 text-center text-sm text-muted-foreground">אין החזרים</p>}
      </CardContent>
    </Card>
  );
}

async function WebhooksTab({ canRetry }: { canRetry: boolean }) {
  const events = await db.paymentEvent.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
      <Card>
        <CardHeader><CardTitle>יומן אירועי Webhook</CardTitle><CardDescription>חתימה מאומתת · מניעת כפילויות · התאמת סכום ומטבע · שיוך לתשלום</CardDescription></CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <THead><TR><TH>התקבל</TH><TH>ספק</TH><TH>סוג</TH><TH>חתימה</TH><TH>סטטוס</TH><TH>ניסיונות</TH><TH>שגיאה</TH><TH /></TR></THead>
            <TBody>{events.map((e) => (
              <TR key={e.id}>
                <TD className="text-xs">{formatDateTime(e.createdAt)}</TD><TD className="text-xs">{e.provider}</TD><TD className="font-mono text-xs" dir="ltr">{e.type}</TD>
                <TD>{e.signatureOk ? <Badge variant="success">תקינה</Badge> : <Badge variant="danger">לא תקינה</Badge>}</TD>
                <TD><Badge variant={e.status === "PROCESSED" ? "success" : e.status === "FAILED" ? "danger" : "muted"}>{e.status}</Badge></TD>
                <TD>{e.attempts}</TD><TD className="max-w-56 truncate text-xs text-danger" title={e.error ?? ""}>{e.error}</TD>
                <TD>{canRetry && e.status === "FAILED" && e.signatureOk && <RetryEvent id={e.id} />}</TD>
              </TR>
            ))}</TBody>
          </Table>
        </CardContent>
      </Card>
      <div className="space-y-4">
        <Card><CardHeader><CardTitle>התאמות (Reconciliation)</CardTitle><CardDescription>תשלומים תקועים, אירועים שנכשלו ותשלומים ללא הפעלת מנוי</CardDescription></CardHeader><CardContent><ReconcileButton /></CardContent></Card>
        <Card><CardHeader><CardTitle>ספקי סליקה</CardTitle></CardHeader><CardContent className="space-y-2 text-sm">{Object.values(PROVIDERS).map((p) => <div key={p.key} className="flex items-center justify-between"><span>{p.name}</span><Badge variant={p.mode() === "not_connected" ? "muted" : p.mode() === "sandbox" ? "warning" : "success"}>{p.mode() === "not_connected" ? "לא מחובר" : p.mode() === "sandbox" ? "Sandbox" : "פעיל"}</Badge></div>)}<p className="pt-2 text-xs text-muted-foreground">פרטי כרטיס אשראי לעולם אינם נשמרים במערכת — רק טוקן ייחוס של הספק.</p></CardContent></Card>
      </div>
    </div>
  );
}
