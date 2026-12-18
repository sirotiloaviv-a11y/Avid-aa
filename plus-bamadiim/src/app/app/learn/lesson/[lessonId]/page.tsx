import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChevronLeft, FileText } from "lucide-react";
import { requirePage } from "@/lib/session";
import { db } from "@/lib/db";
import { canAccessCourse } from "@/lib/entitlements";
import { LessonPlayer } from "@/components/app/learn-widgets";

export const dynamic = "force-dynamic";

export default async function LessonPage({ params }: { params: Promise<{ lessonId: string }> }) {
  const { lessonId } = await params;
  const user = await requirePage("self.app");
  if (!user.customerId) redirect("/");
  const lesson = await db.lesson.findUnique({ where: { id: lessonId }, include: { chapter: { include: { course: { include: { chapters: { orderBy: { order: "asc" }, include: { lessons: { orderBy: { order: "asc" }, select: { id: true } } } } } } } } } });
  if (!lesson) notFound();
  const course = lesson.chapter.course;
  if (!(await canAccessCourse(user.customerId, course.id))) redirect("/app/learn?locked=1");
  const p = await db.lessonProgress.findUnique({ where: { lessonId_customerId: { lessonId, customerId: user.customerId } } });
  const ids = course.chapters.flatMap((c) => c.lessons.map((l) => l.id));
  const idx = ids.indexOf(lessonId);
  const next = ids[idx + 1];
  return (
    <div className="space-y-4">
      <Link href={`/app/learn/${course.id}`} className="inline-flex items-center gap-1 text-sm text-muted-foreground"><ChevronLeft className="size-4 rotate-180" />{course.title}</Link>
      <h1 className="font-display text-xl font-bold">{lesson.title}</h1>
      <LessonPlayer lessonId={lesson.id} durationSec={lesson.durationSec} startAt={p?.positionSec ?? 0} completed={!!p?.completedAt} saved={!!p?.saved} videoUrl={lesson.videoUrl} nextHref={next ? `/app/learn/lesson/${next}` : null} />
      <article className="prose-sm max-w-none whitespace-pre-line rounded-2xl border bg-card p-4 text-sm leading-7">{lesson.content}</article>
      {lesson.documentUrl && <a href={lesson.documentUrl} className="inline-flex items-center gap-2 text-sm text-primary underline"><FileText className="size-4" />חומר עזר להורדה</a>}
      <div className="text-xs text-muted-foreground">שיעור {idx + 1} מתוך {ids.length}</div>
    </div>
  );
}
