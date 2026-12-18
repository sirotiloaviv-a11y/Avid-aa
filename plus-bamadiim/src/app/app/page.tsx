import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, CalendarClock, CheckCircle2, Circle, Lightbulb, MessageCircle, PlayCircle, Sparkles } from "lucide-react";
import { requirePage } from "@/lib/session";
import { customerHome } from "@/lib/customer-queries";
import { goalProgress } from "@/lib/savings";
import { formatILS } from "@/lib/money";
import { greetingFor } from "@/lib/time";
import { formatDateTime } from "@/lib/utils";
import { DAILY_TIPS } from "@/lib/personal";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, Progress } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default async function AppHome() {
  const user = await requirePage("self.app");
  if (!user.customerId) redirect("/");
  const h = await customerHome(user.customerId, user.id);
  if (!h.sub) redirect("/app/subscribe");
  const pct = h.mainGoal ? goalProgress(Number(h.mainGoal.current), Number(h.mainGoal.target)) : 0;
  const tip = DAILY_TIPS[new Date().getDate() % DAILY_TIPS.length];
  return (
    <div className="space-y-4">
      <section className="flex items-center gap-3">
        <Avatar src={user.avatarUrl} first={user.firstName} last={user.lastName} className="size-14" />
        <div>
          <h1 className="font-display text-2xl font-bold">{greetingFor()}, {user.firstName} 👋</h1>
          <Badge>{h.sub.plan.name}{h.sub.status === "PAUSED" ? " · מוקפא" : h.sub.status === "CANCELED" ? " · מבוטל בסוף התקופה" : h.sub.status === "PAST_DUE" ? " · נדרש עדכון תשלום" : ""}</Badge>
        </div>
      </section>

      {!h.cust.onboardedAt && (
        <Link href="/app/onboarding" className="block rounded-2xl bg-gradient-to-l from-olive-600 to-olive-500 p-4 text-white shadow-lg">
          <div className="flex items-center gap-3"><Sparkles className="size-6" /><div><div className="font-semibold">בואו נבנה לך תוכנית אישית</div><div className="text-sm text-white/80">שאלון קצר של 3 דקות</div></div><ArrowLeft className="mr-auto size-5" /></div>
        </Link>
      )}

      <Card className="overflow-hidden border-0 bg-olive-950 text-white">
        <CardContent className="relative p-5">
          <div className="absolute -left-10 -top-10 size-40 rounded-full bg-olive-500/30 blur-2xl" aria-hidden />
          <div className="relative">
            <div className="text-sm text-olive-100/70">חיסכון מצטבר</div>
            <div className="font-display text-4xl font-extrabold tabular-nums">{formatILS(h.cumulative)}</div>
            {h.mainGoal && (
              <div className="mt-4">
                <div className="mb-1.5 flex justify-between text-sm"><span>{h.mainGoal.name}</span><span className="tabular-nums">{Math.round(pct)}% מתוך {formatILS(h.mainGoal.target)}</span></div>
                <Progress value={pct} className="bg-white/15" label="התקדמות ליעד החיסכון" />
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        {[["הכנסות החודש", h.thisMonth.income, "text-success"], ["הוצאות החודש", h.thisMonth.expense, "text-danger"], ["חיסכון החודש", h.thisMonth.saved, h.thisMonth.saved >= 0 ? "text-success" : "text-danger"], ["תקציב שנותר", h.budgetLeft, h.budgetLeft >= 0 ? "" : "text-danger"]].map(([l, v, c]) => (
          <Card key={String(l)}><CardContent className="p-4"><div className="text-xs text-muted-foreground">{l}</div><div className={`mt-1 font-display text-xl font-bold tabular-nums ${c}`}>{h.totalBudget || l !== "תקציב שנותר" ? formatILS(Number(v)) : "—"}</div></CardContent></Card>
        ))}
      </div>

      <Card><CardContent className="p-4">
        <div className="mb-2 flex items-center justify-between"><h2 className="font-semibold">משימות להיום</h2><span className="text-xs text-muted-foreground">{h.tasks.length} פתוחות</span></div>
        <ul className="space-y-2">
          {h.tasks.length === 0 && <li className="flex items-center gap-2 text-sm text-muted-foreground"><CheckCircle2 className="size-4 text-success" />הכל הושלם. כל הכבוד!</li>}
          {h.tasks.map((t) => <li key={t.id} className="flex items-center gap-2 text-sm"><Circle className="size-4 text-muted-foreground" />{t.title}</li>)}
        </ul>
      </CardContent></Card>

      {h.nextLesson && (
        <Link href={`/app/learn/lesson/${h.nextLesson.id}`} className="block">
          <Card className="transition hover:shadow-lg"><CardContent className="flex items-center gap-3 p-4">
            <PlayCircle className="size-10 text-olive-500" />
            <div className="flex-1"><div className="text-xs text-muted-foreground">השיעור הבא · {h.nextLesson.course}</div><div className="font-semibold">{h.nextLesson.title}</div></div>
            <ArrowLeft className="size-4" />
          </CardContent></Card>
        </Link>
      )}

      <Card><CardContent className="flex items-center gap-3 p-4">
        <CalendarClock className="size-8 text-olive-500" />
        <div className="flex-1">
          <div className="text-xs text-muted-foreground">פגישה קרובה</div>
          {h.meeting ? <div className="font-semibold">{formatDateTime(h.meeting.startsAt)} · {h.meeting.coach.user.firstName}</div> : <div className="text-sm">אין פגישה מתוכננת</div>}
        </div>
        <Button asChild size="sm" variant="outline"><Link href="/app/coach">{h.meeting ? "פרטים" : "קביעה"}</Link></Button>
      </CardContent></Card>

      {h.coachMessages.length > 0 && (
        <Card><CardContent className="p-4">
          <h2 className="mb-2 flex items-center gap-2 font-semibold"><MessageCircle className="size-4" />הודעות מהמלווה</h2>
          {h.coachMessages.map((m) => <Link key={m.id} href="/app/coach" className="block truncate rounded-xl bg-secondary px-3 py-2 text-sm">{m.sender.firstName}: {m.body}</Link>)}
        </CardContent></Card>
      )}

      <Card className="border-olive-400/30 bg-olive-500/5"><CardContent className="flex gap-3 p-4"><Lightbulb className="size-5 shrink-0 text-warning" /><div><div className="text-xs font-semibold text-muted-foreground">טיפ יומי</div><p className="text-sm">{tip}</p></div></CardContent></Card>
    </div>
  );
}
