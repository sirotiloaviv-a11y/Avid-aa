"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "../db";
import { requireUser } from "../session";
import { runAction, UserError } from "../actions";
import { audit } from "../audit";
import { notify } from "../events";
import { saveFile, signedFileUrl } from "../storage";

const CourseInput = z.object({
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().min(5).max(2000),
  difficulty: z.enum(["BEGINNER", "INTERMEDIATE", "ADVANCED"]),
  durationMin: z.coerce.number().int().min(5).max(10000),
  requiredTier: z.coerce.number().int().min(1).max(3),
  showPermitNotice: z.boolean(),
  isPublished: z.boolean(),
});

export async function saveCourseAction(id: string | null, input: z.input<typeof CourseInput>) {
  return runAction(async () => {
    const user = await requireUser("lms.manage");
    const d = CourseInput.parse(input);
    const course = id
      ? await db.course.update({ where: { id }, data: d })
      : await db.course.create({ data: { ...d, slug: `course-${Date.now().toString(36)}`, coverUrl: `/covers/${1 + Math.floor(Math.random() * 6)}.svg`, sortOrder: 100 } });
    await audit({ actorId: user.id, action: id ? "lms.course.updated" : "lms.course.created", entity: "Course", entityId: course.id });
    revalidatePath("/dashboard/lms"); revalidatePath(`/dashboard/lms/${course.id}`);
    return course.id;
  }, "הקורס נשמר");
}

export async function addChapterAction(courseId: string, title: string) {
  return runAction(async () => {
    await requireUser("lms.manage");
    const t = z.string().trim().min(2).max(120).parse(title);
    const max = await db.chapter.aggregate({ where: { courseId }, _max: { order: true } });
    await db.chapter.create({ data: { courseId, title: t, order: (max._max.order ?? 0) + 1 } });
    revalidatePath(`/dashboard/lms/${courseId}`);
  }, "הפרק נוסף");
}

export async function deleteChapterAction(chapterId: string) {
  return runAction(async () => {
    const user = await requireUser("lms.manage");
    const ch = await db.chapter.delete({ where: { id: chapterId } });
    await audit({ actorId: user.id, action: "lms.chapter.deleted", entity: "Chapter", entityId: chapterId });
    revalidatePath(`/dashboard/lms/${ch.courseId}`);
  }, "הפרק נמחק");
}

const LessonInput = z.object({ title: z.string().trim().min(2).max(160), content: z.string().trim().min(5).max(50000), durationSec: z.coerce.number().int().min(30).max(36000), videoUrl: z.string().trim().max(500).optional().nullable() });

export async function saveLessonAction(chapterId: string, id: string | null, input: z.input<typeof LessonInput>) {
  return runAction(async () => {
    await requireUser("lms.manage");
    const d = LessonInput.parse(input);
    if (d.videoUrl && !/^(\/api\/files\/|https:\/\/)/.test(d.videoUrl)) throw new UserError("קישור וידאו חייב להיות https או קובץ שהועלה");
    const ch = await db.chapter.findUniqueOrThrow({ where: { id: chapterId } });
    if (id) await db.lesson.update({ where: { id }, data: { ...d, videoUrl: d.videoUrl || null } });
    else {
      const max = await db.lesson.aggregate({ where: { chapterId }, _max: { order: true } });
      await db.lesson.create({ data: { ...d, videoUrl: d.videoUrl || null, chapterId, order: (max._max.order ?? 0) + 1 } });
    }
    revalidatePath(`/dashboard/lms/${ch.courseId}`);
  }, "השיעור נשמר");
}

export async function moveLessonAction(lessonId: string, dir: -1 | 1) {
  return runAction(async () => {
    await requireUser("lms.manage");
    const l = await db.lesson.findUniqueOrThrow({ where: { id: lessonId }, include: { chapter: true } });
    const other = await db.lesson.findFirst({ where: { chapterId: l.chapterId, order: dir < 0 ? { lt: l.order } : { gt: l.order } }, orderBy: { order: dir < 0 ? "desc" : "asc" } });
    if (!other) return;
    await db.$transaction([db.lesson.update({ where: { id: l.id }, data: { order: other.order } }), db.lesson.update({ where: { id: other.id }, data: { order: l.order } })]);
    revalidatePath(`/dashboard/lms/${l.chapter.courseId}`);
  });
}

