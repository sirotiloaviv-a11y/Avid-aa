"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, ArrowUp, ArrowDown, Upload, Pencil, Video } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../ui/card";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Input, Textarea, Select, Field } from "../ui/input";
import { Switch } from "../ui/misc";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "../ui/dialog";
import { useAct } from "../dash/use-act";
import { saveCourseAction, addChapterAction, deleteChapterAction, saveLessonAction, moveLessonAction, deleteLessonAction, uploadLessonFileAction, saveQuizAction, addAssignmentAction, reviewSubmissionAction } from "@/lib/actions/lms";
import { relativeTime } from "@/lib/utils";

type Course = { id: string | null; title: string; description: string; difficulty: "BEGINNER" | "INTERMEDIATE" | "ADVANCED"; durationMin: number; requiredTier: number; showPermitNotice: boolean; isPublished: boolean };

export function CourseForm({ course, onDone }: { course: Course; onDone?: (id: string) => void }) {
  const [c, setC] = useState(course);
  const [pending, act] = useAct();
  const set = <K extends keyof Course>(k: K, v: Course[K]) => setC({ ...c, [k]: v });
  return (
    <Card>
      <CardHeader><CardTitle>פרטי הקורס</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <Field label="שם הקורס" htmlFor="ct"><Input id="ct" value={c.title} onChange={(e) => set("title", e.target.value)} /></Field>
        <Field label="תיאור" htmlFor="cd"><Textarea id="cd" rows={3} value={c.description} onChange={(e) => set("description", e.target.value)} /></Field>
        <div className="grid grid-cols-3 gap-2">
          <Field label="רמה" htmlFor="cl"><Select id="cl" value={c.difficulty} onChange={(e) => set("difficulty", e.target.value as Course["difficulty"])}><option value="BEGINNER">מתחילים</option><option value="INTERMEDIATE">בינוני</option><option value="ADVANCED">מתקדם</option></Select></Field>
          <Field label="משך (דק׳)" htmlFor="cm"><Input id="cm" type="number" value={c.durationMin} onChange={(e) => set("durationMin", Number(e.target.value))} /></Field>
          <Field label="מסלול נדרש" htmlFor="cr"><Select id="cr" value={c.requiredTier} onChange={(e) => set("requiredTier", Number(e.target.value))}><option value={1}>חיסכון</option><option value={2}>הכנסה</option><option value={3}>פרימיום</option></Select></Field>
        </div>
        <label className="flex items-center justify-between text-sm">הצגת הודעת אישור עבודה פרטית<Switch checked={c.showPermitNotice} onCheckedChange={(v) => set("showPermitNotice", v)} aria-label="הודעת אישור עבודה" /></label>
        <label className="flex items-center justify-between text-sm">פורסם ללקוחות<Switch checked={c.isPublished} onCheckedChange={(v) => set("isPublished", v)} aria-label="פרסום" /></label>
        <Button disabled={pending} onClick={() => act(() => saveCourseAction(c.id, c), (r) => r.ok && onDone?.(String(r.data)))}>שמירה</Button>
      </CardContent>
    </Card>
  );
}

export function NewCourseButton() {
  const router = useRouter();
  return (
    <Dialog>
      <DialogTrigger asChild><Button><Plus className="size-4" />קורס חדש</Button></DialogTrigger>
      <DialogContent side="right">
        <DialogHeader><DialogTitle>קורס חדש</DialogTitle></DialogHeader>
        <CourseForm course={{ id: null, title: "", description: "", difficulty: "BEGINNER", durationMin: 60, requiredTier: 1, showPermitNotice: false, isPublished: false }} onDone={(id) => router.push(`/dashboard/lms/${id}`)} />
      </DialogContent>
    </Dialog>
  );
}

type Lesson = { id: string; title: string; content: string; durationSec: number; videoUrl: string | null };

