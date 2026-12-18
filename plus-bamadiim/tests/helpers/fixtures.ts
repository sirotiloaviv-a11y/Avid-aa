import { randomUUID } from "node:crypto";
import type { RoleKey } from "@prisma/client";
import { db } from "@/lib/db";
import { effectivePermissions, type AuthzUser } from "@/lib/rbac";
import { createPaymentLink } from "@/lib/billing/checkout";
import { processWebhook } from "@/lib/billing/webhooks";
import { sandboxProvider } from "@/lib/billing/providers";
import { hmacSha256 } from "@/lib/crypto";

const uid = () => randomUUID().slice(0, 8);

export async function makeUser(role: RoleKey, extra: { first?: string } = {}) {
  const r = await db.role.findUniqueOrThrow({ where: { key: role } });
  return db.user.create({ data: { email: `${role.toLowerCase()}-${uid()}@test.invalid`, firstName: extra.first ?? "בדיקה", lastName: role, roleId: r.id, passwordHash: "x" } });
}

export async function makeEmployee(role: RoleKey, dept = "sales") {
  const user = await makeUser(role);
  const department = await db.department.findFirstOrThrow({ where: { key: dept } }).catch(() => db.department.findFirstOrThrow());
  const employee = await db.employee.create({ data: { userId: user.id, departmentId: department.id, title: role, startDate: new Date() } });
  return { user, employee };
}

export function authz(role: RoleKey, ids: { id?: string; employeeId?: string | null; customerId?: string | null } = {}): AuthzUser {
  return { id: ids.id ?? `u-${uid()}`, role, permissions: effectivePermissions(role), employeeId: ids.employeeId ?? null, customerId: ids.customerId ?? null };
}

export async function makeLead(ownerId: string | null) {
  return db.lead.create({ data: { firstName: "ליד", lastName: uid(), phone: `050${Math.floor(1e6 + Math.random() * 8e6)}`, email: `lead-${uid()}@test.invalid`, ownerId } });
}

export function signedBody(body: object) {
  const raw = JSON.stringify(body);
  return { raw, signature: hmacSha256(process.env.PAYMENT_WEBHOOK_SECRET!, raw) };
}

/** Deliver a sandbox webhook through the same pipeline as the HTTP route (verify → parse → process). */
export async function deliver(body: { id: string; type: string; reference: string; amount: string | number; currency?: string; token?: string }, opts: { badSignature?: boolean } = {}) {
  const { raw, signature } = signedBody(body);
  const headers = new Headers({ "x-signature": opts.badSignature ? "deadbeef" : signature });
  const ok = sandboxProvider.verifyWebhook(raw, headers);
  return processWebhook("sandbox", sandboxProvider.parseWebhook(raw), JSON.parse(raw), ok);
}

/** Lead → payment link → successful payment → active customer. Returns all the pieces. */
export async function makePayingCustomer(planSlug = "plus-income", opts: { token?: string } = {}) {
  const rep = await makeEmployee("SALES_REP");
  const lead = await makeLead(rep.employee.id);
  const plan = await db.plan.findUniqueOrThrow({ where: { slug: planSlug } });
  const link = await createPaymentLink({ leadId: lead.id, planId: plan.id });
  const payment = await db.payment.findUniqueOrThrow({ where: { reference: link.reference } });
  const res = await deliver({ id: `evt-${uid()}`, type: "payment.succeeded", reference: link.reference, amount: payment.amount.toString(), token: opts.token ?? `tok_${uid()}` });
  const fresh = await db.payment.findUniqueOrThrow({ where: { id: payment.id }, include: { subscription: true } });
  const customer = await db.customer.findFirstOrThrow({ where: { lead: { id: lead.id } } });
  const subscription = await db.subscription.findFirstOrThrow({ where: { customerId: customer.id } });
  return { rep, lead, plan, link, payment: fresh, customer, subscription, webhookResult: res };
}
