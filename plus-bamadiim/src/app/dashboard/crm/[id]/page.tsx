import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Mail, Phone, ShieldCheck, ShieldX } from "lucide-react";
import { requirePage } from "@/lib/session";
import { can, leadScope } from "@/lib/rbac";
import { db } from "@/lib/db";
import { STAGE_LABEL, SOURCE_LABEL } from "@/lib/crm";
import { formatILS } from "@/lib/money";
import { formatDate, formatDateTime } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { NoteForm, LeadToolbar, StageSelect, FollowUpForm } from "@/components/crm/lead-actions";

export const dynamic = "force-dynamic";

const ACT_ICON: Record<string, string> = { NOTE: "📝", STAGE_CHANGE: "🔀", CALL: "📞", MESSAGE: "💬", EMAIL: "✉️", ASSIGNMENT: "👤", MEETING: "📅", PAYMENT_LINK: "💳", SYSTEM: "⚙️" };

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage(["crm.leads.read.all", "crm.leads.read.own"]);
  const { id } = await params;
  const lead = await db.lead.findFirst({
    where: { id, ...leadScope(user) },
    include: { owner: { include: { user: true } }, requestedPlan: true, activities: { orderBy: { createdAt: "desc" }, take: 100 }, calls: { orderBy: { startedAt: "desc" } }, deals: { include: { plan: true, payments: true }, orderBy: { createdAt: "desc" } }, campaign: true },
  });
  if (!lead) notFound();
  const [plans, owners, actors] = await Promise.all([
    db.plan.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
    can(user, "crm.leads.assign") ? db.employee.findMany({ where: { status: "ACTIVE", user: { role: { key: { in: ["SALES_REP", "SALES_MANAGER"] } } } }, include: { user: true } }) : Promise.resolve([]),
    db.user.findMany({ where: { id: { in: lead.activities.map((a) => a.actorId).filter(Boolean) as string[] } }, select: { id: true, firstName: true } }),
  ]);
  const actorName = new Map(actors.map((a) => [a.id, a.firstName]));
  const meetings = lead.activities.filter((a) => a.type === "MEETING");
  const info: [string, React.ReactNode][] = [
    ["מקור הגעה", SOURCE_LABEL[lead.source]], ["תאריך הצטרפות", formatDate(lead.createdAt)], ["מסלול מבוקש", lead.requestedPlan?.name ?? "—"],
    ["עובד אחראי", lead.owner ? `${lead.owner.user.firstName} ${lead.owner.user.lastName}` : "לא משויך"], ["תקציב", lead.budget ? formatILS(lead.budget) : "—"],
    ["קמפיין / UTM", lead.campaign?.name ?? lead.utmCampaign ?? "—"], ["מטרות", lead.goals ?? "—"], ["הערות", lead.notes ?? "—"],
  ];
  return (
    <div className="space-y-5">
      <Link href="/dashboard/crm" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowRight className="size-4" />חזרה ל-CRM</Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold">{lead.firstName} {lead.lastName}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            <a href={`tel:${lead.phone}`} className="inline-flex items-center gap-1 hover:text-foreground" dir="ltr"><Phone className="size-4" />{lead.phone}</a>
            {lead.email && <a href={`mailto:${lead.email}`} className="inline-flex items-center gap-1 hover:text-foreground" dir="ltr"><Mail className="size-4" />{lead.email}</a>}
            {lead.marketingConsent ? <Badge variant="success"><ShieldCheck className="size-3" />הסכים לדיוור</Badge> : <Badge variant="muted"><ShieldX className="size-3" />ללא הסכמה לדיוור</Badge>}
            {lead.archivedAt && <Badge variant="warning">בארכיון</Badge>}
          </div>
        </div>
        <StageSelect leadId={lead.id} stage={lead.stage} />
      </div>
      <LeadToolbar leadId={lead.id} archived={!!lead.archivedAt} plans={plans.map((p) => ({ id: p.id, name: p.name, price: p.monthlyPrice.toString() }))} owners={owners.map((o) => ({ id: o.id, name: `${o.user.firstName} ${o.user.lastName}` }))} canAssign={can(user, "crm.leads.assign")} canMerge={can(user, "crm.leads.import")} canPay={can(user, "crm.payment_link.send")} />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4">
          <Card><CardHeader><CardTitle>פרטי הליד</CardTitle></CardHeader><CardContent>
            <dl className="space-y-2.5 text-sm">{info.map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className="text-muted-foreground">{k}</dt><dd className="text-left">{v}</dd></div>)}</dl>
          </CardContent></Card>
          <Card><CardHeader><CardTitle>מועד חזרה</CardTitle></CardHeader><CardContent><FollowUpForm leadId={lead.id} value={lead.nextFollowUpAt?.toISOString() ?? null} /></CardContent></Card>
          <Card><CardHeader><CardTitle>עסקאות ותשלומים</CardTitle></CardHeader><CardContent className="space-y-2 text-sm">
            {lead.deals.length === 0 && <p className="text-muted-foreground">אין עסקאות</p>}
            {lead.deals.map((d) => (
              <div key={d.id} className="rounded-xl border p-3">
                <div className="flex justify-between"><span className="font-medium">{d.plan.name}</span><Badge variant={d.status === "WON" ? "success" : d.status === "REFUNDED" ? "danger" : "warning"}>{d.status === "WON" ? "נסגרה" : d.status === "PAYMENT_PENDING" ? "ממתין לתשלום" : d.status === "REFUNDED" ? "הוחזר" : d.status}</Badge></div>
                {d.payments.map((p) => <div key={p.id} className="mt-1 flex justify-between text-xs text-muted-foreground"><span dir="ltr">{p.reference}</span><span>{formatILS(p.amount)} · {p.status}</span></div>)}
              </div>
            ))}
          </CardContent></Card>
        </div>
        <div className="space-y-4 lg:col-span-2">
          <Card><CardHeader><CardTitle>הוספת פעילות</CardTitle></CardHeader><CardContent><NoteForm leadId={lead.id} /></CardContent></Card>
          <Card><CardHeader><CardTitle>היסטוריית שיחות ({lead.calls.length})</CardTitle></CardHeader><CardContent className="space-y-2 text-sm">
            {lead.calls.length === 0 && <p className="text-muted-foreground">אין שיחות מתועדות</p>}
            {lead.calls.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2">
                <span>{formatDateTime(c.startedAt)} · {Math.round(c.durationSec / 60)} דק&apos;</span>
                <span className="flex gap-1"><Badge variant={c.outcome === "COMPLETED" ? "success" : "muted"}>{c.outcome === "COMPLETED" ? "הושלמה" : "לא נענתה"}</Badge>{c.recordingConsent && <Badge>הוקלטה בהסכמה</Badge>}</span>
                {c.transcript && <p className="w-full text-xs text-muted-foreground">{c.transcript.slice(0, 300)}</p>}
              </div>
            ))}
          </CardContent></Card>
          <Card><CardHeader><CardTitle>ציר זמן — הודעות, פגישות ופעולות</CardTitle></CardHeader><CardContent>
            {meetings.length > 0 && <p className="mb-2 text-xs text-muted-foreground">{meetings.length} פגישות מתועדות</p>}
            <ol className="relative space-y-4 border-r pr-5">
              {lead.activities.map((a) => (
                <li key={a.id} className="relative">
                  <span className="absolute -right-[29px] flex size-6 items-center justify-center rounded-full border bg-card text-xs" aria-hidden>{ACT_ICON[a.type]}</span>
                  <p className="text-sm">{a.content}</p>
                  <p className="text-xs text-muted-foreground">{formatDateTime(a.createdAt)}{a.actorId && ` · ${actorName.get(a.actorId) ?? ""}`}</p>
                </li>
              ))}
            </ol>
          </CardContent></Card>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">סטטוס נוכחי: {STAGE_LABEL[lead.stage]} · מזהה: <span dir="ltr">{lead.id}</span></p>
    </div>
  );
}
