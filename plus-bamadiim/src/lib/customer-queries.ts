import "server-only";
import { db } from "./db";
import { D } from "./money";
import { israelParts, israelMidnight } from "./time";

export async function monthSummary(customerId: string, monthOffset = 0) {
  const p = israelParts();
  const from = israelMidnight(p.year, p.month - monthOffset, 1);
  const to = israelMidnight(p.year, p.month - monthOffset + 1, 1);
  const rows = await db.personalTransaction.groupBy({ by: ["type", "category"], where: { customerId, occurredAt: { gte: from, lt: to } }, _sum: { amount: true } });
  let income = D(0), expense = D(0);
  const byCategory: Record<string, number> = {};
  for (const r of rows) {
    if (r.type === "INCOME") income = income.plus(D(r._sum.amount));
    else { expense = expense.plus(D(r._sum.amount)); byCategory[r.category] = D(r._sum.amount).toNumber(); }
  }
  return { from, to, income: income.toNumber(), expense: expense.toNumber(), saved: income.minus(expense).toNumber(), byCategory };
}

export async function customerHome(customerId: string, userId: string) {
  const [cust, thisMonth, goals, budgets, tasks, enrollment, meeting, unread, sub] = await Promise.all([
    db.customer.findUniqueOrThrow({ where: { id: customerId }, include: { user: true } }),
    monthSummary(customerId),
    db.savingGoal.findMany({ where: { customerId }, orderBy: { createdAt: "asc" } }),
    db.personalBudget.findMany({ where: { customerId } }),
    db.task.findMany({ where: { customerId, assigneeId: userId, status: { in: ["TODO", "IN_PROGRESS"] } }, orderBy: { dueAt: "asc" }, take: 5 }),
    db.enrollment.findFirst({ where: { customerId, completedAt: null }, orderBy: { enrolledAt: "asc" }, include: { course: { include: { chapters: { orderBy: { order: "asc" }, include: { lessons: { orderBy: { order: "asc" } } } } } } } }),
    db.meeting.findFirst({ where: { customerId, startsAt: { gte: new Date() }, status: { in: ["SCHEDULED", "RESCHEDULED"] } }, orderBy: { startsAt: "asc" }, include: { coach: { include: { user: true } } } }),
    db.message.findMany({ where: { conversation: { members: { some: { userId } } }, senderId: { not: userId } }, orderBy: { createdAt: "desc" }, take: 3, include: { sender: true, conversation: { include: { members: { where: { userId } } } } } }),
    db.subscription.findFirst({ where: { customerId, status: { in: ["ACTIVE", "PAST_DUE", "PAUSED", "CANCELED"] } }, include: { plan: true }, orderBy: { createdAt: "desc" } }),
  ]);
  let nextLesson: { id: string; title: string; course: string } | null = null;
  if (enrollment) {
    const done = new Set((await db.lessonProgress.findMany({ where: { customerId, completedAt: { not: null } }, select: { lessonId: true } })).map((x) => x.lessonId));
    const l = enrollment.course.chapters.flatMap((c) => c.lessons).find((x) => !done.has(x.id));
    if (l) nextLesson = { id: l.id, title: l.title, course: enrollment.course.title };
  }
  const totalBudget = budgets.reduce((a, b) => a + Number(b.monthly), 0);
  const budgetSpent = budgets.reduce((a, b) => a + (thisMonth.byCategory[b.category] ?? 0), 0);
  const cumulative = goals.reduce((a, g) => a + Number(g.current), 0);
  const mainGoal = goals[0] ?? null;
  const coachMessages = unread.filter((m) => !m.conversation.members[0]?.lastReadAt || m.createdAt > m.conversation.members[0].lastReadAt);
  return { cust, thisMonth, goals, totalBudget, budgetLeft: totalBudget - budgetSpent, cumulative, mainGoal, tasks, nextLesson, meeting, coachMessages, sub };
}
