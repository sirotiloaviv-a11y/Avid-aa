"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { db } from "../db";
import { requireUser } from "../session";
import { runAction, UserError } from "../actions";
import { audit } from "../audit";
import { randomToken } from "../crypto";
import { signInviteToken } from "../tokens";
import { sendMessage } from "../messaging";
import { recordActivity, notify } from "../events";

const staffRoles = ["ADMIN", "SALES_MANAGER", "SALES_REP", "FINANCIAL_COACH", "DIGITAL_MENTOR", "SUPPORT", "MARKETING_MANAGER", "FINANCE_MANAGER"] as const;

const InviteInput = z.object({
  firstName: z.string().trim().min(2).max(40), lastName: z.string().trim().min(2).max(40), email: z.string().trim().toLowerCase().email(),
  phone: z.string().trim().max(20).optional(), role: z.enum(staffRoles), departmentId: z.string().min(1), title: z.string().trim().min(2).max(80),
  managerId: z.string().optional(), baseSalary: z.coerce.number().min(0).max(1_000_000), startDate: z.string().min(8),
  commissionModel: z.enum(["NONE", "FIXED", "PERCENT", "TIERED"]).default("NONE"),
});

/** Invite: creates the account with an unusable random password and emails a single-use password-set link (sandbox). */
export async function inviteEmployeeAction(input: z.input<typeof InviteInput>) {
  return runAction(async () => {
    const user = await requireUser("hr.manage");
    const d = InviteInput.parse(input);
    if (await db.user.findUnique({ where: { email: d.email } })) throw new UserError("כבר קיים משתמש עם אימייל זה");
    const role = await db.role.findUniqueOrThrow({ where: { key: d.role } });
    const passwordHash = await bcrypt.hash(randomToken(32), 10);
    const u = await db.user.create({ data: { email: d.email, firstName: d.firstName, lastName: d.lastName, phone: d.phone, roleId: role.id, passwordHash } });
    const e = await db.employee.create({ data: { userId: u.id, departmentId: d.departmentId, title: d.title, managerId: d.managerId || null, baseSalary: d.baseSalary, startDate: new Date(d.startDate), commissionModel: d.commissionModel, status: "INVITED" } });
    const token = signInviteToken(u.id, passwordHash);
    await sendMessage({ channel: "EMAIL", to: d.email, userId: u.id, template: "staff_invite", body: `שלום ${d.firstName}, הוזמנת להצטרף לצוות פלוס במדים. להגדרת סיסמה: ${process.env.APP_URL}/invite?token=${token}` });
    await audit({ actorId: user.id, action: "hr.employee.invited", entity: "Employee", entityId: e.id, meta: { role: d.role } });
    await recordActivity("hr.invite", `הוזמן/ה עובד/ת חדש/ה: ${d.firstName} (${d.title})`, "INFO");
    revalidatePath("/dashboard/hr");
  }, "ההזמנה נשלחה (Sandbox — נשמרה בתיבת הדואר היוצא)");
}

const EmpUpdate = z.object({ title: z.string().trim().min(2).max(80), departmentId: z.string(), managerId: z.string().optional().nullable(), baseSalary: z.coerce.number().min(0).max(1_000_000), commissionModel: z.enum(["NONE", "FIXED", "PERCENT", "TIERED"]), commissionFixed: z.coerce.number().min(0).max(100000), commissionPct: z.coerce.number().min(0).max(100), maxClients: z.coerce.number().int().min(0).max(500), roundRobinWeight: z.coerce.number().int().min(0).max(10) });

export async function updateEmployeeAction(id: string, input: z.input<typeof EmpUpdate>) {
  return runAction(async () => {
    const user = await requireUser("hr.manage");
    const d = EmpUpdate.parse(input);
    if (d.managerId === id) throw new UserError("עובד לא יכול לנהל את עצמו");
    await db.employee.update({ where: { id }, data: { ...d, managerId: d.managerId || null } });
    await audit({ actorId: user.id, action: "hr.employee.updated", entity: "Employee", entityId: id });
    revalidatePath("/dashboard/hr");
  }, "פרטי העובד עודכנו");
}

