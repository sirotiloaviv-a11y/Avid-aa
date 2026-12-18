"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "../db";
import { requireUser } from "../session";
import { runAction } from "../actions";
import { can, ForbiddenError } from "../rbac";
import { notify } from "../events";
import { audit } from "../audit";

async function canTouch(taskId: string) {
  const user = await requireUser("tasks.use");
  const t = await db.task.findUniqueOrThrow({ where: { id: taskId } });
  if (t.customerId && !t.team) { /* customer-facing tasks are managed in the coach portal */ }
  if (t.assigneeId !== user.id && t.creatorId !== user.id && !can(user, "company.dashboard")) throw new ForbiddenError();
  return { user, t };
}

export async function createTaskAction(input: { title: string; description?: string; assigneeId?: string; dueAt?: string }) {
  return runAction(async () => {
    const user = await requireUser("tasks.use");
    const d = z.object({ title: z.string().trim().min(2).max(200), description: z.string().trim().max(2000).optional(), assigneeId: z.string().optional(), dueAt: z.string().optional() }).parse(input);
    const assignee = d.assigneeId || user.id;
    if (assignee !== user.id) {
      const target = await db.user.findUnique({ where: { id: assignee }, include: { employee: true } });
      if (!target?.employee) throw new ForbiddenError("ניתן להקצות רק לעובדים");
    }
    const t = await db.task.create({ data: { title: d.title, description: d.description, assigneeId: assignee, creatorId: user.id, dueAt: d.dueAt ? new Date(d.dueAt) : null, team: "staff" } });
    if (assignee !== user.id) await notify(assignee, { title: "משימה חדשה הוקצתה לך", body: d.title, href: "/dashboard/tasks", dedupeKey: `task:${t.id}` });
    revalidatePath("/dashboard/tasks");
  }, "המשימה נוצרה");
}

export async function setTaskStatusAction(id: string, status: "TODO" | "IN_PROGRESS" | "DONE" | "CANCELED") {
  return runAction(async () => {
    const { user } = await canTouch(id);
    await db.task.update({ where: { id }, data: { status, completedAt: status === "DONE" ? new Date() : null } });
    await audit({ actorId: user.id, action: "task.status", entity: "Task", entityId: id, meta: { status } });
    revalidatePath("/dashboard/tasks");
  });
}
