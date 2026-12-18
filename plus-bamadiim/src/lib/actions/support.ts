"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "../db";
import { requireUser } from "../session";
import { runAction } from "../actions";
import { audit } from "../audit";
import { notify } from "../events";

export async function replyTicketAction(ticketId: string, body: string, internal: boolean, status?: string) {
  return runAction(async () => {
    const user = await requireUser("support.tickets");
    const text = z.string().trim().min(1).max(5000).parse(body);
    const t = await db.supportTicket.findUniqueOrThrow({ where: { id: ticketId }, include: { customer: true } });
    await db.ticketReply.create({ data: { ticketId, authorId: user.id, body: text, internal } });
    const st = status ? z.enum(["NEW", "IN_PROGRESS", "WAITING_CUSTOMER", "ESCALATED", "RESOLVED", "CLOSED"]).parse(status) : internal ? t.status : "WAITING_CUSTOMER";
    await db.supportTicket.update({ where: { id: ticketId }, data: { status: st, firstResponseAt: !internal && !t.firstResponseAt ? new Date() : undefined, resolvedAt: st === "RESOLVED" || st === "CLOSED" ? new Date() : null, assigneeId: t.assigneeId ?? user.employeeId } });
    if (!internal) await notify(t.customer.userId, { title: "התקבלה תשובה לפנייה שלך", body: t.subject, href: "/app/profile", dedupeKey: `treply:${ticketId}:${Date.now()}` });
    await audit({ actorId: user.id, action: internal ? "ticket.note" : "ticket.replied", entity: "SupportTicket", entityId: ticketId });
    revalidatePath(`/dashboard/support/${ticketId}`); revalidatePath("/dashboard/support");
  }, "נשמר");
}

export async function updateTicketAction(ticketId: string, data: { status?: string; assigneeId?: string | null; urgent?: boolean }) {
  return runAction(async () => {
    const user = await requireUser("support.tickets");
    const d = z.object({ status: z.enum(["NEW", "IN_PROGRESS", "WAITING_CUSTOMER", "ESCALATED", "RESOLVED", "CLOSED"]).optional(), assigneeId: z.string().nullable().optional(), urgent: z.boolean().optional() }).parse(data);
    await db.supportTicket.update({ where: { id: ticketId }, data: { ...d, resolvedAt: d.status === "RESOLVED" || d.status === "CLOSED" ? new Date() : undefined } });
    if (d.status === "ESCALATED") {
      const mgrs = await db.user.findMany({ where: { role: { key: { in: ["FOUNDER", "ADMIN"] } }, isActive: true } });
      for (const m of mgrs) await notify(m.id, { title: "פנייה הועברה לטיפול בכיר", href: `/dashboard/support/${ticketId}`, severity: "WARNING", dedupeKey: `esc:${ticketId}:${m.id}` });
    }
    await audit({ actorId: user.id, action: "ticket.updated", entity: "SupportTicket", entityId: ticketId, meta: d });
    revalidatePath(`/dashboard/support/${ticketId}`); revalidatePath("/dashboard/support");
  }, "הפנייה עודכנה");
}
