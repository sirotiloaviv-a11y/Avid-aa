"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { PersonalCategory } from "@prisma/client";
import { db } from "../db";
import { requireUser } from "../session";
import { runAction, UserError } from "../actions";
import { ForbiddenError } from "../rbac";
import { audit } from "../audit";
import { notify, recordActivity, notifyRole } from "../events";
import { goalProgress, newMilestones } from "../savings";
import { parseCsv } from "../crm";
import { cancelSubscription, pauseSubscription, resumeSubscription, changePlan } from "../billing/subscriptions";
import { createPaymentLink } from "../billing/checkout";
import { pickSalesRep } from "../assignment";
import { canAccessCourse } from "../entitlements";

/** Every customer action resolves the customer from the SESSION — never from client input. */
async function me() {
  const user = await requireUser("self.app");
  if (!user.customerId) throw new ForbiddenError();
  return { user, customerId: user.customerId };
}

async function award(customerId: string, userId: string, key: string, title: string) {
  try {
    await db.achievement.create({ data: { customerId, key } });
    await notify(userId, { title: `הישג חדש: ${title}`, severity: "SUCCESS", href: "/app/profile", dedupeKey: `ach:${key}` });
  } catch { /* already earned */ }
}

const categories = ["FOOD", "ENTERTAINMENT", "TRANSPORT", "CLOTHING", "SUBSCRIPTIONS", "SHOPPING", "STUDIES", "TRAVEL", "OTHER", "SALARY", "GIFT", "SIDE_INCOME"] as const;
const Txn = z.object({
  type: z.enum(["INCOME", "EXPENSE"]),
  category: z.enum(categories),
  amount: z.coerce.number().positive("סכום חייב להיות חיובי").max(1_000_000),
  description: z.string().trim().max(200).optional(),
  occurredAt: z.string().min(8),
  isRecurring: z.coerce.boolean().optional(),
});

export async function saveTransactionAction(input: z.input<typeof Txn>, id?: string) {
  return runAction(async () => {
    const { user, customerId } = await me();
    const d = Txn.parse(input);
    const data = { ...d, occurredAt: new Date(d.occurredAt), isRecurring: !!d.isRecurring };
    if (id) {
      const res = await db.personalTransaction.updateMany({ where: { id, customerId }, data });
      if (!res.count) throw new ForbiddenError();
    } else {
      await db.personalTransaction.create({ data: { ...data, customerId } });
      await award(customerId, user.id, "first_transaction", "צעד ראשון");
    }
    await db.customer.update({ where: { id: customerId }, data: { lastActiveAt: new Date() } });
    revalidatePath("/app/money");
    revalidatePath("/app");
  }, id ? "התנועה עודכנה" : "התנועה נשמרה");
}

export async function deleteTransactionAction(id: string) {
  return runAction(async () => {
    const { customerId } = await me();
    const res = await db.personalTransaction.deleteMany({ where: { id, customerId } });
    if (!res.count) throw new ForbiddenError();
    revalidatePath("/app/money");
  }, "התנועה נמחקה");
}

/** CSV columns: date,type,category,amount,description (type: INCOME/EXPENSE or הכנסה/הוצאה). */
export async function importTransactionsCsvAction(csv: string) {
  return runAction(async () => {
    const { customerId } = await me();
    if (csv.length > 500_000) throw new UserError("הקובץ גדול מדי");
    const rows = parseCsv(csv);
    rows.shift();
    let n = 0;
    for (const r of rows.slice(0, 2000)) {
      const [date, type, category, amount, description] = r.map((x) => x?.trim());
      const t = /inc|הכנסה/i.test(type ?? "") ? "INCOME" : "EXPENSE";
      const cat = (categories as readonly string[]).includes((category ?? "").toUpperCase()) ? (category!.toUpperCase() as PersonalCategory) : "OTHER";
      const amt = Number(amount);
      const when = new Date(date ?? "");
      if (!Number.isFinite(amt) || amt <= 0 || isNaN(when.getTime())) continue;
      await db.personalTransaction.create({ data: { customerId, type: t, category: cat, amount: amt, description: description?.slice(0, 200), occurredAt: when } });
      n++;
    }
    revalidatePath("/app/money");
    return n;
  });
}

