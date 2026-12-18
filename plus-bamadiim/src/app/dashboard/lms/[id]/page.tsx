import { notFound } from "next/navigation";
import { requirePage } from "@/lib/session";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/dash/page-header";
import { CourseForm, CurriculumEditor, QuizEditor, AssignmentsEditor } from "@/components/lms/lms-widgets";

export const dynamic = "force-dynamic";

export default async function CourseAdmin({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requirePage("lms.manage");
  const c = await db.course.findUnique({ where: { id }, include: { chapters: { orderBy: { order: "asc" }, include: { lessons: { orderBy: { order: "asc" } } } }, quizzes: true, assignments: true } });
  if (!c) notFound();
  return (
    <div className="space-y-6">
      <PageHeader title={c.title} description="עריכת קורס, פרקים, שיעורים, מבחנים ומטלות" />
      <div className="grid gap-4 xl:grid-cols-[380px_1fr]">
        <div className="space-y-4">
          <CourseForm course={{ id: c.id, title: c.title, description: c.description, difficulty: c.difficulty, durationMin: c.durationMin, requiredTier: c.requiredTier, showPermitNotice: c.showPermitNotice, isPublished: c.isPublished }} />
          <AssignmentsEditor courseId={c.id} items={c.assignments.map((a) => ({ id: a.id, title: a.title, isFinal: a.isFinal }))} />
        </div>
        <div className="space-y-4">
          <CurriculumEditor courseId={c.id} chapters={c.chapters.map((ch) => ({ id: ch.id, title: ch.title, lessons: ch.lessons.map((l) => ({ id: l.id, title: l.title, content: l.content, durationSec: l.durationSec, videoUrl: l.videoUrl })) }))} />
          <QuizEditor courseId={c.id} quiz={c.quizzes[0] ? { id: c.quizzes[0].id, title: c.quizzes[0].title, passScore: c.quizzes[0].passScore, questions: c.quizzes[0].questions as { q: string; options: string[]; answer: number }[] } : null} />
        </div>
      </div>
    </div>
  );
}
