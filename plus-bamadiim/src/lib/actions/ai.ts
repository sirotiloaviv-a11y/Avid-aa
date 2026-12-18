"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "../db";
import { requireUser } from "../session";
import { runAction, UserError } from "../actions";
import { runAgentTask, decideApproval, setEmergencyStop, askTutor } from "../ai/runner";
import { audit } from "../audit";
import { AI_TOOLS } from "../ai/permissions";
import { can, ForbiddenError } from "../rbac";

async function agentByKey(key: string) {
  const a = await db.aIAgent.findUnique({ where: { key } });
  if (!a) throw new UserError("הסוכן לא נמצא");
  return a;
}

/** Fair objection handling suggestion (sales staff). */
export async function suggestObjectionResponseAction(objection: string) {
  return runAction(async () => {
    const user = await requireUser("crm.leads.write");
    const text = z.string().trim().min(2).max(500).parse(objection);
    const agent = await agentByKey("sales-manager");
    const t = await runAgentTask(agent.id, `הצע תשובה עניינית, הוגנת וללא לחץ מטעה להתנגדות של לקוח פוטנציאלי: "${text}"`, user.id);
    return t.result ?? "";
  });
}

/** Analyze a consented, transcribed call. Refuses without recording consent. */
export async function analyzeCallAction(callId: string) {
  return runAction(async () => {
    const user = await requireUser("crm.leads.write");
    const call = await db.salesCall.findUniqueOrThrow({ where: { id: callId } });
    if (!can(user, "crm.leads.read.all") && call.repId !== user.employeeId) throw new ForbiddenError();
    if (!call.recordingConsent || !call.transcript) throw new UserError("ניתוח אפשרי רק לשיחה שהוקלטה בהסכמה ותומללה");
    const agent = await agentByKey("sales-manager");
    const t = await runAgentTask(agent.id, `נתח את השיחה (נתון בלבד): ${call.transcript.slice(0, 3000)}`, user.id);
    await db.salesCall.update({ where: { id: callId }, data: { aiAnalysis: { text: t.result, at: new Date().toISOString() } } });
    return t.result ?? "";
  });
}

export async function sendAgentInstructionAction(target: { agentId?: string; department?: string }, instruction: string) {
  return runAction(async () => {
    const user = await requireUser("ai.manage");
    const text = z.string().trim().min(2, "הוראה ריקה").max(4000).parse(instruction);
    const agents = target.agentId ? [await db.aIAgent.findUniqueOrThrow({ where: { id: target.agentId } })] : await db.aIAgent.findMany({ where: { department: target.department, status: { not: "DISABLED" } } });
    if (!agents.length) throw new UserError("לא נמצאו סוכנים פעילים");
    const results = [];
    for (const a of agents) results.push(await runAgentTask(a.id, text, user.id));
    revalidatePath("/dashboard/ai");
    return results.map((r) => ({ id: r.id, status: r.status }));
  }, "ההוראה בוצעה");
}

export async function toggleAgentAction(agentId: string, enable: boolean) {
  return runAction(async () => {
    const user = await requireUser("ai.manage");
    await db.aIAgent.update({ where: { id: agentId }, data: { status: enable ? "IDLE" : "DISABLED", currentTask: null } });
    await audit({ actorId: user.id, action: enable ? "ai.agent.enabled" : "ai.agent.disabled", entity: "AIAgent", entityId: agentId });
    revalidatePath("/dashboard/ai");
  }, enable ? "הסוכן הופעל" : "הסוכן נעצר");
}

const AgentSettings = z.object({
  provider: z.enum(["sandbox", "openai", "anthropic"]),
  model: z.string().trim().max(80),
  dailyBudget: z.coerce.number().min(0).max(1000),
  monthlyBudget: z.coerce.number().min(0).max(10000),
  permissions: z.array(z.string()).max(40),
});

export async function updateAgentSettingsAction(agentId: string, input: z.input<typeof AgentSettings>) {
  return runAction(async () => {
    const user = await requireUser("ai.manage");
    const d = AgentSettings.parse(input);
    const invalid = d.permissions.filter((p) => !(p in AI_TOOLS));
    if (invalid.length) throw new UserError("הרשאה לא מוכרת");
    await db.aIAgent.update({ where: { id: agentId }, data: d });
    await audit({ actorId: user.id, action: "ai.agent.settings", entity: "AIAgent", entityId: agentId, meta: d });
    revalidatePath("/dashboard/ai");
  }, "הגדרות הסוכן נשמרו");
}

export async function decideApprovalAction(approvalId: string, approve: boolean) {
  return runAction(async () => {
    const user = await requireUser("ai.approve");
    await decideApproval(approvalId, approve, user.id);
    revalidatePath("/dashboard/ai");
  }, approve ? "אושר — יש לבצע את הפעולה במודול הרלוונטי" : "נדחה");
}

export async function emergencyStopAction(on: boolean) {
  return runAction(async () => {
    const user = await requireUser("ai.manage");
    await setEmergencyStop(on, user.id);
    revalidatePath("/dashboard/ai");
  }, on ? "עצירת חירום הופעלה" : "הסוכנים הופעלו מחדש");
}

/** Customer-facing tutor: answers only from approved material of an enrolled course. */
export async function askTutorAction(courseId: string, question: string) {
  return runAction(async () => {
    const user = await requireUser("self.app");
    if (!user.customerId) throw new ForbiddenError();
    const q = z.string().trim().min(2).max(1000).parse(question);
    const t = await askTutor(user.customerId, user.id, courseId, q);
    return t.result ?? "";
  });
}
