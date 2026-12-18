import { describe, it, expect, vi, beforeEach } from "vitest";
import type { RoleKey } from "@prisma/client";
import { db } from "@/lib/db";
import { effectivePermissions, ForbiddenError, type PermissionKey } from "@/lib/rbac";
import { makeEmployee, makePayingCustomer, makeUser } from "../helpers/fixtures";

// Server actions read the signed-in user from the session; tests inject one.
const state = vi.hoisted(() => ({ user: null as null | { id: string; role: RoleKey; permissions: Set<string>; employeeId: string | null; customerId: string | null; twoFactorEnabled: boolean } }));
vi.mock("next/cache", () => ({ revalidatePath: () => {}, revalidateTag: () => {} }));
vi.mock("@/lib/session", () => ({
  getCurrentUser: async () => state.user,
  requireUser: async (perm?: PermissionKey | PermissionKey[]) => {
    if (!state.user) throw new ForbiddenError("נדרשת התחברות");
    const perms = perm ? (Array.isArray(perm) ? perm : [perm]) : [];
    if (perms.length && !perms.some((p) => state.user!.permissions.has(p))) throw new ForbiddenError();
    return state.user;
  },
  requirePage: async () => state.user,
}));

async function signIn(role: RoleKey, opts: { employee?: boolean } = {}) {
  if (opts.employee) {
    const e = await makeEmployee(role, role === "FINANCIAL_COACH" ? "coaching" : "sales");
    state.user = { id: e.user.id, role, permissions: effectivePermissions(role), employeeId: e.employee.id, customerId: null, twoFactorEnabled: true };
  } else {
    const u = await makeUser(role);
    state.user = { id: u.id, role, permissions: effectivePermissions(role), employeeId: null, customerId: null, twoFactorEnabled: true };
  }
  return state.user!;
}

beforeEach(() => { state.user = null; });

describe("Server actions enforce permissions on the server", () => {
  it("a sales rep cannot change prices or record company expenses", async () => {
    await signIn("SALES_REP", { employee: true });
    const { savePlanAction } = await import("@/lib/actions/billing");
    const { saveExpenseAction } = await import("@/lib/actions/finance");
    const plan = await db.plan.findUniqueOrThrow({ where: { slug: "plus-premium" } });
    const r1 = await savePlanAction(plan.id, { name: plan.name, tagline: "x", monthlyPrice: 1, benefits: ["x"], isActive: true });
    const r2 = await saveExpenseAction(null, { category: "INFRASTRUCTURE", kind: "ACTUAL", description: "x", amount: 10, vatAmount: 0, isDirectCost: false, incurredAt: new Date().toISOString() } as never);
    expect(r1.ok).toBe(false);
    expect(r2.ok).toBe(false);
    expect((await db.plan.findUniqueOrThrow({ where: { id: plan.id } })).monthlyPrice.toNumber()).not.toBe(1);
  });

  it("a coach cannot act on a client who is not assigned to them", async () => {
    const { customer } = await makePayingCustomer("plus-savings");
    await signIn("FINANCIAL_COACH", { employee: true });
    const { saveCoachNotesAction } = await import("@/lib/actions/coach");
    const r = await saveCoachNotesAction(customer.id, "הערה");
    expect(r).toMatchObject({ ok: false });
  });

  it("marketing cannot approve external publishing; the CEO can", async () => {
    await signIn("MARKETING_MANAGER", { employee: true });
    const { saveLandingPageAction, publishLandingPageAction } = await import("@/lib/actions/marketing");
    const slug = `t-${Date.now()}`;
    expect((await saveLandingPageAction(null, { slug, title: "בדיקה", headline: "כותרת" })).ok).toBe(true);
    const lp = await db.landingPage.findUniqueOrThrow({ where: { slug } });
    expect((await publishLandingPageAction(lp.id, true)).ok).toBe(false);
    expect((await db.landingPage.findUniqueOrThrow({ where: { id: lp.id } })).isPublished).toBe(false);
    await signIn("FOUNDER");
    expect((await publishLandingPageAction(lp.id, true)).ok).toBe(true);
  });

  it("the business-coaching expense cannot be recorded until the CEO activates it", async () => {
    await db.expense.updateMany({ where: { category: "BUSINESS_COACHING", kind: "RECURRING_TEMPLATE" }, data: { isActive: false } });
    if (!(await db.expense.count({ where: { category: "BUSINESS_COACHING", kind: "RECURRING_TEMPLATE" } })))
      await db.expense.create({ data: { category: "BUSINESS_COACHING", kind: "RECURRING_TEMPLATE", description: "ליווי עסקי מתן ניסטור", amount: 3000, incurredAt: new Date(), isActive: false } });
    await signIn("FINANCE_MANAGER", { employee: true });
    const { saveExpenseAction } = await import("@/lib/actions/finance");
    const r = await saveExpenseAction(null, { category: "BUSINESS_COACHING", kind: "ACTUAL", description: "ליווי", amount: 3000, vatAmount: 0, isDirectCost: false, incurredAt: new Date().toISOString() } as never);
    expect(r).toMatchObject({ ok: false });
  });

  it("an admin cannot grant a permission they don't hold, nor edit their own access", async () => {
    const admin = await signIn("ADMIN");
    const target = await makeUser("SALES_REP");
    const { setPermissionOverrideAction } = await import("@/lib/actions/settings");
    expect((await setPermissionOverrideAction(target.id, "finance.reports", "allow")).ok).toBe(false);
    expect((await setPermissionOverrideAction(admin.id, "crm.leads.read.all", "deny")).ok).toBe(false);
    expect((await setPermissionOverrideAction(target.id, "marketing.read", "deny")).ok).toBe(true);
  });

  it("unauthenticated calls are rejected", async () => {
    const { savePlanAction } = await import("@/lib/actions/billing");
    expect((await savePlanAction("x", { name: "x", tagline: "", monthlyPrice: 1, benefits: [], isActive: true })).ok).toBe(false);
  });
});
