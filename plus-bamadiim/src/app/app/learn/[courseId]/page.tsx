import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CheckCircle2, Circle, PlayCircle, AlertTriangle, Award, ChevronLeft } from "lucide-react";
import { requirePage } from "@/lib/session";
import { db } from "@/lib/db";
import { canAccessCourse } from "@/lib/entitlements";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/misc";
import { QuizCard, AssignmentCard, TutorCard } from "@/components/app/learn-widgets";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function CoursePage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  const user = await requirePage("self.app");
  if (!user.customerId) redirect("/");
  const customerId = user.customerId;
  const course = await db.course.findUnique({ where: { id: courseId }, include: { chapters: { orderBy: { order: "asc" }, include: { lessons: { orderBy: { order: "asc" }, select: { id: true, title: true, durationSec: true } } } }, quizzes: true, assignments: true, instructor: { include: { user: true } } } });
  if (!course || !course.isPublished) notFound();
  if (!(await canAccessCourse(customerId, course.id))) redirect("/app/learn?locked=1");
  const [progress, enrollment, results, submissions] = await Promise.all([
    db.lessonProgress.findMany({ where: { customerId, lesson: { chapter: { courseId } } } }),
    db.enrollment.findUnique({ where: { customerId_courseId: { customerId, courseId } } }),
    db.quizResult.findMany({ where: { customerId, quiz: { courseId } }, orderBy: { createdAt: "desc" } }),
    db.submission.findMany({ where: { customerId, assignment: { courseId } }, orderBy: { createdAt: "desc" } }),
  ]);
  const done = new Set(progress.filter((p) => p.completedAt).map((p) => p.lessonId));
  const all = course.chapters.flatMap((c) => c.lessons);
  const next = all.find((l) => !done.has(l.id)) ?? all[0];
  const pct = all.length ? (done.size / all.length) * 100 : 0;
  return (
    <div className="space-y-4">
      <Link href="/app/learn" className="inline-flex items-center gap-1 text-sm text-muted-foreground"><ChevronLeft className="size-4 rotate-180" />כל הקורסים</Link>
      <header>
        <h1 className="font-display text-2xl font-bold">{course.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{course.description}</p>
        {course.instructor && <p className="mt-1 text-xs text-muted-foreground">מדריך/ה: {course.instructor.user.firstName} {course.instructor.user.lastName}</p>}
        <Progress value={pct} className="mt-3" label="התקדמות בקורס" />
        <div className="mt-1 text-xs text-muted-foreground">{done.size}/{all.length} שיעורים הושלמו</div>
      </header>
      {course.showPermitNotice && (
        <div role="note" className="flex gap-2 rounded-2xl border border-warning/40 bg-warning/10 p-3 text-sm">
          <AlertTriangle className="size-5 shrink-0 text-warning" />
          <p>הקורס מלמד מיומנויות שיכולות להניב הכנסה. עבודה בתשלום במהלך השירות עשויה לחייב אישור עבודה פרטית בהתאם לנהלים החלים עליך. ההחלטה והאחריות לבדיקה הן שלך — מומלץ לבדוק לפני תחילת עבודה בתשלום.</p>
        </div>
      )}
      {enrollment?.certificateNo && (
        <Card className="border-success/40 bg-success/10"><CardContent className="flex items-center gap-3 p-4"><Award className="size-8 text-warning" /><div><div className="font-semibold">תעודת סיום</div><div className="text-xs text-muted-foreground">מספר {enrollment.certificateNo} · {enrollment.completedAt ? formatDate(enrollment.completedAt) : ""}</div></div></CardContent></Card>
      )}
      {next && <Link href={`/app/learn/lesson/${next.id}`} className="flex items-center justify-center gap-2 rounded-2xl bg-primary px-4 py-3 font-semibold text-primary-foreground"><PlayCircle className="size-5" />{done.size ? "המשך ללמוד" : "התחלת הקורס"}</Link>}
      <div className="space-y-3">
        {course.chapters.map((ch, i) => (
          <Card key={ch.id}>
            <CardHeader className="pb-2"><CardTitle className="text-base">פרק {i + 1}: {ch.title}</CardTitle></CardHeader>
            <CardContent className="pt-0">
              <ul className="divide-y">
                {ch.lessons.map((l) => (
                  <li key={l.id}><Link href={`/app/learn/lesson/${l.id}`} className="flex items-center gap-2 py-2.5 text-sm hover:text-primary">
                    {done.has(l.id) ? <CheckCircle2 className="size-4 text-success" aria-label="הושלם" /> : <Circle className="size-4 text-muted-foreground" aria-label="טרם הושלם" />}
                    <span className="flex-1">{l.title}</span><span className="text-xs text-muted-foreground">{Math.round(l.durationSec / 60)} דק׳</span>
                  </Link></li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ))}
      </div>
      {course.quizzes.map((q) => (
        <QuizCard key={q.id} quizId={q.id} title={q.title} passScore={q.passScore}
          questions={(q.questions as { q: string; options: string[] }[]).map(({ q: text, options }) => ({ q: text, options }))}
          last={results.find((r) => r.quizId === q.id) ? { score: results.find((r) => r.quizId === q.id)!.score, passed: results.find((r) => r.quizId === q.id)!.passed } : null} />
      ))}
      {course.assignments.map((a) => {
        const s = submissions.find((x) => x.assignmentId === a.id);
        return <AssignmentCard key={a.id} id={a.id} title={a.title} description={a.description} isFinal={a.isFinal} submission={s ? { status: s.status, feedback: s.feedback, grade: s.grade } : null} />;
      })}
      <TutorCard courseId={course.id} />
    </div>
  );
}
