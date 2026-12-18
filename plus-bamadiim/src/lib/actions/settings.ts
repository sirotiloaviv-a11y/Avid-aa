"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma, type RoleKey } from "@prisma/client";
import { db } from "../db";
import { requireUser } from "../session";
import { runAction, UserError } from "../actions";
import { ForbiddenError, PERMISSIONS, can, type PermissionKey } from "../rbac";
import { audit } from "../audit";
import { setSetting } from "../settings";

const PRIVILEGED: RoleKey[] = ["FOUNDER", "ADMIN"];

async function guardTarget(actor: { id: string; role: RoleKey }, userId: string) {
  if (userId === actor.id) throw new UserError("לא ניתן לשנות הרשאות לעצמך");
  const target = await db.user.findUniqueOrThrow({ where: { id: userId }, include: { role: true } });
  if (target.role.key === "CUSTOMER") throw new UserError("הרשאות לקוחות אינן ניתנות לעריכה");
  if (PRIVILEGED.includes(target.role.key) && actor.role !== "FOUNDER") throw new ForbiddenError("רק המייסד יכול לשנות הרשאות של מנהלים");
  return target;
}

/** Per-user permission override: default (role) / allow / deny. No privilege escalation: you can only grant what you hold. */
export async function setPermissionOverrideAction(userId: string, key: string, mode: "default" | "allow" | "deny") {
  return runAction(async () => {
    const actor = await requireUser("users.manage");
    if (!(key in PERMISSIONS) || key === "self.app") throw new UserError("הרשאה לא מוכרת");
    await guardTarget(actor, userId);
    if (mode === "allow" && !can(actor, key as PermissionKey)) throw new ForbiddenError("לא ניתן להעניק הרשאה שאין לך");
    const perm = await db.permission.findUniqueOrThrow({ where: { key } });
    if (mode === "default") await db.userPermissionOverride.deleteMany({ where: { userId, permissionId: perm.id } });
    else await db.userPermissionOverride.upsert({ where: { userId_permissionId: { userId, permissionId: perm.id } }, create: { userId, permissionId: perm.id, allow: mode === "allow" }, update: { allow: mode === "allow" } });
    await audit({ actorId: actor.id, action: "permission.override", entity: "User", entityId: userId, meta: { key, mode } });
    revalidatePath("/dashboard/settings");
  }, "ההרשאה עודכנה");
}

export async function changeRoleAction(userId: string, role: RoleKey) {
  return runAction(async () => {
    const actor = await requireUser("users.manage");
    const r = z.enum(["ADMIN", "SALES_MANAGER", "SALES_REP", "FINANCIAL_COACH", "DIGITAL_MENTOR", "SUPPORT", "MARKETING_MANAGER", "FINANCE_MANAGER"]).parse(role);
    const target = await guardTarget(actor, userId);
    if (target.role.key === "FOUNDER") throw new ForbiddenError("לא ניתן לשנות את תפקיד המייסד");
    if (r === "ADMIN" && actor.role !== "FOUNDER") throw new ForbiddenError("רק המייסד יכול למנות מנהל מערכת");
    const roleRow = await db.role.findUniqueOrThrow({ where: { key: r } });
    await db.$transaction([
      db.user.update({ where: { id: userId }, data: { roleId: roleRow.id } }),
      db.userPermissionOverride.deleteMany({ where: { userId } }),
      db.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
    await audit({ actorId: actor.id, action: "user.role_changed", entity: "User", entityId: userId, meta: { from: target.role.key, to: r } });
    revalidatePath("/dashboard/settings");
  }, "התפקיד עודכן. המשתמש יתבקש להתחבר מחדש.");
}

export async function saveOperationalSettingsAction(input: { companyName: string; telegramReportHour: number; chatStart: number; chatEnd: number; chatDays: number[] }) {
  return runAction(async () => {
    const user = await requireUser("company.settings");
    const d = z.object({ companyName: z.string().trim().min(2).max(80), telegramReportHour: z.number().int().min(0).max(23), chatStart: z.number().int().min(0).max(23), chatEnd: z.number().int().min(1).max(24), chatDays: z.array(z.number().int().min(0).max(6)).max(7) }).refine((v) => v.chatEnd > v.chatStart, "שעת הסיום חייבת להיות אחרי שעת ההתחלה").parse(input);
    await setSetting("companyName", d.companyName);
    await setSetting("telegramReportHour", d.telegramReportHour);
    await setSetting("chatHours", { start: d.chatStart, end: d.chatEnd, days: d.chatDays });
    await audit({ actorId: user.id, action: "settings.operational.updated", entity: "BusinessSetting", meta: d });
    revalidatePath("/dashboard/settings");
  }, "ההגדרות נשמרו");
}

/**
 * Data deletion: anonymises personal identifiers and disables the account.
 * Financial records (payments, invoices) are retained as required by law, linked only to the anonymised user.
 */
export async function decideDeletionAction(id: string, approve: boolean, note?: string) {
  return runAction(async () => {
    const actor = await requireUser("users.manage");
    const req = await db.dataDeletionRequest.findUniqueOrThrow({ where: { id } });
    if (req.status !== "PENDING") throw new UserError("הבקשה כבר טופלה");
    if (approve) {
      const active = await db.subscription.count({ where: { customer: { userId: req.userId }, status: { in: ["ACTIVE", "PAST_DUE", "PAUSED", "PENDING"] } } });
      if (active) throw new UserError("ללקוח יש מנוי פעיל — יש לבטל אותו לפני מחיקת המידע");
      const anon = `deleted-${req.userId.slice(-8)}`;
      await db.$transaction(async (tx) => {
        await tx.user.update({ where: { id: req.userId }, data: { email: `${anon}@deleted.invalid`, firstName: "משתמש", lastName: "שנמחק", phone: null, avatarUrl: null, isActive: false, twoFactorEnabled: false, twoFactorSecret: null } });
        await tx.session.updateMany({ where: { userId: req.userId, revokedAt: null }, data: { revokedAt: new Date() } });
        await tx.personalTransaction.deleteMany({ where: { customer: { userId: req.userId } } });
        await tx.personalBudget.deleteMany({ where: { customer: { userId: req.userId } } });
        await tx.savingGoal.deleteMany({ where: { customer: { userId: req.userId } } });
        await tx.financialPlan.deleteMany({ where: { customer: { userId: req.userId } } });
        await tx.customer.updateMany({ where: { userId: req.userId }, data: { profile: Prisma.DbNull, interests: [], desiredSkill: null } });
        await tx.lead.updateMany({ where: { customer: { userId: req.userId } }, data: { firstName: "ליד", lastName: "שנמחק", phone: "0000000000", email: null, goals: null, quizAnswers: Prisma.DbNull } });
        await tx.dataDeletionRequest.update({ where: { id }, data: { status: "COMPLETED", completedAt: new Date(), reason: note ?? req.reason } });
      });
    } else {
      await db.dataDeletionRequest.update({ where: { id }, data: { status: "REJECTED", completedAt: new Date(), reason: z.string().trim().min(3, "יש לציין סיבה").max(500).parse(note ?? "") } });
    }
    await audit({ actorId: actor.id, action: approve ? "privacy.deletion.completed" : "privacy.deletion.rejected", entity: "DataDeletionRequest", entityId: id });
    revalidatePath("/dashboard/settings");
  }, approve ? "המידע האישי נמחק והחשבון הושבת" : "הבקשה נדחתה");
}