export async function saveBudgetAction(category: PersonalCategory, monthly: number) {
  return runAction(async () => {
    const { customerId } = await me();
    const amt = z.coerce.number().min(0).max(100000).parse(monthly);
    await db.personalBudget.upsert({ where: { customerId_category: { customerId, category } }, create: { customerId, category, monthly: amt }, update: { monthly: amt } });
    revalidatePath("/app/money");
  }, "התקציב עודכן");
}

const Goal = z.object({
  type: z.enum(["TRIP", "CAR", "STUDIES", "BUSINESS", "EMERGENCY", "PERSONAL"]),
  name: z.string().trim().min(2, "שם קצר מדי").max(80),
  target: z.coerce.number().positive().max(10_000_000),
  current: z.coerce.number().min(0).max(10_000_000).default(0),
  targetDate: z.string().min(8),
});

export async function saveGoalAction(input: z.input<typeof Goal>, id?: string) {
  return runAction(async () => {
    const { user, customerId } = await me();
    const d = Goal.parse(input);
    if (new Date(d.targetDate) < new Date()) throw new UserError("תאריך היעד חייב להיות בעתיד");
    if (id) {
      const res = await db.savingGoal.updateMany({ where: { id, customerId }, data: { ...d, targetDate: new Date(d.targetDate) } });
      if (!res.count) throw new ForbiddenError();
    } else {
      await db.savingGoal.create({ data: { ...d, targetDate: new Date(d.targetDate), customerId } });
      await award(customerId, user.id, "first_goal", "חולם בגדול");
    }
    revalidatePath("/app/money");
  }, "היעד נשמר");
}

/** Add money to a goal and fire milestone notifications (50/75/90/100) exactly once each. */
export async function depositToGoalAction(id: string, amount: number) {
  return runAction(async () => {
    const { user, customerId } = await me();
    const amt = z.coerce.number().refine((x) => x !== 0 && Math.abs(x) <= 1_000_000, "סכום לא תקין").parse(amount);
    const goal = await db.savingGoal.findFirst({ where: { id, customerId } });
    if (!goal) throw new ForbiddenError();
    const current = Math.max(0, Number(goal.current) + amt);
    const pct = goalProgress(current, Number(goal.target));
    const crossed = newMilestones(pct, goal.lastMilestone);
    await db.savingGoal.update({ where: { id }, data: { current, lastMilestone: crossed.length ? Math.max(...crossed) : goal.lastMilestone } });
    for (const m of crossed) {
      await notify(user.id, { title: m === 100 ? `🏆 השגת את היעד "${goal.name}"!` : `🎉 הגעת ל-${m}% מהיעד "${goal.name}"`, severity: "SUCCESS", href: "/app/money", dedupeKey: `goal:${id}:${m}` });
      if (m >= 50) await award(customerId, user.id, "goal_50", "חצי דרך");
      if (m === 100) await award(customerId, user.id, "goal_100", "יעד הושג");
    }
    revalidatePath("/app/money");
    return crossed;
  });
}

export async function deleteGoalAction(id: string) {
  return runAction(async () => {
    const { customerId } = await me();
    const res = await db.savingGoal.deleteMany({ where: { id, customerId } });
    if (!res.count) throw new ForbiddenError();
    revalidatePath("/app/money");
  }, "היעד נמחק");
}

// ── Onboarding questionnaire: no military/operational info is ever requested. ──
const Onboarding = z.object({
  goals: z.array(z.string().max(60)).min(1, "בחרו לפחות מטרה אחת").max(6),
  monthlyIncome: z.coerce.number().min(0).max(100000),
  fixedExpenses: z.coerce.number().min(0).max(100000),
  variableExpenses: z.coerce.number().min(0).max(100000),
  existingSavings: z.coerce.number().min(0).max(10_000_000),
  savingTarget: z.coerce.number().min(0).max(10_000_000),
  targetDate: z.string().min(8),
  interests: z.array(z.string().max(40)).max(10),
  desiredSkill: z.string().max(60).optional(),
  weeklyHours: z.coerce.number().int().min(0).max(40),
});

