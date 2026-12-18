import { requirePage } from "@/lib/session";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { queryLeads } from "@/lib/crm-queries";
import { PageHeader } from "@/components/dash/page-header";
import { CrmToolbar } from "@/components/crm/crm-toolbar";
import { Kanban } from "@/components/crm/kanban";
import { LeadsTable } from "@/components/crm/leads-table";
import { FollowupCalendar } from "@/components/crm/followup-calendar";

export const dynamic = "force-dynamic";
export const metadata = { title: "CRM" };

export default async function CrmPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requirePage(["crm.leads.read.all", "crm.leads.read.own"]);
  const sp = await searchParams;
  const [leads, owners, plans] = await Promise.all([
    queryLeads(user, sp),
    can(user, "crm.leads.read.all") ? db.employee.findMany({ where: { status: "ACTIVE", user: { role: { key: { in: ["SALES_REP", "SALES_MANAGER"] } } } }, include: { user: true } }) : Promise.resolve([]),
    db.plan.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
  ]);
  const view = sp.view ?? "kanban";
  return (
    <div>
      <PageHeader title="CRM — מכירות" description={can(user, "crm.leads.read.all") ? "כל הלידים בחברה" : "הלידים שהוקצו אליך"} />
      <CrmToolbar owners={owners.map((o) => ({ id: o.id, name: `${o.user.firstName} ${o.user.lastName}` }))} plans={plans.map((p) => ({ id: p.id, name: p.name }))} canAssign={can(user, "crm.leads.assign")} canImport={can(user, "crm.leads.import")} />
      {view === "table" ? <LeadsTable leads={leads} /> : view === "calendar" ? <FollowupCalendar leads={leads} /> : <Kanban leads={leads} />}
    </div>
  );
}
