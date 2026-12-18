"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { LeadStage, LeadSource } from "@prisma/client";
import { db } from "../db";
import { requireUser } from "../session";
import { can, leadScope, ForbiddenError, type AuthzUser } from "../rbac";
import { runAction, UserError } from "../actions";
import { audit } from "../audit";
import { publish, recordActivity, notify } from "../events";
import { pickSalesRep } from "../assignment";
import { createPaymentLink } from "../billing/checkout";
import { normalizePhone, parseCsv, STAGE_LABEL } from "../crm";

const stageEnum = z.enum(["NEW", "PENDING", "NO_ANSWER", "FIRST_CALL", "INTERESTED", "HESITATING", "FOLLOW_UP", "PAYMENT_LINK_SENT", "WON", "NOT_RELEVANT", "LOST"]);
const sourceEnum = z.enum(["LANDING_PAGE", "QUIZ", "INSTAGRAM", "TIKTOK", "FACEBOOK", "GOOGLE_ADS", "YOUTUBE", "ORGANIC", "REFERRAL", "WHATSAPP", "PHONE", "IMPORT", "OTHER"]);

/** Load a lead only if it is inside the caller's record-level scope. */
async function scopedLead(user: AuthzUser, id: string) {
  const lead = await db.lead.findFirst({ where: { id, ...leadScope(user) } });
  if (!lead) throw new ForbiddenError("הליד לא נמצא או שאין לך גישה אליו");
  return lead;
}

const LeadInput = z.object({
  firstName: z.string().trim().min(1, "שם פרטי חובה").max(60),
  lastName: z.string().trim().min(1, "שם משפחה חובה").max(60),
  phone: z.string().trim().min(9, "טלפון לא תקין").max(20),
  email: z.string().trim().email("אימייל לא תקין").max(200).optional().or(z.literal("")),
  source: sourceEnum.default("OTHER"),
  requestedPlanId: z.string().optional().or(z.literal("")),
  budget: z.coerce.number().min(0).max(100000).optional(),
  goals: z.string().max(2000).optional(),
  notes: z.string().max(5000).optional(),
  marketingConsent: z.coerce.boolean().optional(),
  nextFollowUpAt: z.string().optional().or(z.literal("")),
});

export async function createLeadAction(input: z.input<typeof LeadInput>) {
  return runAction(async () => {
    const user = await requireUser("crm.leads.write");
    const d = LeadInput.parse(input);
    const dup = await db.lead.findFirst({ where: { phone: { contains: normalizePhone(d.phone).slice(-7) }, archivedAt: null, mergedIntoId: null } });
    const ownerId = can(user, "crm.leads.read.all") ? await pickSalesRep() : user.employeeId;
    const lead = await db.lead.create({
      data: { ...d, email: d.email || null, requestedPlanId: d.requestedPlanId || null, nextFollowUpAt: d.nextFollowUpAt ? new Date(d.nextFollowUpAt) : null, ownerId, activities: { create: { type: "SYSTEM", content: "ליד נוצר ידנית", actorId: user.id } } },
    });
    await audit({ actorId: user.id, action: "lead.created", entity: "Lead", entityId: lead.id });
    revalidatePath("/dashboard/crm");
    return { id: lead.id, possibleDuplicateId: dup?.id ?? null };
  }, "הליד נוצר");
}

export async function updateLeadAction(id: string, input: Partial<z.input<typeof LeadInput>>) {
  return runAction(async () => {
    const user = await requireUser("crm.leads.write");
    await scopedLead(user, id);
    const d = LeadInput.partial().parse(input);
    await db.lead.update({ where: { id }, data: { ...d, email: d.email === "" ? null : d.email, requestedPlanId: d.requestedPlanId === "" ? null : d.requestedPlanId, nextFollowUpAt: d.nextFollowUpAt === "" ? null : d.nextFollowUpAt ? new Date(d.nextFollowUpAt) : undefined } });
    await audit({ actorId: user.id, action: "lead.updated", entity: "Lead", entityId: id, meta: { fields: Object.keys(d) } });
    revalidatePath(`/dashboard/crm/${id}`);
  }, "הליד עודכן");
}

