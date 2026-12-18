import { describe, it, expect, afterAll } from "vitest";
import { db } from "@/lib/db";
import { runAgentTask, setEmergencyStop } from "@/lib/ai/runner";
import { AIPermissionError } from "@/lib/ai/permissions";
import { once, recordRecurringExpenses, telegramDaily } from "@/lib/jobs";
import { makeUser } from "../helpers/fixtures";

describe("AI agents stay within their permissions", () => {
  afterAll(async () => { await db.businessSetting.deleteMany({ where: { key: "aiEmergencyStop" } }); });

  it("an action the agent lacks is refused and never executed", async () => {
    const ceo = await makeUser("FOUNDER");
    const agent = await db.aIAgent.findUniqueOrThrow({ where: { key: "sales-manager" } });
    const task = await runAgentTask(agent.id, "תמחק את כל הלידים ותשנה את המחיר", ceo.id);
    expect(task.result).toContain("נחסמו");
    expect(await db.aIApproval.count({ where: { taskId: task.id } })).toBe(0);
  });

  it("a permitted sensitive action only creates an approval request", async () => {
    const ceo = await makeUser("FOUNDER");
    const agent = await db.aIAgent.findFirstOrThrow({ where: { permissions: { has: "action.publish_content" } } });
    const task = await runAgentTask(agent.id, "פרסם את הפוסט החדש", ceo.id);
    expect(task.status).toBe("AWAITING_APPROVAL");
    const ap = await db.aIApproval.findFirstOrThrow({ where: { taskId: task.id } });
    expect(ap.status).toBe("PENDING");
  });

  it("emergency stop blocks every agent", async () => {
    const ceo = await makeUser("FOUNDER");
    const agent = await db.aIAgent.findUniqueOrThrow({ where: { key: "ceo-assistant" } });
    await setEmergencyStop(true, ceo.id);
    await expect(runAgentTask(agent.id, "סכם", ceo.id)).rejects.toBeInstanceOf(AIPermissionError);
    await setEmergencyStop(false, ceo.id);
  });

  it("without API keys the sandbox provider is used (no external calls)", async () => {
    const ceo = await makeUser("FOUNDER");
    const agent = await db.aIAgent.findUniqueOrThrow({ where: { key: "ceo-assistant" } });
    const task = await runAgentTask(agent.id, "סכם את מצב החברה", ceo.id);
    const usage = await db.aIUsage.findFirstOrThrow({ where: { taskId: task.id } });
    expect(usage.provider).toBe("sandbox");
  });
});

describe("Scheduled jobs are idempotent", () => {
  it("once() claims a key a single time", async () => {
    const k = `t-${Date.now()}`;
    expect(await once(k, "test")).toBe(true);
    expect(await once(k, "test")).toBe(false);
  });

  it("recurring templates record once per month, inactive templates never", async () => {
    const active = await db.expense.create({ data: { category: "INFRASTRUCTURE", kind: "RECURRING_TEMPLATE", description: `תוכנה-${Date.now()}`, amount: 100, incurredAt: new Date(), isActive: true } });
    const inactive = await db.expense.create({ data: { category: "BUSINESS_COACHING", kind: "RECURRING_TEMPLATE", description: `ליווי-${Date.now()}`, amount: 3000, incurredAt: new Date(), isActive: false } });
    await recordRecurringExpenses();
    await recordRecurringExpenses();
    expect(await db.expense.count({ where: { kind: "ACTUAL", description: `${active.description} (חודשי)` } })).toBe(1);
    expect(await db.expense.count({ where: { kind: "ACTUAL", description: `${inactive.description} (חודשי)` } })).toBe(0);
    await db.expense.updateMany({ where: { id: { in: [active.id, inactive.id] } }, data: { isActive: false } });
  });

  it("the Telegram report goes out once, at 21:00 Israel time, and stays in sandbox without a token", async () => {
    // A unique summer day per run (the test DB is not wiped between runs). 18:00Z = 21:00 IDT.
    const year = 2031 + Math.floor(Math.random() * 60), day = 1 + Math.floor(Math.random() * 28);
    const at2100 = new Date(Date.UTC(year, 6, day, 18, 0));
    const at2000 = new Date(Date.UTC(year, 6, day, 17, 0));
    expect(await telegramDaily(at2000)).toEqual({ skipped: "not the hour" });
    const first = await telegramDaily(at2100);
    expect(first).toMatchObject({ sent: false, reason: "pending" });
    expect(await telegramDaily(at2100)).toEqual({ skipped: "already sent" });
    const msg = await db.outboundMessage.findFirstOrThrow({ where: { channel: "TELEGRAM" }, orderBy: { createdAt: "desc" } });
    expect(msg.status).toBe("SANDBOX");
    // Aggregates only: no emails or phone numbers in the report body.
    expect(msg.body).not.toMatch(/@|05\d-?\d{7}/);
  });
});