export async function deleteLessonAction(lessonId: string) {
  return runAction(async () => {
    const user = await requireUser("lms.manage");
    const l = await db.lesson.delete({ where: { id: lessonId }, include: { chapter: true } });
    await audit({ actorId: user.id, action: "lms.lesson.deleted", entity: "Lesson", entityId: lessonId });
    revalidatePath(`/dashboard/lms/${l.chapter.courseId}`);
  }, "השיעור נמחק");
}

/** Upload a lesson video/document to storage; returns a stable in-app path. */
export async function uploadLessonFileAction(form: FormData) {
  return runAction(async () => {
    const user = await requireUser("lms.manage");
    const file = form.get("file");
    if (!(file instanceof File)) throw new UserError("לא נבחר קובץ");
    const asset = await saveFile({ ownerId: user.id, filename: file.name, mimeType: file.type, data: Buffer.from(await file.arrayBuffer()) });
    return { id: asset.id, url: `/api/files/${asset.id}/lesson` };
  }, "הקובץ הועלה");
}

const QuizQ = z.array(z.object({ q: z.string().trim().min(2).max(300), options: z.array(z.string().trim().min(1).max(200)).min(2).max(6), answer: z.number().int().min(0) })).min(1).max(30);

export async function saveQuizAction(courseId: string, quizId: string | null, title: string, passScore: number, questions: z.input<typeof QuizQ>) {
  return runAction(async () => {
    await requireUser("lms.manage");
    const qs = QuizQ.parse(questions);
    if (qs.some((q) => q.answer >= q.options.length)) throw new UserError("תשובה נכונה מחוץ לטווח האפשרויות");
    const data = { title: z.string().trim().min(2).max(120).parse(title), passScore: Math.min(100, Math.max(0, Math.round(passScore))), questions: qs };
    if (quizId) await db.quiz.update({ where: { id: quizId }, data }); else await db.quiz.create({ data: { ...data, courseId } });
    revalidatePath(`/dashboard/lms/${courseId}`);
  }, "המבחן נשמר");
}

export async function addAssignmentAction(courseId: string, title: string, description: string, isFinal: boolean) {
  return runAction(async () => {
    await requireUser("lms.manage");
    await db.assignment.create({ data: { courseId, title: z.string().trim().min(2).max(120).parse(title), description: z.string().trim().min(5).max(3000).parse(description), isFinal } });
    revalidatePath(`/dashboard/lms/${courseId}`);
  }, "המטלה נוספה");
}

export async function reviewSubmissionAction(id: string, grade: number, feedback: string, status: "REVIEWED" | "NEEDS_CHANGES") {
  return runAction(async () => {
    const user = await requireUser("lms.review");
    const s = await db.submission.update({ where: { id }, data: { grade: Math.min(100, Math.max(0, Math.round(grade))), feedback: feedback.slice(0, 5000), status, reviewedAt: new Date() }, include: { customer: true, assignment: true } });
    await notify(s.customer.userId, { title: status === "REVIEWED" ? "העבודה שלך נבדקה" : "התקבל משוב — נדרשים תיקונים", body: s.assignment.title, href: `/app/learn/${s.assignment.courseId}`, dedupeKey: `sub:${id}:${status}:${Date.now()}` });
    await audit({ actorId: user.id, action: "lms.submission.reviewed", entity: "Submission", entityId: id });
    revalidatePath("/dashboard/lms");
  }, "המשוב נשמר ונשלח לתלמיד");
}

export async function lessonFileUrlAction(fileId: string) {
  return runAction(async () => { const user = await requireUser("lms.manage"); return signedFileUrl(fileId, user.id); });
}