/** Disable access: terminate, deactivate the user and revoke every live session immediately. */
export async function setEmployeeAccessAction(id: string, enabled: boolean) {
  return runAction(async () => {
    const user = await requireUser("hr.manage");
    const e = await db.employee.findUniqueOrThrow({ where: { id }, include: { user: { include: { role: true } } } });
    if (e.userId === user.id) throw new UserError("לא ניתן לחסום את עצמך");
    if (e.user.role.key === "FOUNDER") throw new UserError("לא ניתן לחסום את המייסד");
    await db.$transaction([
      db.employee.update({ where: { id }, data: { status: enabled ? "ACTIVE" : "TERMINATED" } }),
      db.user.update({ where: { id: e.userId }, data: { isActive: enabled } }),
      ...(enabled ? [] : [db.session.updateMany({ where: { userId: e.userId, revokedAt: null }, data: { revokedAt: new Date() } })]),
    ]);
    await audit({ actorId: user.id, action: enabled ? "hr.access.enabled" : "hr.access.disabled", entity: "Employee", entityId: id });
    revalidatePath("/dashboard/hr");
  }, enabled ? "הגישה הופעלה" : "הגישה נחסמה וכל החיבורים נותקו");
}

export async function decideLeaveAction(id: string, approve: boolean) {
  return runAction(async () => {
    const user = await requireUser("hr.manage");
    const l = await db.leaveRequest.update({ where: { id }, data: { status: approve ? "APPROVED" : "REJECTED" }, include: { employee: true } });
    await notify(l.employee.userId, { title: approve ? "בקשת החופשה אושרה" : "בקשת החופשה נדחתה", severity: approve ? "SUCCESS" : "INFO", href: "/dashboard/tasks", dedupeKey: `leave:${id}` });
    await audit({ actorId: user.id, action: approve ? "hr.leave.approved" : "hr.leave.rejected", entity: "LeaveRequest", entityId: id });
    revalidatePath("/dashboard/hr");
  }, approve ? "אושר" : "נדחה");
}

export async function requestLeaveAction(startDate: string, endDate: string, reason?: string) {
  return runAction(async () => {
    const user = await requireUser("tasks.use");
    if (!user.employeeId) throw new UserError("רק לעובדים");
    const s = new Date(startDate), e = new Date(endDate);
    if (!(e >= s)) throw new UserError("תאריך סיום לפני תאריך התחלה");
    await db.leaveRequest.create({ data: { employeeId: user.employeeId, startDate: s, endDate: e, reason: reason?.slice(0, 300) } });
    revalidatePath("/dashboard/tasks"); revalidatePath("/dashboard/hr");
  }, "הבקשה נשלחה");
}

export async function addShiftAction(employeeId: string, startsAt: string, endsAt: string, note?: string) {
  return runAction(async () => {
    const user = await requireUser("hr.manage");
    const s = new Date(startsAt), e = new Date(endsAt);
    if (!(e > s)) throw new UserError("שעת סיום לפני התחלה");
    const clash = await db.shift.findFirst({ where: { employeeId, startsAt: { lt: e }, endsAt: { gt: s } } });
    if (clash) throw new UserError("קיימת משמרת חופפת");
    await db.shift.create({ data: { employeeId, startsAt: s, endsAt: e, note: note?.slice(0, 200) } });
    await audit({ actorId: user.id, action: "hr.shift.created", entity: "Employee", entityId: employeeId });
    revalidatePath("/dashboard/hr");
  }, "המשמרת נוספה");
}

export async function deleteShiftAction(id: string) {
  return runAction(async () => { await requireUser("hr.manage"); await db.shift.delete({ where: { id } }); revalidatePath("/dashboard/hr"); });
}