export async function moveLeadAction(id: string, stage: LeadStage, order?: number) {
  return runAction(async () => {
    const user = await requireUser("crm.leads.write");
    const lead = await scopedLead(user, id);
    stageEnum.parse(stage);
    // WON is set only by a verified payment (webhook), never manually — prevents fake revenue.
    if (stage === "WON" && lead.stage !== "WON") throw new UserError("העסקה נסגרת אוטומטית רק לאחר אימות תשלום מספק הסליקה");
    if (lead.stage === stage && order === undefined) return;
    await db.lead.update({ where: { id }, data: { stage, stageOrder: order ?? lead.stageOrder } });
    if (lead.stage !== stage) {
      await db.leadActivity.create({ data: { leadId: id, type: "STAGE_CHANGE", content: `${STAGE_LABEL[lead.stage]} ← ${STAGE_LABEL[stage]}`, actorId: user.id } });
      await audit({ actorId: user.id, action: "lead.stage_changed", entity: "Lead", entityId: id, meta: { from: lead.stage, to: stage } });
    }
    await publish({ type: "lead.updated", leadId: id });
    revalidatePath("/dashboard/crm");
  });
}

export async function addLeadNoteAction(id: string, content: string, type: "NOTE" | "CALL" | "MESSAGE" | "EMAIL" | "MEETING" = "NOTE") {
  return runAction(async () => {
    const user = await requireUser("crm.leads.write");
    await scopedLead(user, id);
    const text = z.string().trim().min(1, "הערה ריקה").max(5000).parse(content);
    await db.leadActivity.create({ data: { leadId: id, type, content: text, actorId: user.id } });
    revalidatePath(`/dashboard/crm/${id}`);
  }, "נשמר");
}

export async function logCallAction(id: string, input: { durationMin: number; outcome: "COMPLETED" | "NO_ANSWER" | "BUSY" | "VOICEMAIL"; recordingConsent: boolean; transcript?: string }) {
  return runAction(async () => {
    const user = await requireUser("crm.leads.write");
    await scopedLead(user, id);
    if (!user.employeeId) throw new UserError("רק עובד יכול לתעד שיחה");
    const d = z.object({ durationMin: z.coerce.number().min(0).max(300), outcome: z.enum(["COMPLETED", "NO_ANSWER", "BUSY", "VOICEMAIL"]), recordingConsent: z.boolean(), transcript: z.string().max(20000).optional() }).parse(input);
    // Transcripts are stored only when the customer consented to recording.
    await db.salesCall.create({ data: { leadId: id, repId: user.employeeId, startedAt: new Date(), durationSec: Math.round(d.durationMin * 60), outcome: d.outcome, recordingConsent: d.recordingConsent, transcript: d.recordingConsent ? d.transcript : null } });
    await db.leadActivity.create({ data: { leadId: id, type: "CALL", content: `שיחה (${d.outcome === "COMPLETED" ? "הושלמה" : "לא נענתה"}) — ${d.durationMin} דק'`, actorId: user.id } });
    if (d.recordingConsent) await db.consentRecord.create({ data: { kind: "CALL_RECORDING", granted: true, source: "sales_call", leadPhone: (await db.lead.findUniqueOrThrow({ where: { id } })).phone } });
    revalidatePath(`/dashboard/crm/${id}`);
  }, "השיחה תועדה");
}

export async function assignLeadAction(id: string, ownerId: string) {
  return runAction(async () => {
    const user = await requireUser("crm.leads.assign");
    const emp = await db.employee.findFirst({ where: { id: ownerId, status: "ACTIVE", user: { role: { key: { in: ["SALES_REP", "SALES_MANAGER"] } } } }, include: { user: true } });
    if (!emp) throw new UserError("עובד לא תקין");
    await db.lead.update({ where: { id }, data: { ownerId } });
    await db.leadActivity.create({ data: { leadId: id, type: "ASSIGNMENT", content: `הועבר ל${emp.user.firstName} ${emp.user.lastName}`, actorId: user.id } });
    await notify(emp.userId, { title: "ליד חדש הועבר אליך", href: `/dashboard/crm/${id}` });
    await audit({ actorId: user.id, action: "lead.assigned", entity: "Lead", entityId: id, meta: { ownerId } });
    revalidatePath("/dashboard/crm");
  }, "הליד הועבר");
}

/** Round-robin distribution of all unassigned leads. */
export async function autoAssignAction() {
  return runAction(async () => {
    const user = await requireUser("crm.leads.assign");
    const leads = await db.lead.findMany({ where: { ownerId: null, archivedAt: null, mergedIntoId: null }, orderBy: { createdAt: "asc" }, take: 500 });
    for (const l of leads) {
      const ownerId = await pickSalesRep();
      if (!ownerId) break;
      await db.lead.update({ where: { id: l.id }, data: { ownerId } });
      await db.leadActivity.create({ data: { leadId: l.id, type: "ASSIGNMENT", content: "חלוקה אוטומטית (Round Robin)", actorId: user.id } });
    }
    await audit({ actorId: user.id, action: "lead.round_robin", entity: "Lead", meta: { count: leads.length } });
    revalidatePath("/dashboard/crm");
    return leads.length;
  });
}

