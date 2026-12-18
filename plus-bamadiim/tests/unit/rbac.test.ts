import { describe, it, expect } from "vitest";
import { effectivePermissions, ROLE_PERMISSIONS, STAFF_ROLES, can, leadScope, customerScope, commissionScope, ForbiddenError, type AuthzUser } from "@/lib/rbac";
import type { RoleKey } from "@prisma/client";

const user = (role: RoleKey, employeeId: string | null = "emp-1"): AuthzUser => ({ id: "u1", role, permissions: effectivePermissions(role), employeeId });

describe("RBAC — role defaults", () => {
  it("defines permissions for all 10 roles", () => {
    expect(Object.keys(ROLE_PERMISSIONS)).toHaveLength(10);
    expect(STAFF_ROLES).toHaveLength(9);
  });
  it("a sales rep cannot see CEO / finance data", () => {
    const rep = user("SALES_REP");
    for (const p of ["company.dashboard", "finance.reports", "finance.expenses.write", "commissions.read.all", "crm.leads.read.all", "users.manage", "company.audit"] as const) expect(can(rep, p)).toBe(false);
  });
  it("a coach has no CRM, finance or billing access", () => {
    const coach = user("FINANCIAL_COACH");
    for (const p of ["crm.leads.read.own", "crm.leads.read.all", "finance.reports", "billing.subscriptions.write", "coaching.clients.read.all"] as const) expect(can(coach, p)).toBe(false);
    expect(can(coach, "coaching.clients.read.own")).toBe(true);
  });
  it("marketing cannot approve external publishing by default", () => {
    expect(can(user("MARKETING_MANAGER"), "marketing.publish.approve")).toBe(false);
    expect(can(user("FOUNDER"), "marketing.publish.approve")).toBe(true);
  });
  it("support can request but not approve refunds (separation of duties)", () => {
    const s = user("SUPPORT");
    expect(can(s, "billing.refunds.request")).toBe(true);
    expect(can(s, "billing.refunds.approve")).toBe(false);
  });
  it("customers only get self-service", () => {
    expect([...effectivePermissions("CUSTOMER")].sort()).toEqual(["chat.use", "self.app"]);
  });
});

describe("RBAC — per-user overrides", () => {
  it("allow adds and deny removes; deny beats the role default", () => {
    const p = effectivePermissions("SALES_REP", [{ key: "marketing.read", allow: true }, { key: "crm.leads.write", allow: false }]);
    expect(p.has("marketing.read")).toBe(true);
    expect(p.has("crm.leads.write")).toBe(false);
  });
  it("a customer can never be granted staff permissions", () => {
    const p = effectivePermissions("CUSTOMER", [{ key: "finance.reports", allow: true }, { key: "company.dashboard", allow: true }]);
    expect(p.has("finance.reports")).toBe(false);
    expect(p.has("company.dashboard")).toBe(false);
  });
  it("unknown permission keys are ignored", () => {
    const p = effectivePermissions("SALES_REP", [{ key: "root.everything", allow: true }]);
    expect([...p].some((k) => (k as string) === "root.everything")).toBe(false);
  });
});

describe("Record-level scopes", () => {
  it("rep sees only own leads; manager sees all", () => {
    expect(leadScope(user("SALES_REP", "rep-7"))).toEqual({ ownerId: "rep-7" });
    expect(leadScope(user("SALES_MANAGER"))).toEqual({});
  });
  it("coach sees only actively assigned clients", () => {
    expect(customerScope(user("FINANCIAL_COACH", "c-1"))).toEqual({ coachAssignments: { some: { coachId: "c-1", active: true } } });
  });
  it("roles without access are rejected, not given an empty filter", () => {
    expect(() => leadScope(user("FINANCIAL_COACH"))).toThrow(ForbiddenError);
    expect(() => customerScope(user("SALES_REP"))).toThrow(ForbiddenError);
    expect(() => commissionScope(user("SUPPORT"))).toThrow(ForbiddenError);
    expect(() => leadScope(user("CUSTOMER", null))).toThrow(ForbiddenError);
  });
  it("rep commission scope is own only", () => {
    expect(commissionScope(user("SALES_REP", "rep-9"))).toEqual({ repId: "rep-9" });
  });
});
