import "server-only";
import { db } from "./db";
import { publish } from "./events";
import { getSettings } from "./settings";
import { israelParts } from "./time";
import { ForbiddenError } from "./rbac";

/** Membership is the only gate for reading/writing a conversation. */
export async function assertMember(conversationId: string, userId: string) {
  const m = await db.conversationMember.findUnique({ where: { conversationId_userId: { conversationId, userId } } });
  if (!m) throw new ForbiddenError("אין לך גישה לשיחה זו");
  return m;
}

export async function listConversations(userId: string) {
  const convs = await db.conversation.findMany({
    where: { members: { some: { userId } } },
    orderBy: { updatedAt: "desc" },
    include: { members: { include: { user: { select: { id: true, firstName: true, lastName: true, avatarUrl: true, role: { select: { key: true } } } } } }, messages: { orderBy: { createdAt: "desc" }, take: 1 } },
  });
  const out = [];
  for (const c of convs) {
    const me = c.members.find((m) => m.userId === userId)!;
    const unread = await db.message.count({ where: { conversationId: c.id, senderId: { not: userId }, createdAt: { gt: me.lastReadAt ?? new Date(0) } } });
    const others = c.members.filter((m) => m.userId !== userId).map((m) => m.user);
    out.push({ id: c.id, title: c.title ?? others.map((o) => `${o.firstName} ${o.lastName}`).join(", "), others, last: c.messages[0] ? { body: c.messages[0].body, kind: c.messages[0].kind, at: c.messages[0].createdAt.toISOString() } : null, unread });
  }
  return out;
}

export type ChatMessage = { id: string; senderId: string; kind: string; body: string | null; file: { id: string; name: string; mime: string } | null; reactions: Record<string, string[]>; createdAt: string };

export async function loadMessages(conversationId: string, userId: string, opts: { before?: string; q?: string } = {}) {
  await assertMember(conversationId, userId);
  const rows = await db.message.findMany({
    where: { conversationId, ...(opts.before ? { createdAt: { lt: new Date(opts.before) } } : {}), ...(opts.q ? { body: { contains: opts.q, mode: "insensitive" as const } } : {}) },
    orderBy: { createdAt: "desc" }, take: 60, include: { file: true },
  });
  const members = await db.conversationMember.findMany({ where: { conversationId }, select: { userId: true, lastReadAt: true } });
  return {
    messages: rows.reverse().map<ChatMessage>((m) => ({ id: m.id, senderId: m.senderId, kind: m.kind, body: m.body, file: m.file ? { id: m.file.id, name: m.file.filename, mime: m.file.mimeType } : null, reactions: (m.reactions as Record<string, string[]>) ?? {}, createdAt: m.createdAt.toISOString() })),
    readBy: Object.fromEntries(members.map((m) => [m.userId, m.lastReadAt?.toISOString() ?? null])),
  };
}

export function withinHours(hours: { start: number; end: number; days: number[] }, at = new Date()) {
  const p = israelParts(at);
  return hours.days.includes(p.weekday) && p.hour >= hours.start && p.hour < hours.end;
}

export async function postMessage(conversationId: string, senderId: string, data: { kind: "TEXT" | "VOICE" | "IMAGE" | "FILE"; body?: string; fileId?: string }) {
  await assertMember(conversationId, senderId);
  const msg = await db.message.create({ data: { conversationId, senderId, kind: data.kind, body: data.body?.slice(0, 5000), fileId: data.fileId } });
  await db.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
  await db.conversationMember.update({ where: { conversationId_userId: { conversationId, userId: senderId } }, data: { lastReadAt: new Date() } });
  await publish({ type: "chat.message", conversationId, messageId: msg.id, senderId });

  // Office-hours auto reply for customer messages (at most once per conversation per day).
  const sender = await db.user.findUnique({ where: { id: senderId }, select: { role: { select: { key: true } } } });
  if (sender?.role.key === "CUSTOMER") {
    const { chatHours } = await getSettings();
    if (!withinHours(chatHours)) {
      const since = new Date(Date.now() - 20 * 3600 * 1000);
      const already = await db.message.findFirst({ where: { conversationId, kind: "SYSTEM", createdAt: { gt: since } } });
      if (!already) {
        const staff = await db.conversationMember.findFirst({ where: { conversationId, userId: { not: senderId } } });
        if (staff) {
          const auto = await db.message.create({ data: { conversationId, senderId: staff.userId, kind: "SYSTEM", body: `תודה על ההודעה! שעות המענה בצ׳אט הן ${chatHours.start}:00–${chatHours.end}:00 בימים א׳–ה׳. נחזור אליך בהקדם.` } });
          await publish({ type: "chat.message", conversationId, messageId: auto.id, senderId: staff.userId });
        }
      }
    }
  }
  return msg;
}

export async function markRead(conversationId: string, userId: string) {
  await assertMember(conversationId, userId);
  await db.conversationMember.update({ where: { conversationId_userId: { conversationId, userId } }, data: { lastReadAt: new Date() } });
  await publish({ type: "chat.read", conversationId, userId });
}

export async function toggleReaction(messageId: string, userId: string, emoji: string) {
  const ALLOWED = ["👍", "❤️", "😂", "🎉", "🙏", "💪"];
  if (!ALLOWED.includes(emoji)) throw new ForbiddenError("תגובה לא נתמכת");
  const m = await db.message.findUniqueOrThrow({ where: { id: messageId } });
  await assertMember(m.conversationId, userId);
  const r = ((m.reactions as Record<string, string[]>) ?? {});
  const list = new Set(r[emoji] ?? []);
  if (list.has(userId)) list.delete(userId); else list.add(userId);
  r[emoji] = [...list];
  if (!r[emoji].length) delete r[emoji];
  await db.message.update({ where: { id: messageId }, data: { reactions: r } });
  await publish({ type: "chat.message", conversationId: m.conversationId, messageId, senderId: userId });
}

export async function totalUnread(userId: string) {
  const mems = await db.conversationMember.findMany({ where: { userId } });
  let n = 0;
  for (const m of mems) n += await db.message.count({ where: { conversationId: m.conversationId, senderId: { not: userId }, createdAt: { gt: m.lastReadAt ?? new Date(0) } } });
  return n;
}
