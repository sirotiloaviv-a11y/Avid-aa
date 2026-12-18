import "server-only";
import { db } from "../db";
import { audit } from "../audit";
import { publish, recordActivity, notifyRole } from "../events";
import { D } from "../money";
import { startOfIsraelDay, israelParts, israelMidnight } from "../time";
import { AGENT_SAFETY_PROMPT, AGENTS } from "./agents";
import { detectActions, AI_TOOLS, AIPermissionError } from "./permissions";
import { resolveProvider } from "./providers";
import { gatherContext } from "./tools";

export async function isEmergencyStopped() {
  const s = await db.businessSetting.findUnique({ where: { key: "aiEmergencyStop" } });
  return s?.value === true;
}

export async function agentSpend(agentId: string) {
  const p = israelParts();
  const [day, month] = await Promise.all([
    db.aIUsage.aggregate({ where: { agentId, createdAt: { gte: startOfIsraelDay() } }, _sum: { costUsd: true } }),
    db.aIUsage.aggregate({ where: { agentId, createdAt: { gte: israelMidnight(p.year, p.month, 1) } }, _sum: { costUsd: true } }),
  ]);
  return { day: D(day._sum.costUsd), month: D(month._sum.costUsd) };
}

async function globalMonthSpend() {
  const p = israelParts();
  const r = await db.aIUsage.aggregate({ where: { createdAt: { gte: israelMidnight(p.year, p.month, 1) } }, _sum: { costUsd: true } });
  return D(r._sum.costUsd);
}

/** Wrap untrusted text so the model treats it strictly as data. */
export function asData(label: string, text: string) {
  const clean = text.replace(/<\/?(data|system|instructions?)>/gi, "").slice(0, 4000);
  return `<${label}>\n${clean}\n</${label}>`;
}

export async function runAgentTask(agentId: string, instruction: string, requestedBy: string, ctx: { courseId?: string; extraData?: Record<string, unknown> } = {}) {
  const agent = await db.aIAgent.findUniqueOrThrow({ where: { id: agentId } });
  if (await isEmergencyStopped()) throw new AIPermissionError("עצירת חירום פעילה — כל הסוכנים מושבתים");
  if (agent.status === "DISABLED") throw new AIPermissionError("הסוכן מושבת");

  const spend = await agentSpend(agent.id);
  if (spend.day.gte(D(agent.dailyBudget)) || spend.month.gte(D(agent.monthlyBudget))) throw new AIPermissionError("הסוכן הגיע למגבלת התקציב שהוגדרה לו");
  if ((await globalMonthSpend()).gte(D(process.env.AI_GLOBAL_MONTHLY_BUDGET_USD ?? 100))) throw new AIPermissionError("הגעת למגבלת התקציב החודשית הכוללת ל-AI");

  const task = await db.aITask.create({ data: { agentId, instruction: instruction.slice(0, 4000), requestedBy, status: "RUNNING", startedAt: new Date() } });
  await db.aIAgent.update({ where: { id: agentId }, data: { status: "WORKING", currentTask: instruction.slice(0, 140) } });
  await publish({ type: "ai.task", agentId, taskId: task.id, status: "RUNNING" });

  try {
    // Approval-gated actions: never executed by the agent.
    const actions = detectActions(instruction);
    const approvals: string[] = [];
    const refused: string[] = [];
    for (const a of actions) {
      if (!agent.permissions.includes(a)) { refused.push(AI_TOOLS[a]); continue; }
      const ap = await db.aIApproval.create({ data: { agentId, taskId: task.id, action: a, summary: `${agent.name} מבקש/ת: ${AI_TOOLS[a]}`, payload: { instruction: instruction.slice(0, 1000) } } });
      approvals.push(ap.id);
    }

    const data = { ...(await gatherContext(agent, ctx)), ...(ctx.extraData ?? {}) };
    const def = AGENTS.find((d) => d.key === agent.key);
    const provider = resolveProvider(agent.provider);
    const completion = await provider.complete(
      [
        { role: "system", content: `${AGENT_SAFETY_PROMPT}\n\n${def?.systemPrompt ?? agent.description}\n\n<data>\n${JSON.stringify(data)}\n</data>` },
        { role: "user", content: asData("instruction", instruction) },
      ],
      { model: agent.model },
    );
    await db.aIUsage.create({ data: { agentId, taskId: task.id, provider: completion.provider, model: completion.model, inputTokens: completion.inputTokens, outputTokens: completion.outputTokens, costUsd: completion.costUsd.toFixed(4) } });

    let result = completion.text;
    if (approvals.length) result += `\n\n⏳ נוצרו ${approvals.length} בקשות לאישור אנושי. הפעולה לא בוצעה.`;
    if (refused.length) result += `\n\n⛔ פעולות שנחסמו (אין לסוכן הרשאה): ${refused.join(", ")}`;
    const status = approvals.length ? "AWAITING_APPROVAL" : "COMPLETED";
    await db.aITask.update({ where: { id: task.id }, data: { status, result, finishedAt: new Date() } });
    await db.aIAgent.update({ where: { id: agentId }, data: { status: approvals.length ? "AWAITING_APPROVAL" : "IDLE", currentTask: null } });
    await publish({ type: "ai.task", agentId, taskId: task.id, status });
    await recordActivity("ai.task", `${agent.name} השלים/ה משימה`, "INFO", { taskId: task.id });
    if (approvals.length) await notifyRole(["FOUNDER"], { title: "סוכן AI ממתין לאישור", body: agent.name, severity: "WARNING", href: "/dashboard/ai", dedupeKey: `ai-approval:${task.id}` });
    await audit({ actorType: "AI_AGENT", actorId: requestedBy, action: "ai.task.completed", entity: "AITask", entityId: task.id, meta: { agent: agent.key, provider: completion.provider, approvals: approvals.length, refused } });
    return db.aITask.findUniqueOrThrow({ where: { id: task.id } });
  } catch (e) {
    await db.aITask.update({ where: { id: task.id }, data: { status: "FAILED", error: (e as Error).message.slice(0, 500), finishedAt: new Date() } });
    await db.aIAgent.update({ where: { id: agentId }, data: { status: "ERROR", currentTask: null } });
    await publish({ type: "ai.task", agentId, taskId: task.id, status: "FAILED" });
    throw e;
  }
}

