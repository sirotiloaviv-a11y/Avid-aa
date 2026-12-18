"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "../db";
import { requireUser } from "../session";
import { runAction, UserError } from "../actions";
import { can, ForbiddenError, customerScope } from "../rbac";
import { audit } from "../audit";
import { notify } from "../events";
import { postMessage, markRead, toggleReaction, loadMessages, assertMember } from "../chat";
import { bookMeeting, hasConflict, SLOT_MIN } from "../meetings";
import { saveFile } from "../storage";

// ── Chat ──
export async function sendChatMessageAction(conversationId: string, body: string) {
  return runAction(async () => {
    const user = await requireUser("chat.use");
    const text = z.string().trim().min(1).max(5000).parse(body);
    await postMessage(conversationId, user.id, { kind: "TEXT", body: text });
  });
}

export async function sendChatFileAction(form: FormData) {
  return runAction(async () => {
    const user = await requireUser("chat.use");
    const conversationId = String(form.get("conversationId"));
    await assertMember(conversationId, user.id);
    const file = form.get("file");
    if (!(file instanceof File)) throw new UserError("לא נבחר קובץ");
    const buf = Buffer.from(await file.arrayBuffer());
    const asset = await saveFile({ ownerId: user.id, filename: file.name || "file", mimeType: file.type, data: buf, customerId: user.customerId });
    const kind = file.type.startsWith("image/") ? "IMAGE" : file.type.startsWith("audio/") ? "VOICE" : "FILE";
    await postMessage(conversationId, user.id, { kind, fileId: asset.id, body: kind === "FILE" ? asset.filename : undefined });
  });
}

export async function loadChatAction(conversationId: string, q?: string) {
  return runAction(async () => {
    const user = await requireUser("chat.use");
    return loadMessages(conversationId, user.id, { q: q?.slice(0, 100) });
  });
}
export async function markChatReadAction(conversationId: string) {
  return runAction(async () => { const user = await requireUser("chat.use"); await markRead(conversationId, user.id); });
}
export async function reactAction(messageId: string, emoji: string) {
  return runAction(async () => { const user = await requireUser("chat.use"); await toggleReaction(messageId, user.id, emoji); });
}
export async function typingAction(conversationId: string) {
  return runAction(async () => {
    const user = await requireUser("chat.use");
    await assertMember(conversationId, user.id);
    const { publish } = await import("../events");
    await publish({ type: "chat.typing", conversationId, userId: user.id });
  });
}
export async function fileUrlAction(fileId: string) {
  return runAction(async () => {
    const user = await requireUser("chat.use");
    const { signedFileUrl } = await import("../storage");
    // Access check: file must be attached to a conversation the user belongs to, or owned by the user.
    const msg = await db.message.findFirst({ where: { fileId, conversation: { members: { some: { userId: user.id } } } } });
    const own = await db.fileAsset.findFirst({ where: { id: fileId, ownerId: user.id } });
    if (!msg && !own) throw new ForbiddenError();
    return signedFileUrl(fileId, user.id);
  });
}

// ── Meetings ──
async function customerCoach(customerId: string) {
  const a = await db.coachAssignment.findFirst({ where: { customerId, active: true }, orderBy: { startedAt: "asc" } });
  if (!a) throw new UserError("עדיין לא שובץ לך מלווה");
  return a.coachId;
}

export async function bookMyMeetingAction(startIso: string) {
  return runAction(async () => {
    const user = await requireUser("self.app");
    if (!user.customerId) throw new ForbiddenError();
    const coachId = await customerCoach(user.customerId);
    const m = await bookMeeting(coachId, user.customerId, new Date(startIso));
    const coach = await db.employee.findUniqueOrThrow({ where: { id: coachId } });
    await notify(coach.userId, { title: "נקבעה פגישה חדשה", href: "/dashboard/meetings", dedupeKey: `mtg:${m.id}` });
    revalidatePath("/app/coach");
    return m.id;
  }, "הפגישה נקבעה! תזכורת תישלח לפני המועד");
}