export async function archiveLeadAction(id: string, archive = true) {
  return runAction(async () => {
    const user = await requireUser("crm.leads.write");
    await scopedLead(user, id);
    await db.lead.update({ where: { id }, data: { archivedAt: archive ? new Date() : null } });
    await audit({ actorId: user.id, action: archive ? "lead.archived" : "lead.unarchived", entity: "Lead", entityId: id });
    revalidatePath("/dashboard/crm");
  }, archive ? "הליד הועבר לארכיון" : "הליד שוחזר");
}

/** Merge duplicate into primary: activities, calls and deals move over; duplicate is marked merged. */
export async function mergeLeadsAction(primaryId: string, duplicateId: string) {
  return runAction(async () => {
    const user = await requireUser("crm.leads.import");
    if (primaryId === duplicateId) throw new UserError("לא ניתן למזג ליד עם עצמו");
    await db.$transaction(async (tx) => {
      const [p, d] = await Promise.all([tx.lead.findUniqueOrThrow({ where: { id: primaryId } }), tx.lead.findUniqueOrThrow({ where: { id: duplicateId } })]);
      await tx.leadActivity.updateMany({ where: { leadId: d.id }, data: { leadId: p.id } });
      await tx.salesCall.updateMany({ where: { leadId: d.id }, data: { leadId: p.id } });
      await tx.deal.updateMany({ where: { leadId: d.id }, data: { leadId: p.id } });
      await tx.lead.update({ where: { id: p.id }, data: { email: p.email ?? d.email, notes: [p.notes, d.notes].filter(Boolean).join("\n---\n") || null, marketingConsent: p.marketingConsent || d.marketingConsent } });
      await tx.lead.update({ where: { id: d.id }, data: { mergedIntoId: p.id, archivedAt: new Date() } });
      await tx.leadActivity.create({ data: { leadId: p.id, type: "SYSTEM", content: `מוזג עם ליד כפול (${d.firstName} ${d.lastName})`, actorId: user.id } });
    });
    await audit({ actorId: user.id, action: "lead.merged", entity: "Lead", entityId: primaryId, meta: { duplicateId } });
    revalidatePath("/dashboard/crm");
  }, "הלידים מוזגו");
}

/** CSV import. Columns: firstName,lastName,phone,email,source. Duplicates by phone are skipped. */
export async function importLeadsCsvAction(csv: string) {
  return runAction(async () => {
    const user = await requireUser("crm.leads.import");
    if (csv.length > 2_000_000) throw new UserError("הקובץ גדול מדי");
    const rows = parseCsv(csv);
    const header = rows.shift()?.map((h) => h.trim().toLowerCase()) ?? [];
    const idx = (k: string) => header.indexOf(k);
    if (idx("phone") < 0 || idx("firstname") < 0) throw new UserError("חסרות עמודות חובה: firstName, phone");
    let created = 0, skipped = 0;
    for (const r of rows.slice(0, 5000)) {
      const phone = r[idx("phone")]?.trim();
      const firstName = r[idx("firstname")]?.trim();
      if (!phone || !firstName) { skipped++; continue; }
      const exists = await db.lead.findFirst({ where: { phone: { contains: normalizePhone(phone).slice(-7) } } });
      if (exists) { skipped++; continue; }
      const src = r[idx("source")]?.trim().toUpperCase() as LeadSource;
      await db.lead.create({ data: { firstName: firstName.slice(0, 60), lastName: (r[idx("lastname")] ?? "").trim().slice(0, 60) || "-", phone: phone.slice(0, 20), email: r[idx("email")]?.trim() || null, source: sourceEnum.safeParse(src).success ? src : "IMPORT", ownerId: await pickSalesRep(), activities: { create: { type: "SYSTEM", content: "יובא מקובץ CSV", actorId: user.id } } } });
      created++;
    }
    await audit({ actorId: user.id, action: "lead.import", entity: "Lead", meta: { created, skipped } });
    revalidatePath("/dashboard/crm");
    return { created, skipped };
  });
}

export async function sendPaymentLinkAction(leadId: string, planId: string, couponCode?: string) {
  return runAction(async () => {
    const user = await requireUser("crm.payment_link.send");
    const lead = await scopedLead(user, leadId);
    if (lead.stage === "WON") throw new UserError("הליד כבר לקוח פעיל");
    const res = await createPaymentLink({ leadId, planId, repId: lead.ownerId ?? user.employeeId, actorId: user.id, couponCode });
    await recordActivity("payment_link.sent", "נשלח קישור תשלום ללקוח פוטנציאלי", "INFO");
    revalidatePath(`/dashboard/crm/${leadId}`);
    return res;
  }, "נוצר קישור תשלום מאובטח");
}
