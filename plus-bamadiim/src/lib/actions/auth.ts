"use server";
import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { headers } from "next/headers";
import { signIn, signOut } from "../auth";
import { db } from "../db";
import { getCurrentUser } from "../session";
import { homeFor } from "../rbac";
import { audit } from "../audit";
import { verifyToken, inviteFingerprint } from "../tokens";
import { rateLimit } from "../ratelimit";
import { sha256 } from "../crypto";
import { pickSalesRep } from "../assignment";
import { recordActivity } from "../events";

export type LoginState = { error?: string; needs2fa?: boolean; email?: string } | undefined;

const ERRORS: Record<string, string> = {
  invalid: "אימייל או סיסמה שגויים",
  "2fa_invalid": "קוד האימות שגוי",
  locked: "החשבון ננעל זמנית עקב ניסיונות כושלים. נסו שוב בעוד 15 דקות.",
  rate_limited: "יותר מדי ניסיונות. נסו שוב מאוחר יותר.",
};

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "");
  try {
    await signIn("credentials", { email, password: formData.get("password"), code: formData.get("code") || undefined, redirect: false });
  } catch (e) {
    if (e instanceof AuthError) {
      const code = (e as AuthError & { code?: string }).code ?? "invalid";
      if (code === "2fa_required") return { needs2fa: true, email };
      return { error: ERRORS[code] ?? ERRORS.invalid, needs2fa: code === "2fa_invalid", email };
    }
    throw e;
  }
  const u = await db.user.findUnique({ where: { email: email.toLowerCase().trim() }, include: { role: true } });
  redirect(u ? homeFor(u.role.key) : "/");
}

export async function logoutAction() {
  const user = await getCurrentUser();
  if (user) {
    await db.session.update({ where: { id: user.sessionId }, data: { revokedAt: new Date() } });
    await audit({ actorId: user.id, action: "auth.logout", entity: "Session", entityId: user.sessionId });
  }
  await signOut({ redirectTo: "/login" });
}

const RegisterSchema = z.object({
  firstName: z.string().trim().min(2, "שם פרטי קצר מדי").max(40),
  lastName: z.string().trim().min(2, "שם משפחה קצר מדי").max(40),
  email: z.string().trim().email("אימייל לא תקין").max(200),
  phone: z.string().trim().regex(/^0\d{1,2}-?\d{7}$/, "מספר טלפון לא תקין"),
  password: z.string().min(10, "סיסמה של 10 תווים לפחות").max(200).regex(/[A-Za-z]/, "הסיסמה צריכה לכלול אות").regex(/\d/, "הסיסמה צריכה לכלול ספרה"),
  planSlug: z.string().optional(),
  terms: z.literal("on", { message: "יש לאשר את תנאי השימוש ומדיניות הפרטיות" }),
  marketing: z.string().optional(),
});

export type RegisterState = { error?: string; fieldErrors?: Record<string, string> } | undefined;

/** Self-registration: creates the customer account + a lead (CRM), then sends the user to the provider-hosted checkout. */
export async function registerAction(_prev: RegisterState, formData: FormData): Promise<RegisterState> {
  const parsed = RegisterSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return { fieldErrors };
  }
  const h = await headers();
  const rl = await rateLimit(`register:${sha256(h.get("x-forwarded-for") ?? "local")}`, 5, 3600);
  if (!rl.ok) return { error: "יותר מדי ניסיונות הרשמה. נסו שוב מאוחר יותר." };
  const d = parsed.data;
  const email = d.email.toLowerCase();
  if (await db.user.findUnique({ where: { email } })) return { error: "קיים כבר חשבון עם האימייל הזה. אפשר להתחבר." };
  const role = await db.role.findUniqueOrThrow({ where: { key: "CUSTOMER" } });
  const plan = await db.plan.findFirst({ where: { slug: d.planSlug ?? "plus-income", isActive: true } }) ?? (await db.plan.findFirstOrThrow({ where: { isActive: true } }));
  const user = await db.user.create({ data: { email, firstName: d.firstName, lastName: d.lastName, phone: d.phone, roleId: role.id, passwordHash: await bcrypt.hash(d.password, 12) } });
  const customer = await db.customer.create({ data: { userId: user.id } });
  await db.consentRecord.createMany({ data: [
    { userId: user.id, kind: "TERMS", granted: true, source: "register" },
    { userId: user.id, kind: "PRIVACY", granted: true, source: "register" },
    { userId: user.id, kind: "MARKETING", granted: d.marketing === "on", source: "register" },
  ] });
  const ownerId = await pickSalesRep();
  await db.lead.create({ data: { firstName: d.firstName, lastName: d.lastName, phone: d.phone, email, source: "LANDING_PAGE", stage: "PAYMENT_LINK_SENT", requestedPlanId: plan.id, ownerId, marketingConsent: d.marketing === "on", customerId: customer.id, activities: { create: { type: "SYSTEM", content: "נרשם/ה באתר ועבר/ה לעמוד תשלום" } } } });
  await recordActivity("lead.created", `ליד חדש נרשם באתר: ${d.firstName}`, "INFO");
  await audit({ actorId: user.id, action: "auth.register", entity: "User", entityId: user.id });
  await signIn("credentials", { email, password: d.password, redirect: false });
  redirect(`/app/subscribe?plan=${plan.slug}`);
}

export type InviteState = { error?: string } | undefined;

export async function acceptInviteAction(_prev: InviteState, formData: FormData): Promise<InviteState> {
  const token = String(formData.get("token") ?? "");
  const password = String(formData.get("password") ?? "");
  const data = verifyToken<{ uid: string; purpose: string; fp: string }>(token);
  if (!data || data.purpose !== "invite") return { error: "הקישור אינו תקף או שפג תוקפו" };
  const target = await db.user.findUnique({ where: { id: data.uid }, select: { passwordHash: true } });
  if (!target || inviteFingerprint(target.passwordHash) !== data.fp) return { error: "הקישור כבר נוצל או שאינו תקף" };
  if (password.length < 10 || !/\d/.test(password) || !/[A-Za-z]/.test(password)) return { error: "סיסמה של 10 תווים לפחות, כולל אות וספרה" };
  const user = await db.user.update({ where: { id: data.uid }, data: { passwordHash: await bcrypt.hash(password, 12), isActive: true } });
  await db.employee.updateMany({ where: { userId: user.id, status: "INVITED" }, data: { status: "ACTIVE" } });
  await audit({ actorId: user.id, action: "auth.invite_accepted", entity: "User", entityId: user.id });
  redirect("/login?invited=1");
}
