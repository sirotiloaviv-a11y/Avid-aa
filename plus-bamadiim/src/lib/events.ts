import type { Severity } from "@prisma/client";
import { db } from "./db";
import { getRedis } from "./redis";

export const CHANNEL = "plus:events";

export type RealtimeEvent =
  | { type: "activity"; id: string; kind: string; message: string; severity: Severity; at: string }
  | { type: "notification"; userId: string; title: string; severity: Severity }
  | { type: "chat.message"; conversationId: string; messageId: string; senderId: string }
  | { type: "chat.typing"; conversationId: string; userId: string }
  | { type: "chat.read"; conversationId: string; userId: string }
  | { type: "ai.task"; agentId: string; taskId: string; status: string }
  | { type: "lead.updated"; leadId: string };

type Listener = (e: RealtimeEvent) => void;
const g = globalThis as unknown as { plusListeners?: Set<Listener> };
const localListeners = (g.plusListeners ??= new Set<Listener>());

/** Publish to Redis pub/sub (multi-instance) and to in-process listeners (single instance / no Redis). */
export async function publish(event: RealtimeEvent) {
  const redis = getRedis();
  let viaRedis = false;
  if (redis && redis.status === "ready") {
    try {
      await redis.publish(CHANNEL, JSON.stringify(event));
      viaRedis = true;
    } catch {
      /* fall back */
    }
  }
  if (!viaRedis) localListeners.forEach((l) => l(event));
}

export function subscribeLocal(l: Listener) {
  localListeners.add(l);
  return () => localListeners.delete(l);
}

/** Record a company activity event (CEO live feed) and broadcast it. */
export async function recordActivity(kind: string, message: string, severity: Severity = "INFO", meta?: object) {
  const ev = await db.activityEvent.create({ data: { type: kind, message, severity, meta } });
  await publish({ type: "activity", id: ev.id, kind, message, severity, at: ev.createdAt.toISOString() });
  return ev;
}

/** Create an in-app notification. dedupeKey makes it idempotent. */
export async function notify(userId: string, n: { title: string; body?: string; severity?: Severity; href?: string; dedupeKey?: string }) {
  try {
    await db.notification.create({
      data: { userId, title: n.title, body: n.body, severity: n.severity ?? "INFO", href: n.href, dedupeKey: n.dedupeKey },
    });
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") return; // duplicate dedupeKey — already notified
    throw e;
  }
  await publish({ type: "notification", userId, title: n.title, severity: n.severity ?? "INFO" });
}

export async function notifyRole(roleKeys: string[], n: Parameters<typeof notify>[1]) {
  const users = await db.user.findMany({ where: { isActive: true, role: { key: { in: roleKeys as never } } }, select: { id: true } });
  await Promise.all(users.map((u) => notify(u.id, { ...n, dedupeKey: n.dedupeKey ? `${n.dedupeKey}:${u.id}` : undefined })));
}
