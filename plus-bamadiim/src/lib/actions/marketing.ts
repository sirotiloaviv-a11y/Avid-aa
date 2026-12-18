"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "../db";
import { requireUser } from "../session";
import { runAction, UserError } from "../actions";
import { can, ForbiddenError } from "../rbac";
import { audit } from "../audit";
import { notifyRole } from "../events";
import { runAgentTask } from "../ai/runner";

const sources = ["LANDING_PAGE", "QUIZ", "INSTAGRAM", "TIKTOK", "FACEBOOK", "GOOGLE_ADS", "YOUTUBE", "ORGANIC", "REFERRAL", "WHATSAPP", "PHONE", "IMPORT", "OTHER"] as const;

export async function saveCampaignAction(id: string | null, input: { name: string; source: string; budget: number; utmCampaign: string; startsAt: string; endsAt?: string; isActive: boolean }) {
  return runAction(async () => {
    const user = await requireUser("marketing.write");
    const d = z.object({ name: z.string().trim().min(2).max(100), source: z.enum(sources), budget: z.number().min(0).max(10_000_000), utmCampaign: z.string().trim().toLowerCase().regex(/^[a-z0-9_-]{2,60}$/, "utm_campaign: אותיות לטיניות קטנות, ספרות, - ו-_"), startsAt: z.string(), endsAt: z.string().optional(), isActive: z.boolean() }).parse(input);
    const data = { ...d, startsAt: new Date(d.startsAt), endsAt: d.endsAt ? new Date(d.endsAt) : null };
    try {
      const c = id ? await db.marketingCampaign.update({ where: { id }, data }) : await db.marketingCampaign.create({ data });
      await audit({ actorId: user.id, action: id ? "campaign.updated" : "campaign.created", entity: "MarketingCampaign", entityId: c.id });
    } catch (e) {
      if ((e as { code?: string }).code === "P2002") throw new UserError("utm_campaign כבר בשימוש");
      throw e;
    }
    revalidatePath("/dashboard/marketing");
  }, "הקמפיין נשמר");
}

const ContentInput = z.object({ title: z.string().trim().min(2).max(160), idea: z.string().trim().max(3000).optional(), script: z.string().trim().max(10000).optional(), platform: z.enum(sources), shootDate: z.string().optional(), publishDate: z.string().optional(), status: z.enum(["IDEA", "SCRIPTING", "FILMING", "EDITING", "PENDING_APPROVAL", "APPROVED", "PUBLISHED"]), views: z.number().int().min(0).optional(), comments: z.number().int().min(0).optional(), leadsCount: z.number().int().min(0).optional() });

/** Content workflow. APPROVED/PUBLISHED require a human with marketing.publish.approve. */
export async function saveContentAction(id: string | null, input: z.input<typeof ContentInput>) {
  return runAction(async () => {
    const user = await requireUser("marketing.write");
    const d = ContentInput.parse(input);
    const prev = id ? await db.contentItem.findUniqueOrThrow({ where: { id } }) : null;
    const needsApproval = (d.status === "APPROVED" || d.status === "PUBLISHED") && prev?.status !== d.status;
    if (needsApproval && !can(user, "marketing.publish.approve")) throw new ForbiddenError("פרסום חיצוני דורש אישור של בעל הרשאת אישור (מנכ״ל)");
    if (d.status === "PUBLISHED" && !prev?.approvedBy && !needsApproval) throw new UserError("יש לאשר את התוכן לפני סימון כפורסם");
    const data = { ...d, shootDate: d.shootDate ? new Date(d.shootDate) : null, publishDate: d.publishDate ? new Date(d.publishDate) : null, ...(needsApproval ? { approvedBy: user.id } : {}), ownerId: prev?.ownerId ?? user.employeeId };
    const item = id ? await db.contentItem.update({ where: { id }, data }) : await db.contentItem.create({ data });
    if (d.status === "PENDING_APPROVAL" && prev?.status !== "PENDING_APPROVAL") await notifyRole(["FOUNDER"], { title: "תוכן ממתין לאישור פרסום", body: d.title, severity: "WARNING", href: "/dashboard/marketing?tab=content", dedupeKey: `content-approval:${item.id}` });
    await audit({ actorId: user.id, action: needsApproval ? `content.${d.status.toLowerCase()}` : "content.saved", entity: "ContentItem", entityId: item.id });
    revalidatePath("/dashboard/marketing");
  }, "התוכן נשמר");
}

export async function deleteContentAction(id: string) {
  return runAction(async () => { await requireUser("marketing.write"); await db.contentItem.delete({ where: { id } }); revalidatePath("/dashboard/marketing"); });
}

/** AI ideas from the marketing agent — drafts only, never published automatically. */
export async function aiContentIdeasAction(topic: string) {
  return runAction(async () => {
    const user = await requireUser("marketing.write");
    const t = z.string().trim().min(2).max(300).parse(topic);
    const agent = await db.aIAgent.findUniqueOrThrow({ where: { key: "marketing-manager" } });
    const task = await runAgentTask(agent.id, `הצע 5 רעיונות לסרטונים קצרים ותסריט קצר לרעיון הראשון בנושא: ${t}. ללא הבטחות רווח, ללא המלצות לקוחות מומצאות, ללא סמלים רשמיים.`, user.id);
    return task.result ?? "";
  });
}

const LpInput = z.object({ slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{2,60}$/, "slug: אותיות לטיניות קטנות, ספרות ומקפים"), title: z.string().trim().min(2).max(120), headline: z.string().trim().min(2).max(200), subheadline: z.string().trim().max(400).optional() });

export async function saveLandingPageAction(id: string | null, input: z.input<typeof LpInput>) {
  return runAction(async () => {
    const user = await requireUser("marketing.write");
    const d = LpInput.parse(input);
    try {
      // Any content change un-publishes the page until re-approved.
      const p = id ? await db.landingPage.update({ where: { id }, data: { ...d, isPublished: false, approvedBy: null } }) : await db.landingPage.create({ data: d });
      await audit({ actorId: user.id, action: "landing.saved", entity: "LandingPage", entityId: p.id });
    } catch (e) {
      if ((e as { code?: string }).code === "P2002") throw new UserError("כתובת זו כבר בשימוש");
      throw e;
    }
    revalidatePath("/dashboard/marketing");
  }, "דף הנחיתה נשמר (טיוטה — דורש אישור לפרסום)");
}

export async function publishLandingPageAction(id: string, publish: boolean) {
  return runAction(async () => {
    const user = await requireUser("marketing.publish.approve");
    await db.landingPage.update({ where: { id }, data: { isPublished: publish, approvedBy: publish ? user.id : null } });
    await audit({ actorId: user.id, action: publish ? "landing.published" : "landing.unpublished", entity: "LandingPage", entityId: id });
    revalidatePath("/dashboard/marketing");
  }, publish ? "דף הנחיתה אושר ופורסם" : "דף הנחיתה הוסר מפרסום");
}
