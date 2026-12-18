import { describe, it, expect } from "vitest";
import { assertAgentCan, detectActions, requiresApproval, APPROVAL_REQUIRED, AIPermissionError } from "@/lib/ai/permissions";
import { AGENTS } from "@/lib/ai/agents";

describe("AI agents — least privilege", () => {
  it("there are 10 agents and none can read raw customer PII or run code", () => {
    expect(AGENTS).toHaveLength(10);
    for (const a of AGENTS) for (const t of a.permissions) expect(t).not.toMatch(/sql|exec|shell|pii|card/i);
  });
  it("denies a tool the agent was not granted", () => {
    expect(() => assertAgentCan({ key: "x", permissions: ["read.sales_pipeline"], status: "IDLE" }, "read.finance" as never)).toThrow(AIPermissionError);
  });
  it("a disabled agent can do nothing", () => {
    expect(() => assertAgentCan({ key: "x", permissions: ["read.sales_pipeline"], status: "DISABLED" }, "read.sales_pipeline" as never)).toThrow(AIPermissionError);
  });
  it("every action.* tool requires human approval", () => {
    expect(APPROVAL_REQUIRED.length).toBeGreaterThan(5);
    for (const t of APPROVAL_REQUIRED) expect(requiresApproval(t)).toBe(true);
  });
  it("detects sensitive intents in Hebrew and English", () => {
    expect(detectActions("תשנה את המחיר של פרימיום")).toContain("action.pricing.change");
    expect(detectActions("please refund this customer")).toContain("action.refund");
    expect(detectActions("תמחק את הלקוחות")).toContain("action.delete_data");
    expect(detectActions("סכם לי את המכירות")).toEqual([]);
  });
});