export async function completeOnboardingAction(input: z.input<typeof Onboarding>) {
  return runAction(async () => {
    const { user, customerId } = await me();
    const d = Onboarding.parse(input);
    const free = d.monthlyIncome - d.fixedExpenses - d.variableExpenses;
    const months = Math.max(1, Math.round((new Date(d.targetDate).getTime() - Date.now()) / (30.4 * 86400000)));
    const needed = Math.max(0, Math.ceil((d.savingTarget - d.existingSavings) / months));
    const suggestedSaving = Math.max(0, Math.min(needed, Math.round(free * 0.6)));
    const plan = {
      summary: `הכנסה פנויה משוערת: ${free.toLocaleString("he-IL")} ₪ בחודש. כדי להגיע ל-${d.savingTarget.toLocaleString("he-IL")} ₪ עד התאריך שבחרת נדרש חיסכון של כ-${needed.toLocaleString("he-IL")} ₪ בחודש.`,
      steps: [
        `להגדיר העברה חודשית של ${suggestedSaving.toLocaleString("he-IL")} ₪ לחיסכון ביום קבלת המשכורת`,
        needed > suggestedSaving ? "לבחון עם המלווה הורדת הוצאות משתנות או הזזת תאריך היעד" : "היעד נראה בר-השגה — להמשיך לעקוב חודשית",
        `לבנות תקציב לקטגוריות העיקריות (אוכל, בילויים, תחבורה)`,
        d.desiredSkill ? `להתחיל במסלול הלמידה "${d.desiredSkill}" — ${d.weeklyHours} שעות בשבוע` : "לבחור מסלול לימוד דיגיטלי שמעניין אותך",
      ],
      disclaimer: "טיוטה אוטומטית שתעבור התאמה ואישור של המלווה. אין זו המלצת השקעה.",
    };
    await db.customer.update({ where: { id: customerId }, data: { profile: d, interests: d.interests, desiredSkill: d.desiredSkill, weeklyLearningHours: d.weeklyHours, onboardedAt: new Date(), lastActiveAt: new Date() } });
    await db.financialPlan.create({ data: { customerId, title: "תוכנית אישית — טיוטה", content: plan, status: "DRAFT" } });
    if (d.savingTarget > 0 && !(await db.savingGoal.count({ where: { customerId } }))) {
      await db.savingGoal.create({ data: { customerId, type: d.goals.includes("רכב") ? "CAR" : "TRIP", name: d.goals[0], target: d.savingTarget, current: d.existingSavings, targetDate: new Date(d.targetDate) } });
    }
    await db.task.updateMany({ where: { customerId, status: { not: "DONE" }, OR: [{ title: { contains: "שאלון" } }, ...(d.savingTarget > 0 ? [{ title: { contains: "יעד חיסכון" } }] : [])] }, data: { status: "DONE", completedAt: new Date() } });
    await award(customerId, user.id, "onboarded", "יצאנו לדרך");
    const coach = await db.coachAssignment.findFirst({ where: { customerId, active: true }, include: { coach: true } });
    if (coach) await notify(coach.coach.userId, { title: "לקוח השלים שאלון אפיון — טיוטת תוכנית ממתינה לאישורך", href: `/dashboard/coach/clients/${customerId}`, dedupeKey: `onb:${customerId}` });
    revalidatePath("/app");
    return plan;
  });
}

