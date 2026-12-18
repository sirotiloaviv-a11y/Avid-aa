import { getCurrentUser } from "@/lib/session";
import { createRedisConnection } from "@/lib/redis";
import { CHANNEL, subscribeLocal, type RealtimeEvent } from "@/lib/events";
import { db } from "@/lib/db";
import { can } from "@/lib/rbac";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Server-Sent Events stream. Each event is filtered per user BEFORE sending, so nobody receives
 * another user's notifications, chats they are not a member of, or company activity without permission.
 */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const memberships = new Set((await db.conversationMember.findMany({ where: { userId: user.id }, select: { conversationId: true } })).map((m) => m.conversationId));
  const allowed = (e: RealtimeEvent) => {
    switch (e.type) {
      case "notification": return e.userId === user.id;
      case "activity": return can(user, "company.dashboard");
      case "ai.task": return can(user, "ai.view");
      case "lead.updated": return can(user, "crm.leads.read.all") || can(user, "crm.leads.read.own");
      case "chat.message": case "chat.typing": case "chat.read": return memberships.has(e.conversationId);
    }
  };
  const encoder = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream({
    start(controller) {
      const send = (e: RealtimeEvent) => { if (allowed(e)) controller.enqueue(encoder.encode(`data: ${JSON.stringify(e)}\n\n`)); };
      controller.enqueue(encoder.encode(`: connected\n\n`));
      const unsubLocal = subscribeLocal(send);
      const sub = createRedisConnection();
      if (sub) {
        sub.subscribe(CHANNEL).catch(() => {});
        sub.on("message", (_c, msg) => { try { send(JSON.parse(msg)); } catch { /* ignore */ } });
      }
      const ping = setInterval(() => controller.enqueue(encoder.encode(`: ping\n\n`)), 25000);
      cleanup = () => { clearInterval(ping); unsubLocal(); sub?.disconnect(); };
      req.signal.addEventListener("abort", () => { cleanup(); try { controller.close(); } catch { /* closed */ } });
    },
    cancel() { cleanup(); },
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream", "cache-control": "no-cache, no-transform", connection: "keep-alive" } });
}
