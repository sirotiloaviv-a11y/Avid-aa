import { describe, it, expect } from "vitest";
import { db } from "@/lib/db";
import { customerScope, leadScope } from "@/lib/rbac";
import { makeEmployee, makeLead, makePayingCustomer, authz } from "../helpers/fixtures";
import { monthSummary } from "@/lib/customer-queries";

describe("Data isolation", () => {
  it("a rep only sees their own leads", async () => {
    const a = await makeEmployee("SALES_REP"), b = await makeEmployee("SALES_REP");
    const la = await makeLead(a.employee.id), lb = await makeLead(b.employee.id);
    const visible = await db.lead.findMany({ where: { id: { in: [la.id, lb.id] }, ...leadScope(authz("SALES_REP", { employeeId: a.employee.id })) } });
    expect(visible.map((l) => l.id)).toEqual([la.id]);
  });

  it("a coach cannot see clients that are not assigned to them", async () => {
    const { customer } = await makePayingCustomer("plus-savings");
    const assignment = await db.coachAssignment.findFirst({ where: { customerId: customer.id, active: true } });
    const stranger = await makeEmployee("FINANCIAL_COACH", "coaching");
    const seenByStranger = await db.customer.findFirst({ where: { id: customer.id, ...customerScope(authz("FINANCIAL_COACH", { employeeId: stranger.employee.id })) } });
    expect(seenByStranger).toBeNull();
    if (assignment) {
      const seenByOwnCoach = await db.customer.findFirst({ where: { id: customer.id, ...customerScope(authz("FINANCIAL_COACH", { employeeId: assignment.coachId })) } });
      expect(seenByOwnCoach?.id).toBe(customer.id);
    }
  });

  it("customer money queries are keyed by customer id — one customer never sees another's transactions", async () => {
    const a = (await makePayingCustomer("plus-savings")).customer, b = (await makePayingCustomer("plus-savings")).customer;
    await db.personalTransaction.create({ data: { customerId: a.id, type: "EXPENSE", category: "FOOD", amount: 123.45, occurredAt: new Date(), description: "A-only" } });
    const sb = await monthSummary(b.id);
    expect(sb.expense).toBe(0);
    const sa = await monthSummary(a.id);
    expect(sa.expense).toBeCloseTo(123.45, 2);
  });
});
