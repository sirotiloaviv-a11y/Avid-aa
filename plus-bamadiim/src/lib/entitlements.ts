import type { Prisma, PrismaClient, SubscriptionStatus } from "@prisma/client";
import { db } from "./db";

type Tx = Prisma.TransactionClient | PrismaClient;

const ENTITLED: SubscriptionStatus[] = ["ACTIVE", "PAST_DUE"];

/** Current access tier for a customer (0 = no access). Canceled subs keep access until period end. */
export async function accessTier(customerId: string, tx: Tx = db, now = new Date()) {
  const subs = await tx.subscription.findMany({
    where: {
      customerId,
      OR: [{ status: { in: ENTITLED } }, { status: "CANCELED", currentPeriodEnd: { gt: now } }],
    },
    include: { plan: true },
  });
  return subs.reduce((max, s) => Math.max(max, s.plan.accessTier), 0);
}

export async function canAccessCourse(customerId: string, courseId: string, tx: Tx = db) {
  const [tier, course] = await Promise.all([accessTier(customerId, tx), tx.course.findUnique({ where: { id: courseId }, select: { requiredTier: true, isPublished: true } })]);
  return !!course && course.isPublished && tier >= course.requiredTier;
}

/** Ensure enrollments exist for every course the customer is entitled to. Idempotent. */
export async function syncEnrollments(customerId: string, tx: Tx = db) {
  const tier = await accessTier(customerId, tx);
  if (tier === 0) return 0;
  const courses = await tx.course.findMany({ where: { isPublished: true, requiredTier: { lte: tier } }, select: { id: true } });
  const res = await tx.enrollment.createMany({ data: courses.map((c) => ({ customerId, courseId: c.id })), skipDuplicates: true });
  return res.count;
}