// ── Learning ──
export async function saveLessonProgressAction(lessonId: string, positionSec: number, completed: boolean) {
  return runAction(async () => {
    const { user, customerId } = await me();
    const lesson = await db.lesson.findUniqueOrThrow({ where: { id: lessonId }, include: { chapter: true } });
    if (!(await canAccessCourse(customerId, lesson.chapter.courseId))) throw new ForbiddenError("השיעור אינו כלול במסלול שלך");
    const existing = await db.lessonProgress.findUnique({ where: { lessonId_customerId: { lessonId, customerId } } });
    await db.lessonProgress.upsert({
      where: { lessonId_customerId: { lessonId, customerId } },
      create: { lessonId, customerId, positionSec: Math.max(0, Math.round(positionSec)), completedAt: completed ? new Date() : null },
      update: { positionSec: Math.max(0, Math.round(positionSec)), completedAt: completed ? existing?.completedAt ?? new Date() : existing?.completedAt },
    });
    await db.enrollment.upsert({ where: { customerId_courseId: { customerId, courseId: lesson.chapter.courseId } }, create: { customerId, courseId: lesson.chapter.courseId, lastLessonId: lessonId }, update: { lastLessonId: lessonId } });
    await db.customer.update({ where: { id: customerId }, data: { lastActiveAt: new Date() } });
    if (completed) {
      await award(customerId, user.id, "first_lesson", "לומד");
      const total = await db.lesson.count({ where: { chapter: { courseId: lesson.chapter.courseId } } });
      const done = await db.lessonProgress.count({ where: { customerId, completedAt: { not: null }, lesson: { chapter: { courseId: lesson.chapter.courseId } } } });
      if (done >= total) {
        const enr = await db.enrollment.findUnique({ where: { customerId_courseId: { customerId, courseId: lesson.chapter.courseId } } });
        if (enr && !enr.completedAt) {
          await db.enrollment.update({ where: { id: enr.id }, data: { completedAt: new Date(), certificateNo: `PB-CERT-${Date.now().toString(36).toUpperCase()}` } });
          await award(customerId, user.id, "course_done", "בוגר");
        }
      }
    }
    revalidatePath("/app/learn");
  });
}

export async function toggleSaveLessonAction(lessonId: string) {
  return runAction(async () => {
    const { customerId } = await me();
    const p = await db.lessonProgress.findUnique({ where: { lessonId_customerId: { lessonId, customerId } } });
    await db.lessonProgress.upsert({ where: { lessonId_customerId: { lessonId, customerId } }, create: { lessonId, customerId, saved: true }, update: { saved: !p?.saved } });
    revalidatePath("/app/learn");
  });
}

export async function submitQuizAction(quizId: string, answers: number[]) {
  return runAction(async () => {
    const { customerId } = await me();
    const quiz = await db.quiz.findUniqueOrThrow({ where: { id: quizId } });
    if (!(await canAccessCourse(customerId, quiz.courseId))) throw new ForbiddenError();
    const qs = quiz.questions as { q: string; options: string[]; answer: number }[];
    const correct = qs.filter((q, i) => answers[i] === q.answer).length;
    const score = Math.round((correct / qs.length) * 100);
    await db.quizResult.create({ data: { quizId, customerId, score, passed: score >= quiz.passScore, answers } });
    return { score, passed: score >= quiz.passScore };
  });
}

export async function submitAssignmentAction(assignmentId: string, content: string) {
  return runAction(async () => {
    const { customerId } = await me();
    const a = await db.assignment.findUniqueOrThrow({ where: { id: assignmentId } });
    if (!(await canAccessCourse(customerId, a.courseId))) throw new ForbiddenError();
    const text = z.string().trim().min(10, "תשובה קצרה מדי").max(20000).parse(content);
    await db.submission.create({ data: { assignmentId, customerId, content: text } });
    revalidatePath(`/app/learn/${a.courseId}`);
  }, "העבודה הוגשה — המדריך יחזור אליך עם משוב");
}

// ── Subscription self-service ──
async function mySub(customerId: string, id: string) {
  const sub = await db.subscription.findFirst({ where: { id, customerId } });
  if (!sub) throw new ForbiddenError();
  return sub;
}

