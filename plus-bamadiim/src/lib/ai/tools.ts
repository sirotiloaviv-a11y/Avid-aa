import "server-only";
import { db } from "../db";
import { ceoKpis, profitAndLoss, campaignPerformance } from "../finance";
import { israelParts, israelMidnight } from "../time";
import { assertAgentCan, type AITool } from "./permissions";

const n = (v: { toString(): string }) => Math.round(Number(v.toString()));

/**
 * Read-only data tools. Each returns AGGREGATED data only — no names, phone numbers,
 * card data or personal financial records ever reach an AI provider through these tools.
 */
const TOOL_IMPL: Partial<Record<AITool, (ctx: { courseId?: string }) => Promise<Record<string, unknown>>>> = {
  "read.company_kpis": async () => {
    const p = israelParts();
    const k = await ceoKpis(israelMidnight(p.year, p.month, 1), new Date());
    return { revenueToday: n(k.revenueToday), revenueMonth: n(k.revenueMonth), mrr: n(k.mrr), activeSubs: k.activeSubs, newSubs: k.newSubs, canceledSubs: k.canceledSubs, churnRatePct: k.churnRate.toFixed(1), newLeads: k.newLeads, deals: k.deals, conversionPct: k.conversion.toFixed(1), cash: n(k.cash), waitingCustomers: k.waitingCustomers };
  },
  "read.finance": async () => {
    const p = israelParts();
    const pnl = await profitAndLoss(israelMidnight(p.year, p.month, 1), new Date());
    return { revenueGross: n(pnl.revenueGross), revenueNet: n(pnl.revenueNet), totalExpenses: n(pnl.totalExpenses), grossProfit: n(pnl.grossProfit), operatingProfit: n(pnl.operatingProfit), taxEstimate: n(pnl.taxEstimate), expensesByCategory: pnl.expensesByCategory };
  },
  "read.sales_pipeline": async () => {
    const stages = await db.lead.groupBy({ by: ["stage"], where: { archivedAt: null }, _count: true });
    const overdue = await db.lead.count({ where: { nextFollowUpAt: { lt: new Date() }, stage: { in: ["FOLLOW_UP", "HESITATING", "INTERESTED"] } } });
    const unassigned = await db.lead.count({ where: { ownerId: null, archivedAt: null } });
    return { stages: Object.fromEntries(stages.map((s) => [s.stage, s._count])), overdueFollowUps: overdue, unassignedLeads: unassigned };
  },
  "read.marketing": async () => {
    const c = await campaignPerformance();
    return { campaigns: c.map((x) => ({ name: x.name, source: x.source, spend: Math.round(x.spend), leads: x.leads, won: x.won, cpl: Math.round(x.cpl), roas: x.roas.toFixed(2) })) };
  },
  "read.support": async () => {
    const byStatus = await db.supportTicket.groupBy({ by: ["status"], _count: true });
    const byTopic = await db.supportTicket.groupBy({ by: ["topic"], where: { status: { notIn: ["RESOLVED", "CLOSED"] } }, _count: true });
    const urgent = await db.supportTicket.count({ where: { urgent: true, status: { notIn: ["RESOLVED", "CLOSED"] } } });
    return { byStatus: Object.fromEntries(byStatus.map((s) => [s.status, s._count])), openByTopic: Object.fromEntries(byTopic.map((s) => [s.topic, s._count])), urgent };
  },
  "read.retention": async () => {
    const high = await db.customer.count({ where: { churnScore: { gte: 60 } } });
    const medium = await db.customer.count({ where: { churnScore: { gte: 35, lt: 60 } } });
    const inactive14 = await db.customer.count({ where: { lastActiveAt: { lt: new Date(Date.now() - 14 * 86400000) } } });
    return { highRisk: high, mediumRisk: medium, inactive14Days: inactive14 };
  },
  "read.tasks": async () => {
    const overdue = await db.task.count({ where: { status: { in: ["TODO", "IN_PROGRESS"] }, dueAt: { lt: new Date() } } });
    const open = await db.task.count({ where: { status: { in: ["TODO", "IN_PROGRESS"] } } });
    const doneWeek = await db.task.count({ where: { status: "DONE", completedAt: { gte: new Date(Date.now() - 7 * 86400000) } } });
    return { overdue, open, completedLast7Days: doneWeek };
  },
  "read.quality": async () => {
    const sat = await db.supportTicket.aggregate({ where: { satisfaction: { not: null } }, _avg: { satisfaction: true }, _count: { satisfaction: true } });
    const failedEvents = await db.paymentEvent.count({ where: { status: "FAILED" } });
    const agentErrors = await db.aITask.count({ where: { status: "FAILED", createdAt: { gte: new Date(Date.now() - 7 * 86400000) } } });
    return { avgSatisfaction: sat._avg.satisfaction?.toFixed(2) ?? "—", ratings: sat._count.satisfaction, failedWebhookEvents: failedEvents, agentErrorsLast7Days: agentErrors };
  },
  "read.course_material": async ({ courseId }) => {
    if (!courseId) return { note: "לא נבחר קורס" };
    const course = await db.course.findUnique({ where: { id: courseId }, include: { chapters: { include: { lessons: { select: { title: true, content: true } } }, orderBy: { order: "asc" } } } });
    if (!course) return { note: "קורס לא נמצא" };
    return { course: course.title, material: course.chapters.flatMap((c) => c.lessons.map((l) => `${c.title} / ${l.title}: ${l.content}`)).join("\n").slice(0, 12000) };
  },
};

export async function gatherContext(agent: { key: string; permissions: string[]; status: string }, ctx: { courseId?: string } = {}) {
  const out: Record<string, unknown> = {};
  for (const perm of agent.permissions) {
    if (!perm.startsWith("read.")) continue;
    const impl = TOOL_IMPL[perm as AITool];
    if (!impl) continue;
    assertAgentCan(agent, perm as AITool);
    out[perm.replace("read.", "")] = await impl(ctx);
  }
  return out;
}
