"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Bot, Bookmark, BookmarkCheck, CheckCircle2, Send } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Button } from "../ui/button";
import { Textarea } from "../ui/input";
import { Badge } from "../ui/badge";
import { submitQuizAction, submitAssignmentAction, saveLessonProgressAction, toggleSaveLessonAction } from "@/lib/actions/customer";
import { askTutorAction } from "@/lib/actions/ai";
import { cn } from "@/lib/utils";

export function QuizCard({ quizId, title, passScore, questions, last }: { quizId: string; title: string; passScore: number; questions: { q: string; options: string[] }[]; last: { score: number; passed: boolean } | null }) {
  const [answers, setAnswers] = useState<number[]>(() => questions.map(() => -1));
  const [result, setResult] = useState(last);
  const [pending, start] = useTransition();
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle><p className="text-xs text-muted-foreground">ציון מעבר: {passScore}</p></CardHeader>
      <CardContent className="space-y-4">
        {result && <div className={cn("rounded-xl p-3 text-sm", result.passed ? "bg-success/10" : "bg-warning/10")} role="status">הציון האחרון שלך: <b>{result.score}</b> — {result.passed ? "עברת! 🎉" : "אפשר לנסות שוב בכל זמן"}</div>}
        {questions.map((q, i) => (
          <fieldset key={i} className="space-y-2">
            <legend className="text-sm font-medium">{i + 1}. {q.q}</legend>
            {q.options.map((o, j) => (
              <label key={j} className={cn("flex cursor-pointer items-center gap-2 rounded-xl border p-2.5 text-sm", answers[i] === j && "border-olive-500 bg-olive-500/10")}>
                <input type="radio" name={`${quizId}-${i}`} checked={answers[i] === j} onChange={() => setAnswers((a) => a.map((x, k) => (k === i ? j : x)))} className="accent-olive-500" />{o}
              </label>
            ))}
          </fieldset>
        ))}
        <Button disabled={pending || answers.includes(-1)} onClick={() => start(async () => { const r = await submitQuizAction(quizId, answers); if (r.ok && r.data) setResult(r.data); else if (!r.ok) toast.error(r.error); })}>שליחת המבחן</Button>
      </CardContent>
    </Card>
  );
}

const SUB_STATUS = { SUBMITTED: "הוגש — ממתין למשוב", REVIEWED: "נבדק", NEEDS_CHANGES: "נדרשים תיקונים" } as const;
export function AssignmentCard({ id, title, description, isFinal, submission }: { id: string; title: string; description: string; isFinal: boolean; submission: { status: keyof typeof SUB_STATUS; feedback: string | null; grade: number | null } | null }) {
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2 text-base">{title}{isFinal && <Badge variant="success">פרויקט גמר</Badge>}</CardTitle><p className="text-sm text-muted-foreground">{description}</p></CardHeader>
      <CardContent className="space-y-3">
        {submission && <div className="rounded-xl bg-secondary p-3 text-sm"><div className="font-medium">{SUB_STATUS[submission.status]}{submission.grade != null && ` · ציון ${submission.grade}`}</div>{submission.feedback && <p className="mt-1 text-muted-foreground">{submission.feedback}</p>}</div>}
        <Textarea aria-label={`תשובה למטלה ${title}`} rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder="כתבו כאן את העבודה או קישור לתוצר" />
        <Button disabled={pending || text.trim().length < 10} onClick={() => start(async () => { const r = await submitAssignmentAction(id, text); if (r.ok) { toast.success(r.message ?? "הוגש"); setText(""); router.refresh(); } else toast.error(r.error); })}>הגשה</Button>
      </CardContent>
    </Card>
  );
}

