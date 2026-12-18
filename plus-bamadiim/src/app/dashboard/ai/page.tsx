import { requirePage } from "@/lib/session";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { AGENTS } from "@/lib/ai/agents";
import { isEmergencyStopped } from "@/lib/ai/runner";
import { startOfIsraelDay, israelParts, israelMidnight } from "@/lib/time";
import { PageHeader } from "@/components/dash/page-header";
import { AiCenter } from "@/components/ai/ai-center";

export const dynamic = "force-dynamic";
export const metadata = { title: "משרד סוכני AI" };

export default async function AiPage() {
  const user = await requirePage("ai.view");
  const p = israelParts();
  const [agents, approvals, emergency, dayUsage, monthUsage, completed] = await Promise.all([
    db.aIAgent.findMany({ include: { tasks: { orderBy: { createdAt: "desc" }, take: 15 } }, orderBy: { createdAt: "asc" } }),
    db.aIApproval.findMany({ where: { status: "PENDING" }, include: { agent: true }, orderBy: { createdAt: "desc" } }),
    isEmergencyStopped(),
    db.aIUsage.groupBy({ by: ["agentId"], where: { createdAt: { gte: startOfIsraelDay() } }, _sum: { costUsd: true } }),
    db.aIUsage.groupBy({ by: ["agentId"], where: { createdAt: { gte: israelMidnight(p.year, p.month, 1) } }, _sum: { costUsd: true } }),
    db.aITask.groupBy({ by: ["agentId"], where: { status: "COMPLETED" }, _count: true }),
  ]);
  const roomOf = Object.fromEntries(AGENTS.map((a) => [a.key, a.room]));
  const sum = (rows: { agentId: string; _sum: { costUsd: unknown } }[], id: string) => Number(rows.find((r) => r.agentId === id)?._sum.costUsd ?? 0);
  return (
    <div>
      <PageHeader title="AI Command Center — המשרד הדיגיטלי" description="10 סוכנים עם הרשאות מינימליות, תקציב לכל סוכן ואישור אנושי לכל פעולה רגישה. פעילות מוצגת רק כשיש משימה אמיתית." />
      <AiCenter
        roomOf={roomOf} emergency={emergency} canManage={can(user, "ai.manage")} canApprove={can(user, "ai.approve")}
        approvals={approvals.map((a) => ({ id: a.id, agentName: a.agent.name, action: a.action, summary: a.summary, createdAt: a.createdAt.toISOString() }))}
        agents={agents.map((a) => ({
          id: a.id, key: a.key, name: a.name, avatar: a.avatar, room: roomOf[a.key] ?? "tech", status: a.status, currentTask: a.currentTask, department: a.department, description: a.description,
          provider: a.provider, model: a.model, permissions: a.permissions, dailyBudget: Number(a.dailyBudget), monthlyBudget: Number(a.monthlyBudget),
          costDay: sum(dayUsage, a.id), costMonth: sum(monthUsage, a.id), completed: completed.find((c) => c.agentId === a.id)?._count ?? 0,
          tasks: a.tasks.map((t) => ({ id: t.id, instruction: t.instruction, status: t.status, result: t.result, error: t.error, createdAt: t.createdAt.toISOString() })),
        }))}
      />
    </div>
  );
}