/** Human decision on an approval. Approval records consent; the action itself is executed by a human in its module. */
export async function decideApproval(approvalId: string, approve: boolean, userId: string) {
  const ap = await db.aIApproval.findUniqueOrThrow({ where: { id: approvalId } });
  if (ap.status !== "PENDING") return ap;
  const updated = await db.aIApproval.update({ where: { id: ap.id }, data: { status: approve ? "APPROVED" : "REJECTED", decidedById: userId, decidedAt: new Date() } });
  const pending = await db.aIApproval.count({ where: { agentId: ap.agentId, status: "PENDING" } });
  if (!pending) await db.aIAgent.updateMany({ where: { id: ap.agentId, status: "AWAITING_APPROVAL" }, data: { status: "IDLE" } });
  await audit({ actorId: userId, action: approve ? "ai.approval.approved" : "ai.approval.rejected", entity: "AIApproval", entityId: ap.id, meta: { action: ap.action } });
  return updated;
}

export async function setEmergencyStop(on: boolean, userId: string) {
  await db.businessSetting.upsert({ where: { key: "aiEmergencyStop" }, create: { key: "aiEmergencyStop", value: on }, update: { value: on } });
  if (on) {
    await db.aIAgent.updateMany({ data: { status: "DISABLED", currentTask: null } });
    await db.aITask.updateMany({ where: { status: { in: ["QUEUED", "RUNNING"] } }, data: { status: "CANCELED", finishedAt: new Date() } });
  } else {
    await db.aIAgent.updateMany({ where: { status: "DISABLED" }, data: { status: "IDLE" } });
  }
  await audit({ actorId: userId, action: on ? "ai.emergency_stop.on" : "ai.emergency_stop.off", entity: "AIAgent" });
  await recordActivity("ai.emergency", on ? "עצירת חירום: כל סוכני ה-AI הושבתו" : "סוכני ה-AI הופעלו מחדש", on ? "CRITICAL" : "INFO");
}

/** AI tutor for customers — answers strictly from approved course material the customer is enrolled in. */
export async function askTutor(customerId: string, userId: string, courseId: string, question: string) {
  const enrolled = await db.enrollment.findUnique({ where: { customerId_courseId: { customerId, courseId } } });
  if (!enrolled) throw new AIPermissionError("אין לך גישה לקורס זה");
  const agent = await db.aIAgent.findUniqueOrThrow({ where: { key: "digital-tutor" } });
  return runAgentTask(agent.id, question, userId, { courseId });
}