function LessonDialog({ chapterId, lesson, trigger }: { chapterId: string; lesson: Lesson | null; trigger: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [l, setL] = useState({ title: lesson?.title ?? "", content: lesson?.content ?? "", durationSec: lesson?.durationSec ?? 600, videoUrl: lesson?.videoUrl ?? "" });
  const [pending, act] = useAct();
  const upload = (f: File) => { const fd = new FormData(); fd.set("file", f); act(() => uploadLessonFileAction(fd), (r) => { if (r.ok && r.data) setL((x) => ({ ...x, videoUrl: (r.data as { url: string }).url })); }); };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent side="right" className="sm:max-w-xl">
        <DialogHeader><DialogTitle>{lesson ? "עריכת שיעור" : "שיעור חדש"}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <Field label="כותרת" htmlFor="lt"><Input id="lt" value={l.title} onChange={(e) => setL({ ...l, title: e.target.value })} /></Field>
          <Field label="תוכן מאושר (משמש גם את מורה ה-AI)" htmlFor="lc"><Textarea id="lc" rows={8} value={l.content} onChange={(e) => setL({ ...l, content: e.target.value })} /></Field>
          <Field label="משך (שניות)" htmlFor="ld"><Input id="ld" type="number" value={l.durationSec} onChange={(e) => setL({ ...l, durationSec: Number(e.target.value) })} /></Field>
          <Field label="וידאו (קישור https או העלאת MP4)" htmlFor="lv"><Input id="lv" dir="ltr" value={l.videoUrl} onChange={(e) => setL({ ...l, videoUrl: e.target.value })} /></Field>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm hover:bg-accent"><Upload className="size-4" />העלאת וידאו<input type="file" accept="video/mp4" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); }} /></label>
          <Button className="w-full" disabled={pending} onClick={() => act(() => saveLessonAction(chapterId, lesson?.id ?? null, l), () => setOpen(false))}>שמירה</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function CurriculumEditor({ courseId, chapters }: { courseId: string; chapters: { id: string; title: string; lessons: Lesson[] }[] }) {
  const [title, setTitle] = useState("");
  const [pending, act] = useAct();
  return (
    <Card>
      <CardHeader><CardTitle>תוכנית הקורס</CardTitle><CardDescription>פרקים ושיעורים לפי סדר</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        {chapters.map((ch, i) => (
          <div key={ch.id} className="rounded-xl border">
            <div className="flex items-center gap-2 border-b bg-secondary/50 p-3">
              <span className="font-semibold">פרק {i + 1}: {ch.title}</span>
              <div className="mr-auto flex gap-1">
                <LessonDialog chapterId={ch.id} lesson={null} trigger={<Button size="sm" variant="ghost"><Plus className="size-4" />שיעור</Button>} />
                <Button size="icon" variant="ghost" aria-label="מחיקת פרק" onClick={() => { if (confirm("למחוק את הפרק וכל השיעורים בו?")) act(() => deleteChapterAction(ch.id)); }}><Trash2 className="size-4" /></Button>
              </div>
            </div>
            <ul className="divide-y">
              {ch.lessons.map((l, j) => (
                <li key={l.id} className="flex items-center gap-2 p-2.5 text-sm">
                  <span className="w-5 text-muted-foreground">{j + 1}</span>
                  <span className="flex-1">{l.title}</span>
                  {l.videoUrl && <Video className="size-4 text-success" aria-label="יש וידאו" />}
                  <span className="text-xs text-muted-foreground">{Math.round(l.durationSec / 60)} דק׳</span>
                  <Button size="icon" variant="ghost" aria-label="הזזה למעלה" disabled={pending || j === 0} onClick={() => act(() => moveLessonAction(l.id, -1))}><ArrowUp className="size-4" /></Button>
                  <Button size="icon" variant="ghost" aria-label="הזזה למטה" disabled={pending || j === ch.lessons.length - 1} onClick={() => act(() => moveLessonAction(l.id, 1))}><ArrowDown className="size-4" /></Button>
                  <LessonDialog chapterId={ch.id} lesson={l} trigger={<Button size="icon" variant="ghost" aria-label="עריכה"><Pencil className="size-4" /></Button>} />
                  <Button size="icon" variant="ghost" aria-label="מחיקה" onClick={() => { if (confirm("למחוק את השיעור?")) act(() => deleteLessonAction(l.id)); }}><Trash2 className="size-4" /></Button>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); act(() => addChapterAction(courseId, title), () => setTitle("")); }}>
          <Input aria-label="שם פרק חדש" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="שם פרק חדש..." /><Button type="submit" disabled={pending || title.length < 2}>הוספת פרק</Button>
        </form>
      </CardContent>
    </Card>
  );
}

type Q = { q: string; options: string[]; answer: number };
export function QuizEditor({ courseId, quiz }: { courseId: string; quiz: { id: string; title: string; passScore: number; questions: Q[] } | null }) {
  const [title, setTitle] = useState(quiz?.title ?? "מבחן סיכום");
  const [pass, setPass] = useState(quiz?.passScore ?? 70);
  const [qs, setQs] = useState<Q[]>(quiz?.questions ?? [{ q: "", options: ["", ""], answer: 0 }]);
  const [pending, act] = useAct();
  const upd = (i: number, v: Partial<Q>) => setQs(qs.map((x, j) => (j === i ? { ...x, ...v } : x)));
  return (
    <Card>
      <CardHeader><CardTitle>מבחן</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-[1fr_120px] gap-2"><Input aria-label="שם המבחן" value={title} onChange={(e) => setTitle(e.target.value)} /><Input aria-label="ציון מעבר" type="number" value={pass} onChange={(e) => setPass(Number(e.target.value))} /></div>
        {qs.map((q, i) => (
          <fieldset key={i} className="space-y-2 rounded-xl border p-3">
            <legend className="px-1 text-xs text-muted-foreground">שאלה {i + 1}</legend>
            <Input aria-label={`שאלה ${i + 1}`} value={q.q} onChange={(e) => upd(i, { q: e.target.value })} placeholder="נוסח השאלה" />
            {q.options.map((o, k) => (
              <div key={k} className="flex items-center gap-2">
                <input type="radio" name={`ans-${i}`} checked={q.answer === k} onChange={() => upd(i, { answer: k })} aria-label={`תשובה נכונה: אפשרות ${k + 1}`} className="accent-olive-500" />
                <Input aria-label={`אפשרות ${k + 1}`} value={o} onChange={(e) => upd(i, { options: q.options.map((x, m) => (m === k ? e.target.value : x)) })} />
              </div>
            ))}
            <div className="flex gap-2"><Button size="sm" variant="ghost" disabled={q.options.length >= 6} onClick={() => upd(i, { options: [...q.options, ""] })}>+ אפשרות</Button><Button size="sm" variant="ghost" onClick={() => setQs(qs.filter((_, j) => j !== i))}>הסרת שאלה</Button></div>
          </fieldset>
        ))}
        <div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setQs([...qs, { q: "", options: ["", ""], answer: 0 }])}>+ שאלה</Button><Button size="sm" disabled={pending} onClick={() => act(() => saveQuizAction(courseId, quiz?.id ?? null, title, pass, qs))}>שמירת מבחן</Button></div>
      </CardContent>
    </Card>
  );
}

export function AssignmentsEditor({ courseId, items }: { courseId: string; items: { id: string; title: string; isFinal: boolean }[] }) {
  const [t, setT] = useState(""); const [d, setD] = useState(""); const [fin, setFin] = useState(false);
  const [pending, act] = useAct();
  return (
    <Card>
      <CardHeader><CardTitle>מטלות ופרויקטים</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <ul className="space-y-1 text-sm">{items.map((a) => <li key={a.id} className="flex justify-between">{a.title}{a.isFinal && <Badge variant="success">גמר</Badge>}</li>)}</ul>
        <Input aria-label="כותרת מטלה" placeholder="כותרת" value={t} onChange={(e) => setT(e.target.value)} />
        <Textarea aria-label="תיאור מטלה" placeholder="תיאור" rows={2} value={d} onChange={(e) => setD(e.target.value)} />
        <label className="flex items-center justify-between text-sm">פרויקט גמר<Switch checked={fin} onCheckedChange={setFin} aria-label="פרויקט גמר" /></label>
        <Button size="sm" disabled={pending} onClick={() => act(() => addAssignmentAction(courseId, t, d, fin), () => { setT(""); setD(""); setFin(false); })}>הוספה</Button>
      </CardContent>
    </Card>
  );
}

export function ReviewQueue({ items }: { items: { id: string; student: string; course: string; assignment: string; content: string; createdAt: string }[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const [grade, setGrade] = useState(90); const [fb, setFb] = useState("");
  const [pending, act] = useAct();
  return (
    <Card>
      <CardHeader><CardTitle>עבודות לבדיקה</CardTitle><CardDescription>לפי סדר הגשה</CardDescription></CardHeader>
      <CardContent className="max-h-[420px] space-y-2 overflow-y-auto">
        {items.map((s) => (
          <div key={s.id} className="rounded-xl border p-3 text-sm">
            <button className="flex w-full items-center justify-between text-right" onClick={() => { setOpen(open === s.id ? null : s.id); setFb(""); }}><span><b>{s.student}</b> · {s.assignment}<span className="block text-xs text-muted-foreground">{s.course}</span></span><span className="text-xs text-muted-foreground">{relativeTime(s.createdAt)}</span></button>
            {open === s.id && (
              <div className="mt-3 space-y-2">
                <p className="whitespace-pre-wrap rounded-lg bg-secondary p-2">{s.content}</p>
                <div className="flex gap-2"><Input aria-label="ציון" type="number" className="w-24" value={grade} onChange={(e) => setGrade(Number(e.target.value))} /><Textarea aria-label="משוב" rows={2} value={fb} onChange={(e) => setFb(e.target.value)} placeholder="משוב לתלמיד" /></div>
                <div className="flex gap-2"><Button size="sm" variant="success" disabled={pending} onClick={() => act(() => reviewSubmissionAction(s.id, grade, fb, "REVIEWED"))}>אישור</Button><Button size="sm" variant="outline" disabled={pending} onClick={() => act(() => reviewSubmissionAction(s.id, grade, fb, "NEEDS_CHANGES"))}>נדרשים תיקונים</Button></div>
              </div>
            )}
          </div>
        ))}
        {!items.length && <p className="text-sm text-muted-foreground">אין עבודות ממתינות 🎉</p>}
      </CardContent>
    </Card>
  );
}
