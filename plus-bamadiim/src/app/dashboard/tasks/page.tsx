import { requirePage } from "@/lib/session";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/dash/page-header";
import { TaskBoard } from "@/components/tasks/task-board";

export const dynamic = "force-dynamic";
export const metadata = { title: "משימות" };

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const user = await requirePage("tasks.use");
  const { view = "mine" } = await searchParams;
  const me = user.employeeId ? await db.employee.findUnique({ where: { id: user.employeeId } }) : null;
  const all = can(user, "company.dashboard");
  const where = view === "team"
    ? all ? { assignee: { employee: { isNot: null } } } : { assignee: { employee: { departmentId: me?.departmentId ?? "-" } } }
    : { OR: [{ assigneeId: user.id }, { creatorId: user.id, assignee: { employee: { isNot: null } } }] };
  const [tasks, people, leaves] = await Promise.all([
    db.task.findMany({ where: { ...where, status: { not: "CANCELED" }, customerId: null }, include: { assignee: { select: { id: true, firstName: true, lastName: true, avatarUrl: true } } }, orderBy: [{ dueAt: "asc" }, { createdAt: "desc" }], take: 300 }),
    db.user.findMany({ where: { isActive: true, employee: { status: "ACTIVE" } }, select: { id: true, firstName: true, lastName: true } }),
    user.employeeId ? db.leaveRequest.findMany({ where: { employeeId: user.employeeId }, orderBy: { createdAt: "desc" }, take: 5 }) : [],
  ]);
  return (
    <div className="space-y-6">
      <PageHeader title="משימות" description="המשימות שלי ולוח הצוות" />
      <TaskBoard view={view === "team" ? "team" : "mine"} meId={user.id}
        tasks={tasks.map((t) => ({ id: t.id, title: t.title, description: t.description, status: t.status, dueAt: t.dueAt?.toISOString() ?? null, assignee: t.assignee ? { id: t.assignee.id, name: `${t.assignee.firstName} ${t.assignee.lastName}`, avatar: t.assignee.avatarUrl, first: t.assignee.firstName, last: t.assignee.lastName } : null }))}
        people={people.map((p) => ({ id: p.id, name: `${p.firstName} ${p.lastName}` }))}
        leaves={leaves.map((l) => ({ id: l.id, start: l.startDate.toISOString(), end: l.endDate.toISOString(), status: l.status }))}
        isEmployee={!!user.employeeId}
      />
    </div>
  );
}
