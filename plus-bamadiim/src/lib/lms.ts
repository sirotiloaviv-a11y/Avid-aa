import "server-only";
import { db } from "./db";
import { accessTier } from "./entitlements";

export async function coursesForCustomer(customerId: string) {
  const [tier, courses, progress, enrollments] = await Promise.all([
    accessTier(customerId),
    db.course.findMany({ where: { isPublished: true }, orderBy: { sortOrder: "asc" }, include: { chapters: { include: { lessons: { select: { id: true } } } } } }),
    db.lessonProgress.findMany({ where: { customerId }, select: { lessonId: true, completedAt: true, saved: true } }),
    db.enrollment.findMany({ where: { customerId } }),
  ]);
  const done = new Set(progress.filter((p) => p.completedAt).map((p) => p.lessonId));
  return courses.map((c) => {
    const ids = c.chapters.flatMap((ch) => ch.lessons.map((l) => l.id));
    const completed = ids.filter((i) => done.has(i)).length;
    const enr = enrollments.find((e) => e.courseId === c.id);
    return { id: c.id, title: c.title, description: c.description, coverUrl: c.coverUrl, difficulty: c.difficulty, durationMin: c.durationMin, locked: c.requiredTier > tier, lessons: ids.length, completed, pct: ids.length ? (completed / ids.length) * 100 : 0, lastLessonId: enr?.lastLessonId ?? null, certificateNo: enr?.certificateNo ?? null };
  });
}
