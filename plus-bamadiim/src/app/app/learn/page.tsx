import Link from "next/link";
import Image from "next/image";
import { redirect } from "next/navigation";
import { Lock, PlayCircle, Award, Bookmark } from "lucide-react";
import { requirePage } from "@/lib/session";
import { coursesForCustomer } from "@/lib/lms";
import { db } from "@/lib/db";
import { Progress } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";
export const metadata = { title: "הלימודים שלי" };
const DIFF = { BEGINNER: "מתחילים", INTERMEDIATE: "בינוני", ADVANCED: "מתקדם" } as const;

export default async function LearnPage() {
  const user = await requirePage("self.app");
  if (!user.customerId) redirect("/");
  const [courses, saved] = await Promise.all([coursesForCustomer(user.customerId), db.lessonProgress.findMany({ where: { customerId: user.customerId, saved: true }, include: { lesson: true } })]);
  const inProgress = courses.find((c) => !c.locked && c.pct > 0 && c.pct < 100 && c.lastLessonId);
  return (
    <div className="space-y-5">
      <h1 className="font-display text-2xl font-bold">הלימודים שלי</h1>
      {inProgress && (
        <Link href={`/app/learn/lesson/${inProgress.lastLessonId}`} className="flex items-center gap-3 rounded-2xl bg-olive-950 p-4 text-white">
          <PlayCircle className="size-10 text-success" /><div className="flex-1"><div className="text-xs text-olive-100/70">המשך צפייה מהמקום האחרון</div><div className="font-semibold">{inProgress.title}</div><Progress value={inProgress.pct} className="mt-2 bg-white/15" label="התקדמות בקורס" /></div>
        </Link>
      )}
      {saved.length > 0 && (
        <section><h2 className="mb-2 flex items-center gap-1 text-sm font-semibold"><Bookmark className="size-4" />שיעורים שמורים</h2>
          <div className="flex gap-2 overflow-x-auto pb-1">{saved.map((s) => <Link key={s.id} href={`/app/learn/lesson/${s.lessonId}`} className="shrink-0 rounded-xl border bg-card px-3 py-2 text-sm">{s.lesson.title}</Link>)}</div>
        </section>
      )}
      <div className="grid gap-3">
        {courses.map((c) => (
          <Link key={c.id} href={c.locked ? "/app/profile#plan" : `/app/learn/${c.id}`} className="group flex gap-3 overflow-hidden rounded-2xl border bg-card p-2 transition hover:shadow-lg" aria-label={`${c.title}${c.locked ? " — נעול, דורש שדרוג מסלול" : ""}`}>
            <div className="relative h-20 w-28 shrink-0 overflow-hidden rounded-xl">
              <Image src={c.coverUrl ?? "/covers/1.svg"} alt="" fill className="object-cover" unoptimized />
              {c.locked && <div className="absolute inset-0 flex items-center justify-center bg-black/50"><Lock className="size-5 text-white" /></div>}
            </div>
            <div className="min-w-0 flex-1 py-1">
              <div className="flex items-center gap-1.5"><span className="truncate font-semibold">{c.title}</span>{c.certificateNo && <Award className="size-4 text-warning" aria-label="הושלם — תעודה" />}</div>
              <div className="mt-0.5 flex gap-1.5 text-[11px]"><Badge variant="muted">{DIFF[c.difficulty]}</Badge><Badge variant="muted">{Math.round(c.durationMin / 60 * 10) / 10} שעות</Badge>{c.locked && <Badge variant="warning">בשדרוג מסלול</Badge>}</div>
              {!c.locked && <><Progress value={c.pct} className="mt-2" label={`התקדמות ב${c.title}`} /><div className="mt-1 text-[11px] text-muted-foreground">{c.completed}/{c.lessons} שיעורים</div></>}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