/** Who may touch a meeting: its customer, its coach, or a manager with meetings + all-clients scope. */
async function meetingFor(id: string) {
  const user = await requireUser();
  const m = await db.meeting.findUniqueOrThrow({ where: { id } });
  const isCustomer = user.customerId === m.customerId;
  const isCoach = user.employeeId === m.coachId && can(user, "meetings.manage");
  const isManager = can(user, "meetings.manage") && can(user, "coaching.clients.read.all");
  if (!isCustomer && !isCoach && !isManager) throw new ForbiddenError();
  return { user, m };
}

export async function cancelMeetingAction(id: string) {
  return runAction(async () => {
    const { user, m } = await meetingFor(id);
    await db.meeting.update({ where: { id }, data: { status: "CANCELED" } });
    await audit({ actorId: user.id, action: "meeting.canceled", entity: "Meeting", entityId: id });
    const coach = await db.employee.findUniqueOrThrow({ where: { id: m.coachId } });
    const cust = await db.customer.findUniqueOrThrow({ where: { id: m.customerId } });
    for (const uid of [coach.userId, cust.userId].filter((x) => x !== user.id)) await notify(uid, { title: "פגישה בוטלה", severity: "WARNING", href: uid === cust.userId ? "/app/coach" : "/dashboard/meetings", dedupeKey: `mtgc:${id}` });
    revalidatePath("/app/coach"); revalidatePath("/dashboard/meetings");
  }, "הפגישה בוטלה");
}

export async function rescheduleMeetingAction(id: string, startIso: string) {
  return runAction(async () => {
    const { user, m } = await meetingFor(id);
    const startsAt = new Date(startIso);
    const endsAt = new Date(startsAt.getTime() + SLOT_MIN * 60000);
    if (startsAt.getTime() < Date.now()) throw new UserError("לא ניתן לקבוע פגישה בעבר");
    if (await hasConflict(m.coachId, m.customerId, startsAt, endsAt, id)) throw new UserError("המועד כבר תפוס");
    await db.meeting.update({ where: { id }, data: { startsAt, endsAt, status: "RESCHEDULED", reminderSentAt: null } });
    await audit({ actorId: user.id, action: "meeting.rescheduled", entity: "Meeting", entityId: id });
    revalidatePath("/app/coach"); revalidatePath("/dashboard/meetings");
  }, "הפגישה הוזזה");
}

export async function staffBookMeetingAction(customerId: string, startIso: string, title?: string) {
  return runAction(async () => {
    const user = await requireUser("meetings.manage");
    const allowed = await db.customer.findFirst({ where: { id: customerId, ...customerScope(user) } });
    if (!allowed) throw new ForbiddenError();
    const coachId = user.employeeId && (await db.coachAssignment.findFirst({ where: { customerId, coachId: user.employeeId, active: true } })) ? user.employeeId : await customerCoach(customerId);
    const m = await bookMeeting(coachId, customerId, new Date(startIso), title || undefined);
    await notify(allowed.userId, { title: "נקבעה לך פגישת ליווי", href: "/app/coach", dedupeKey: `mtg:${m.id}` });
    revalidatePath("/dashboard/meetings");
  }, "הפגישה נקבעה");
}

export async function completeMeetingAction(id: string, summary: string, status: "COMPLETED" | "NO_SHOW") {
  return runAction(async () => {
    const { user } = await meetingFor(id);
    if (!can(user, "meetings.manage")) throw new ForbiddenError();
    await db.meeting.update({ where: { id }, data: { status, summary: summary.slice(0, 5000) } });
    revalidatePath("/dashboard/meetings");
  }, "הפגישה עודכנה");
}

export async function saveAvailabilityAction(slots: { weekday: number; startMin: number; endMin: number }[]) {
  return runAction(async () => {
    const user = await requireUser("meetings.manage");
    if (!user.employeeId) throw new ForbiddenError();
    const parsed = z.array(z.object({ weekday: z.number().int().min(0).max(6), startMin: z.number().int().min(0).max(1440), endMin: z.number().int().min(0).max(1440) }).refine((s) => s.endMin > s.startMin, "שעת סיום לפני התחלה")).max(30).parse(slots);
    await db.$transaction([db.coachAvailability.deleteMany({ where: { coachId: user.employeeId } }), db.coachAvailability.createMany({ data: parsed.map((s) => ({ ...s, coachId: user.employeeId! })) })]);
    revalidatePath("/dashboard/meetings");
  }, "הזמינות נשמרה");
}

