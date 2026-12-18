"use server";
import { revalidatePath } from "next/cache";
import { db } from "../db";
import { requireUser } from "../session";
import { runAction, UserError } from "../actions";
import { encrypt, decrypt } from "../crypto";
import { generateTotpSecret, verifyTotp, otpauthUrl } from "../totp";
import { signToken, verifyToken } from "../tokens";
import { audit } from "../audit";

/** Step 1: create a secret. It is returned once (signed, short-lived) and only persisted after a valid code. */
export async function begin2faAction() {
  return runAction(async () => {
    const user = await requireUser(undefined, { skip2fa: true });
    const secret = generateTotpSecret();
    const pending = signToken({ uid: user.id, s: encrypt(secret), purpose: "2fa_setup" }, 600);
    const u = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { email: true } });
    return { secret, url: otpauthUrl(secret, u.email), pending };
  });
}

export async function confirm2faAction(pending: string, code: string) {
  return runAction(async () => {
    const user = await requireUser(undefined, { skip2fa: true });
    const t = verifyToken<{ uid: string; s: string; purpose: string }>(pending);
    if (!t || t.uid !== user.id || t.purpose !== "2fa_setup") throw new UserError("תהליך ההגדרה פג תוקף — התחילו מחדש");
    if (!verifyTotp(decrypt(t.s), code.trim())) throw new UserError("הקוד שגוי");
    await db.user.update({ where: { id: user.id }, data: { twoFactorEnabled: true, twoFactorSecret: t.s } });
    await audit({ actorId: user.id, action: "auth.2fa_enabled", entity: "User", entityId: user.id });
    revalidatePath("/security");
  }, "אימות דו-שלבי הופעל");
}

export async function disable2faAction(code: string) {
  return runAction(async () => {
    const user = await requireUser(undefined, { skip2fa: true });
    const u = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    if (!u.twoFactorSecret || !verifyTotp(decrypt(u.twoFactorSecret), code.trim())) throw new UserError("הקוד שגוי");
    if (process.env.REQUIRE_STAFF_2FA === "true" && user.role !== "CUSTOMER") throw new UserError("אימות דו-שלבי הוא חובה לעובדים");
    await db.user.update({ where: { id: user.id }, data: { twoFactorEnabled: false, twoFactorSecret: null } });
    await audit({ actorId: user.id, action: "auth.2fa_disabled", entity: "User", entityId: user.id });
    revalidatePath("/security");
  }, "אימות דו-שלבי בוטל");
}

export async function revokeSessionAction(sessionId: string) {
  return runAction(async () => {
    const user = await requireUser(undefined, { skip2fa: true });
    const r = await db.session.updateMany({ where: { id: sessionId, userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } });
    if (!r.count) throw new UserError("החיבור לא נמצא");
    await audit({ actorId: user.id, action: "auth.session_revoked", entity: "Session", entityId: sessionId });
    revalidatePath("/security");
  }, "החיבור נותק");
}

export async function revokeOtherSessionsAction() {
  return runAction(async () => {
    const user = await requireUser(undefined, { skip2fa: true });
    await db.session.updateMany({ where: { userId: user.id, revokedAt: null, id: { not: user.sessionId } }, data: { revokedAt: new Date() } });
    await audit({ actorId: user.id, action: "auth.sessions_revoked_all", entity: "User", entityId: user.id });
    revalidatePath("/security");
  }, "כל החיבורים האחרים נותקו");
}