export function TutorCard({ courseId }: { courseId: string }) {
  const [q, setQ] = useState("");
  const [log, setLog] = useState<{ role: "me" | "ai"; text: string }[]>([]);
  const [pending, start] = useTransition();
  const ask = () => { const question = q.trim(); if (!question) return; setQ(""); setLog((l) => [...l, { role: "me", text: question }]); start(async () => { const r = await askTutorAction(courseId, question); setLog((l) => [...l, { role: "ai", text: r.ok ? (r.data as string) : r.error }]); }); };
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Bot className="size-5 text-success" />מורה AI לקורס</CardTitle><p className="text-xs text-muted-foreground">עונה רק על בסיס חומרי הקורס המאושרים. לשאלות אישיות — פנו למלווה.</p></CardHeader>
      <CardContent className="space-y-3">
        <div className="max-h-72 space-y-2 overflow-y-auto" aria-live="polite">
          {log.map((m, i) => <div key={i} className={cn("max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm", m.role === "me" ? "mr-auto bg-primary text-primary-foreground" : "bg-secondary")}>{m.text}</div>)}
          {pending && <div className="skeleton h-8 w-40 rounded-2xl" />}
        </div>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); ask(); }}>
          <input aria-label="שאלה למורה" value={q} onChange={(e) => setQ(e.target.value)} className="h-10 flex-1 rounded-xl border bg-background px-3 text-sm" placeholder="שאלו על חומר הקורס..." maxLength={1000} />
          <Button size="icon" type="submit" disabled={pending} aria-label="שליחה"><Send className="size-4" /></Button>
        </form>
      </CardContent>
    </Card>
  );
}

/** Simulated player: progress is tracked against lesson duration (video files are uploaded by admins). */
export function LessonPlayer({ lessonId, durationSec, startAt, completed, saved, videoUrl, nextHref }: { lessonId: string; durationSec: number; startAt: number; completed: boolean; saved: boolean; videoUrl: string | null; nextHref: string | null }) {
  const [pos, setPos] = useState(startAt);
  const [isDone, setDone] = useState(completed);
  const [isSaved, setSaved] = useState(saved);
  const videoRef = useRef<HTMLVideoElement>(null);
  const router = useRouter();
  const posRef = useRef(pos);
  useEffect(() => { posRef.current = pos; }, [pos]);
  useEffect(() => {
    const t = setInterval(() => { void saveLessonProgressAction(lessonId, posRef.current, false); }, 15000);
    return () => { clearInterval(t); void saveLessonProgressAction(lessonId, posRef.current, false); };
  }, [lessonId]);
  const complete = async () => { const r = await saveLessonProgressAction(lessonId, durationSec, true); if (r.ok) { setDone(true); toast.success("השיעור סומן כהושלם 🎉"); router.refresh(); } else toast.error(r.error); };
  return (
    <div className="space-y-3">
      <div className="relative aspect-video overflow-hidden rounded-2xl bg-olive-950">
        {videoUrl ? (
          <video ref={videoRef} src={videoUrl} controls className="size-full" onLoadedMetadata={(e) => { e.currentTarget.currentTime = startAt; }} onTimeUpdate={(e) => setPos(e.currentTarget.currentTime)} onEnded={complete} />
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-2 p-4 text-center text-olive-100">
            <div className="text-sm">וידאו השיעור יועלה ע״י צוות התוכן</div>
            <input type="range" aria-label="מיקום בשיעור" min={0} max={durationSec} value={pos} onChange={(e) => setPos(Number(e.target.value))} className="w-3/4 accent-success" />
            <div className="text-xs tabular-nums">{Math.floor(pos / 60)}:{String(Math.floor(pos % 60)).padStart(2, "0")} / {Math.floor(durationSec / 60)}:00</div>
          </div>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant={isDone ? "secondary" : "success"} onClick={complete} disabled={isDone}>{isDone ? <><CheckCircle2 className="size-4" />הושלם</> : "סימון כהושלם"}</Button>
        <Button variant="outline" onClick={async () => { const r = await toggleSaveLessonAction(lessonId); if (r.ok) setSaved(!isSaved); }} aria-pressed={isSaved}>{isSaved ? <BookmarkCheck className="size-4" /> : <Bookmark className="size-4" />}{isSaved ? "נשמר" : "שמירה"}</Button>
        {nextHref && <Button variant="ghost" onClick={() => router.push(nextHref)}>לשיעור הבא ←</Button>}
      </div>
    </div>
  );
}