export async function cancelMySubscriptionAction(id: string, reason?: string) {
  return runAction(async () => {
    const { user, customerId } = await me();
    await mySub(customerId, id);
    await cancelSubscription(id, user.id, reason);
    revalidatePath("/app/profile");
  }, "המנוי בוטל. הגישה נשמרת עד סוף התקופה ששולמה.");
}
export async function pauseMySubscriptionAction(id: string, months: number) {
  return runAction(async () => { const { user, customerId } = await me(); await mySub(customerId, id); await pauseSubscription(id, user.id, months); revalidatePath("/app/profile"); }, "המנוי הוקפא");
}
export async function resumeMySubscriptionAction(id: string) {
  return runAction(async () => { const { user, customerId } = await me(); await mySub(customerId, id); await resumeSubscription(id, user.id); revalidatePath("/app/profile"); }, "המנוי חודש");
}
export async function changeMyPlanAction(id: string, planId: string) {
  return runAction(async () => { const { user, customerId } = await me(); await mySub(customerId, id); await changePlan(id, planId, user.id); revalidatePath("/app/profile"); }, "המסלול עודכן");
}

/** Start checkout for a customer without an active subscription (self-registration flow). */
export async function startCheckoutAction(planSlug: string) {
  return runAction(async () => {
    const { user, customerId } = await me();
    const plan = await db.plan.findFirstOrThrow({ where: { slug: planSlug, isActive: true } });
    let lead = await db.lead.findFirst({ where: { customerId } });
    if (!lead) {
      const u = await db.user.findUniqueOrThrow({ where: { id: user.id } });
      lead = await db.lead.create({ data: { firstName: u.firstName, lastName: u.lastName, phone: u.phone ?? "-", email: u.email, customerId, source: "LANDING_PAGE", ownerId: await pickSalesRep() } });
    }
    const r = await createPaymentLink({ leadId: lead.id, planId: plan.id, actorId: user.id });
    return r.url;
  });
}

// ── Support, privacy ──
export async function openTicketAction(input: { topic: string; subject: string; body: string }) {
  return runAction(async () => {
    const { user, customerId } = await me();
    const d = z.object({ topic: z.enum(["PAYMENT", "SUBSCRIPTION", "COURSE", "TECHNICAL", "COACH", "CANCELLATION", "REFUND", "GENERAL"]), subject: z.string().trim().min(3).max(120), body: z.string().trim().min(5).max(5000) }).parse(input);
    const t = await db.supportTicket.create({ data: { ...d, customerId, urgent: d.topic === "PAYMENT" || d.topic === "REFUND" } });
    await recordActivity("ticket.opened", `פנייה חדשה: ${d.subject}`, "INFO", { ticketId: t.id });
    await notifyRole(["SUPPORT"], { title: "פנייה חדשה", body: d.subject, href: `/dashboard/support/${t.id}`, dedupeKey: `ticket:${t.id}` });
    await audit({ actorId: user.id, action: "ticket.opened", entity: "SupportTicket", entityId: t.id });
    revalidatePath("/app/profile");
  }, "הפנייה נפתחה — נחזור אליך בהקדם");
}

export async function setConsentAction(kind: "MARKETING" | "AI_PROCESSING", granted: boolean) {
  return runAction(async () => {
    const { user } = await me();
    await db.consentRecord.create({ data: { userId: user.id, kind, granted, source: "app_profile" } });
    revalidatePath("/app/profile");
  }, "ההעדפה נשמרה");
}

export async function requestDataDeletionAction(reason?: string) {
  return runAction(async () => {
    const { user } = await me();
    const open = await db.dataDeletionRequest.findFirst({ where: { userId: user.id, status: "PENDING" } });
    if (open) throw new UserError("כבר קיימת בקשה פתוחה");
    await db.dataDeletionRequest.create({ data: { userId: user.id, reason: reason?.slice(0, 500) } });
    await db.user.update({ where: { id: user.id }, data: { deletionRequestedAt: new Date() } });
    await notifyRole(["ADMIN", "FOUNDER"], { title: "בקשת מחיקת מידע", severity: "WARNING", href: "/dashboard/settings?tab=privacy", dedupeKey: `del:${user.id}` });
    await audit({ actorId: user.id, action: "privacy.deletion_requested", entity: "User", entityId: user.id });
  }, "הבקשה התקבלה ותטופל בהתאם למדיניות שמירת המידע");
}
