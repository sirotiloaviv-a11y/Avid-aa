/**
 * DEMO data — synthetic only. All names, phones and emails are fictitious (example.test domain,
 * 050-000XXXX phones). Refuses to run in production. Credentials are generated randomly and
 * written to .demo-credentials.local.json (git-ignored), never printed into logs or committed.
 */
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import type { Prisma, PrismaClient, RoleKey, LeadStage, LeadSource, PersonalCategory, ExpenseCategory, TicketTopic, TicketStatus } from "@prisma/client";
import { generatePassword } from "../src/lib/crypto";

const FIRST = ["נועם", "יובל", "אורי", "איתי", "עומר", "דניאל", "רוני", "עידו", "אלון", "תומר", "יונתן", "אריאל", "שחר", "גיא", "בן", "רועי", "ליאור", "אייל", "נדב", "עמית", "מאיה", "נועה", "שירה", "תמר", "יעל", "רוני", "הילה", "ליה", "אגם", "עדי", "מיכל", "טל", "אביגיל", "שקד", "הדר", "נגה", "ענבל", "קרן", "סתיו", "רותם"];
const LAST = ["כהן", "לוי", "מזרחי", "פרץ", "ביטון", "דהן", "אברהם", "פרידמן", "אזולאי", "מלכה", "חדד", "גבאי", "שפירא", "קפלן", "אוחיון", "יוסף", "עמר", "בן דוד", "רוזן", "שושן", "חזן", "גולן", "ברק", "אלמוג", "נחום", "סויסה", "טל", "זכאי", "רז", "שגיא"];

function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = rng(20261218);
const pick = <T,>(a: readonly T[]) => a[Math.floor(rand() * a.length)];
const int = (min: number, max: number) => Math.floor(rand() * (max - min + 1)) + min;
const daysAgo = (d: number, h = int(8, 21)) => { const x = new Date(Date.now() - d * 86400000); x.setUTCHours(h - 2, int(0, 59), 0, 0); return x; };
const addMonths = (d: Date, n: number) => { const x = new Date(d); x.setUTCMonth(x.getUTCMonth() + n); return x; };
let phoneSeq = 1000;
const fakePhone = () => `050-000${String(phoneSeq++).padStart(4, "0")}`;
const avatar = (i: number) => `/avatars/${(i % 12) + 1}.svg`;

export async function seedDemo(db: PrismaClient) {
  if (process.env.APP_ENV === "production") throw new Error("Refusing to seed demo data in production (APP_ENV=production).");
  if (await db.customer.count()) {
    console.log("Demo data already present — run `npm run demo:reset` to rebuild.");
    return;
  }
  const roles = Object.fromEntries((await db.role.findMany()).map((r) => [r.key, r.id])) as Record<RoleKey, string>;
  const depts = Object.fromEntries((await db.department.findMany()).map((d) => [d.key, d.id]));
  const plans = await db.plan.findMany({ orderBy: { sortOrder: "asc" } });
  const credentials: { role: string; name: string; email: string; password: string }[] = [];

  async function staff(role: RoleKey, first: string, last: string, email: string, dept: string, title: string, salary: number, extra: Partial<{ managerId: string; commissionModel: "FIXED" | "PERCENT" | "TIERED" | "NONE"; maxClients: number }> = {}, i = 0) {
    const password = generatePassword(14);
    credentials.push({ role, name: `${first} ${last}`, email, password });
    const user = await db.user.create({ data: { email, firstName: first, lastName: last, phone: fakePhone(), roleId: roles[role], passwordHash: await bcrypt.hash(password, 10), avatarUrl: avatar(i) } });
    const emp = await db.employee.create({ data: { userId: user.id, departmentId: depts[dept], title, startDate: daysAgo(190 - i * 3), baseSalary: salary, commissionModel: extra.commissionModel ?? "NONE", managerId: extra.managerId, maxClients: extra.maxClients ?? 40 } });
    return { user, emp };
  }

  // ── Staff (fictitious) ──
  const ceo = await staff("FOUNDER", "אביב", "סנאנס", "ceo@demo.plus-bamadiim.test", "management", "מייסד ומנכ\"ל", 0, {}, 0);
  const admin = await staff("ADMIN", "עדי", "מנהלת", "admin@demo.plus-bamadiim.test", "tech", "מנהלת מערכת", 4000, { managerId: ceo.emp.id }, 1);
  const salesMgr = await staff("SALES_MANAGER", "רון", "אלמוג", "sales.manager@demo.plus-bamadiim.test", "sales", "מנהל מכירות", 6000, { managerId: ceo.emp.id, commissionModel: "TIERED" }, 2);
  const reps = [
    await staff("SALES_REP", "שחר", "גולן", "rep1@demo.plus-bamadiim.test", "sales", "נציג מכירות", 2500, { managerId: salesMgr.emp.id, commissionModel: "TIERED" }, 3),
    await staff("SALES_REP", "הילה", "ברק", "rep2@demo.plus-bamadiim.test", "sales", "נציגת מכירות", 2500, { managerId: salesMgr.emp.id, commissionModel: "TIERED" }, 4),
    await staff("SALES_REP", "עמית", "רז", "rep3@demo.plus-bamadiim.test", "sales", "נציג מכירות", 2500, { managerId: salesMgr.emp.id, commissionModel: "TIERED" }, 5),
  ];
  const coaches = [
    await staff("FINANCIAL_COACH", "מיכל", "שגיא", "coach1@demo.plus-bamadiim.test", "coaching", "מלווה כלכלית", 5000, { managerId: ceo.emp.id, maxClients: 110 }, 6),
    await staff("FINANCIAL_COACH", "יונתן", "נחום", "coach2@demo.plus-bamadiim.test", "coaching", "מלווה כלכלי", 5000, { managerId: ceo.emp.id, maxClients: 110 }, 7),
  ];
  const mentors = [
    await staff("DIGITAL_MENTOR", "תמר", "קפלן", "mentor1@demo.plus-bamadiim.test", "training", "מדריכה דיגיטלית", 4000, { managerId: ceo.emp.id, maxClients: 100 }, 8),
    await staff("DIGITAL_MENTOR", "אורי", "שפירא", "mentor2@demo.plus-bamadiim.test", "training", "מדריך דיגיטלי", 4000, { managerId: ceo.emp.id, maxClients: 100 }, 9),
  ];
  const support = await staff("SUPPORT", "ליה", "זכאי", "support@demo.plus-bamadiim.test", "support", "נציגת שירות", 3500, { managerId: ceo.emp.id }, 10);
  const marketing = await staff("MARKETING_MANAGER", "מאיה", "רוזן", "marketing@demo.plus-bamadiim.test", "marketing", "מנהלת שיווק", 4500, { managerId: ceo.emp.id }, 11);
  const finance = await staff("FINANCE_MANAGER", "דניאל", "חזן", "finance@demo.plus-bamadiim.test", "finance", "מנהל כספים (חלקי)", 3000, { managerId: ceo.emp.id }, 12);
  void admin; void finance;

  // Coach availability Sun–Thu 10:00–19:00 Israel time
  for (const c of [...coaches, ...mentors]) await db.coachAvailability.createMany({ data: [0, 1, 2, 3, 4].map((weekday) => ({ coachId: c.emp.id, weekday, startMin: 600, endMin: 1140 })) });

  // ── Campaigns ──
  const sources: LeadSource[] = ["INSTAGRAM", "TIKTOK", "FACEBOOK", "GOOGLE_ADS", "YOUTUBE"];
  const campaigns = [];
  for (const [i, s] of sources.entries()) {
    campaigns.push(await db.marketingCampaign.create({ data: { name: `${s === "TIKTOK" ? "טיקטוק" : s === "INSTAGRAM" ? "אינסטגרם" : s === "FACEBOOK" ? "פייסבוק" : s === "GOOGLE_ADS" ? "גוגל" : "יוטיוב"} — חיילים בשירות`, source: s, budget: [6000, 7000, 4000, 5000, 3000][i], utmCampaign: `demo-${s.toLowerCase()}`, startsAt: daysAgo(175), impressions: int(40000, 160000), clicks: int(1500, 6000) } }));
  }

  // ── Customers with full payment history ──
  const customerRole = roles.CUSTOMER;
  const demoCustomerPassword = generatePassword(14);
  const N = 200;
  const leadsData: Prisma.LeadCreateManyInput[] = [];
  const dealsData: Prisma.DealCreateManyInput[] = [];
  const subsData: Prisma.SubscriptionCreateManyInput[] = [];
  const paymentsData: Prisma.PaymentCreateManyInput[] = [];
  const commissionsData: Prisma.SalesCommissionCreateManyInput[] = [];
  const assignData: Prisma.CoachAssignmentCreateManyInput[] = [];
  const txData: Prisma.PersonalTransactionCreateManyInput[] = [];
  const goalsData: Prisma.SavingGoalCreateManyInput[] = [];
  const customers: { id: string; userId: string; joined: Date; planTier: number; active: boolean; coachUserId: string; coachId: string; first: string }[] = [];
  let invoiceSeq = 1;
  const invoicesData: Prisma.InvoiceCreateManyInput[] = [];
  const pwHash = await bcrypt.hash(demoCustomerPassword, 10);
  const randomHash = await bcrypt.hash(generatePassword(24), 10);

  for (let i = 0; i < N; i++) {
    // Growth curve: more customers joined recently
    const joinedDaysAgo = Math.floor(178 * Math.pow(rand(), 1.6));
    const joined = daysAgo(joinedDaysAgo);
    const first = pick(FIRST), last = pick(LAST);
    const email = i === 0 ? "customer@demo.plus-bamadiim.test" : `customer${i}@demo.plus-bamadiim.test`;
    const userId = randomUUID(), customerId = randomUUID();
    await db.user.create({ data: { id: userId, email, firstName: i === 0 ? "נועם" : first, lastName: i === 0 ? "לוי" : last, phone: fakePhone(), roleId: customerRole, passwordHash: i === 0 ? pwHash : randomHash, avatarUrl: avatar(i + 3), createdAt: joined } });
    const plan = plans[rand() < 0.35 ? 0 : rand() < 0.7 ? 1 : 2];
    const source = pick<LeadSource>(["INSTAGRAM", "TIKTOK", "FACEBOOK", "GOOGLE_ADS", "YOUTUBE", "ORGANIC", "REFERRAL", "QUIZ"]);
    const campaign = campaigns.find((c) => c.source === source);
    const rep = pick(reps);
    const lastActive = daysAgo(rand() < 0.2 ? int(15, 40) : int(0, 6));
    await db.customer.create({ data: { id: customerId, userId, joinedAt: joined, onboardedAt: new Date(joined.getTime() + 86400000), interests: [pick(["עריכת וידאו", "עיצוב", "שיווק", "AI", "אתרים"])], desiredSkill: pick(["עריכת סרטונים", "עיצוב גרפי", "שיווק דיגיטלי", "בניית אתרים"]), weeklyLearningHours: int(2, 8), lastActiveAt: i === 0 ? new Date() : lastActive, churnScore: 0,
      profile: { goals: ["טיול אחרי הצבא", "חיסכון לרכב"], monthlyIncome: int(2500, 4500), fixedExpenses: int(300, 900), variableExpenses: int(600, 1600), existingSavings: int(0, 15000), savingTarget: int(15000, 40000) } } });
    const leadId = randomUUID(), dealId = randomUUID(), subId = randomUUID();
    leadsData.push({ id: leadId, firstName: i === 0 ? "נועם" : first, lastName: i === 0 ? "לוי" : last, phone: fakePhone(), email, source, stage: "WON", requestedPlanId: plan.id, ownerId: rep.emp.id, marketingConsent: rand() < 0.7, campaignId: campaign?.id, utmSource: campaign ? source.toLowerCase() : null, utmCampaign: campaign?.utmCampaign, customerId, createdAt: new Date(joined.getTime() - int(1, 6) * 86400000) });
    dealsData.push({ id: dealId, leadId, repId: rep.emp.id, planId: plan.id, customerId, amount: plan.monthlyPrice, status: "WON", closedAt: joined, createdAt: joined });

    // churn ~7%/month
    let canceledAt: Date | null = null;
    const monthsActive = Math.floor(joinedDaysAgo / 30.4);
    for (let m = 1; m <= monthsActive; m++) if (!canceledAt && rand() < 0.07 && i !== 0) canceledAt = addMonths(joined, m);
    const periodsPaid = canceledAt ? Math.round((canceledAt.getTime() - joined.getTime()) / (30.4 * 86400000)) : monthsActive + 1;
    const lastPeriodStart = addMonths(joined, periodsPaid - 1);
    const pastDue = !canceledAt && i % 41 === 7;
    subsData.push({ id: subId, customerId, planId: plan.id, status: canceledAt ? (addMonths(lastPeriodStart, 1) < new Date() ? "EXPIRED" : "CANCELED") : pastDue ? "PAST_DUE" : "ACTIVE", priceAtSignup: plan.monthlyPrice, startedAt: joined, currentPeriodStart: lastPeriodStart, currentPeriodEnd: addMonths(lastPeriodStart, 1), nextBillingAt: canceledAt ? null : addMonths(lastPeriodStart, 1), canceledAt, cancelAtPeriodEnd: !!canceledAt, cancelReason: canceledAt ? pick(["עומס בשירות", "המחיר", "השגתי את היעד", "אין לי זמן כרגע"]) : null, providerToken: `sbx_tok_${i}`, failedAttempts: pastDue ? 1 : 0 });

    for (let m = 0; m < periodsPaid; m++) {
      const pid = randomUUID();
      const paidAt = addMonths(joined, m);
      if (paidAt > new Date()) break;
      const ref = `PB-DEMO-${i}-${m}`;
      const refunded = m === 0 && i % 53 === 11;
      paymentsData.push({ id: pid, customerId, subscriptionId: subId, dealId: m === 0 ? dealId : null, provider: "sandbox", providerRef: `sbx_${ref}`, reference: ref, amount: plan.monthlyPrice, vatAmount: Math.round((Number(plan.monthlyPrice) - Number(plan.monthlyPrice) / 1.18) * 100) / 100, status: refunded ? "REFUNDED" : "SUCCEEDED", paidAt, createdAt: paidAt });
      invoicesData.push({ paymentId: pid, customerId, number: `SBX-${String(invoiceSeq++).padStart(6, "0")}`, amount: plan.monthlyPrice, vatAmount: Math.round((Number(plan.monthlyPrice) - Number(plan.monthlyPrice) / 1.18) * 100) / 100, issuedAt: paidAt });
      if (m === 0) {
        const net = Number(plan.monthlyPrice) / 1.18;
        const eligibleAt = new Date(paidAt.getTime() + 14 * 86400000);
        commissionsData.push({ repId: rep.emp.id, dealId, paymentId: pid, amount: Math.round((50 + net * 0.1) * 100) / 100, status: refunded ? "CLAWED_BACK" : eligibleAt < new Date() ? (paidAt < daysAgo(40) ? "PAID" : "APPROVED") : "PENDING", eligibleAt, paidAt: paidAt < daysAgo(40) && !refunded ? addMonths(paidAt, 1) : null });
      }
    }
    if (pastDue) paymentsData.push({ id: randomUUID(), customerId, subscriptionId: subId, provider: "sandbox", reference: `PB-DEMO-${i}-fail`, amount: plan.monthlyPrice, status: "FAILED", failureReason: "card_declined (sandbox)", createdAt: daysAgo(2) });

    const coach = coaches[i % 2];
    assignData.push({ customerId, coachId: coach.emp.id, kind: "FINANCIAL", active: !canceledAt, startedAt: joined, endedAt: canceledAt });
    if (plan.accessTier >= 2) assignData.push({ customerId, coachId: mentors[i % 2].emp.id, kind: "DIGITAL", active: !canceledAt, startedAt: joined, endedAt: canceledAt });
    customers.push({ id: customerId, userId, joined, planTier: plan.accessTier, active: !canceledAt, coachUserId: coach.user.id, coachId: coach.emp.id, first: i === 0 ? "נועם" : first });

    // Personal finance: last 3 months of synthetic transactions
    for (let d = 0; d < 90; d += int(1, 4)) {
      const cat = pick<PersonalCategory>(["FOOD", "FOOD", "ENTERTAINMENT", "TRANSPORT", "CLOTHING", "SUBSCRIPTIONS", "SHOPPING", "STUDIES", "TRAVEL", "OTHER"]);
      txData.push({ customerId, type: "EXPENSE", category: cat, amount: int(15, cat === "CLOTHING" || cat === "TRAVEL" ? 350 : 120), description: null, occurredAt: daysAgo(d) });
    }
    for (let m = 0; m < 3; m++) txData.push({ customerId, type: "INCOME", category: "SALARY", amount: int(2600, 4200), description: "משכורת שירות", occurredAt: daysAgo(m * 30 + 10), isRecurring: true });
    const target = int(12, 40) * 1000;
    goalsData.push({ customerId, type: "TRIP", name: "הטיול הגדול אחרי הצבא", target, current: Math.round(target * rand() * 0.95), targetDate: addMonths(new Date(), int(6, 20)) });
    if (rand() < 0.4) goalsData.push({ customerId, type: "CAR", name: "רכב ראשון", target: 35000, current: int(1000, 12000), targetDate: addMonths(new Date(), int(14, 30)) });
  }
  await db.lead.createMany({ data: leadsData });
  await db.deal.createMany({ data: dealsData });
  await db.subscription.createMany({ data: subsData });
  await db.payment.createMany({ data: paymentsData });
  await db.invoice.createMany({ data: invoicesData });
  await db.salesCommission.createMany({ data: commissionsData });
  await db.coachAssignment.createMany({ data: assignData });
  await db.personalTransaction.createMany({ data: txData });
  await db.savingGoal.createMany({ data: goalsData });
  // Refund rows for refunded payments
  const refunded = await db.payment.findMany({ where: { status: "REFUNDED" } });
  for (const p of refunded) {
    await db.refund.create({ data: { paymentId: p.id, amount: p.amount, reason: "ביטול בתוך 14 יום", status: "PROCESSED", requestedBy: support.user.id, approvedBy: ceo.user.id, processedAt: new Date((p.paidAt ?? new Date()).getTime() + 5 * 86400000) } });
    if (p.dealId) await db.deal.update({ where: { id: p.dealId }, data: { status: "REFUNDED" } });
  }
  await db.personalBudget.createMany({ data: customers.slice(0, 50).flatMap((c) => (["FOOD", "ENTERTAINMENT", "TRANSPORT", "SHOPPING"] as PersonalCategory[]).map((category, k) => ({ customerId: c.id, category, monthly: [800, 400, 250, 300][k] }))) });

  // Enrollments + lesson progress
  const courses = await db.course.findMany({ include: { chapters: { include: { lessons: true } } } });
  const progressData: Prisma.LessonProgressCreateManyInput[] = [];
  const enrollData: Prisma.EnrollmentCreateManyInput[] = [];
  for (const c of customers.filter((x) => x.active)) {
    for (const course of courses.filter((co) => co.requiredTier <= c.planTier)) {
      const lessons = course.chapters.sort((a, b) => a.order - b.order).flatMap((ch) => ch.lessons.sort((a, b) => a.order - b.order));
      const done = Math.floor(lessons.length * Math.pow(rand(), 1.3));
      enrollData.push({ customerId: c.id, courseId: course.id, enrolledAt: c.joined, completedAt: done === lessons.length ? daysAgo(int(1, 30)) : null, certificateNo: done === lessons.length ? `PB-CERT-${randomUUID().slice(0, 8).toUpperCase()}` : null, lastLessonId: lessons[Math.min(done, lessons.length - 1)]?.id });
      for (let k = 0; k < done; k++) progressData.push({ lessonId: lessons[k].id, customerId: c.id, positionSec: lessons[k].durationSec, completedAt: daysAgo(int(0, 60)) });
    }
  }
  await db.enrollment.createMany({ data: enrollData });
  await db.lessonProgress.createMany({ data: progressData });

  // ── Open pipeline leads (to reach 350 total) ──
  const openStages: LeadStage[] = ["NEW", "NEW", "PENDING", "NO_ANSWER", "FIRST_CALL", "INTERESTED", "HESITATING", "FOLLOW_UP", "PAYMENT_LINK_SENT", "NOT_RELEVANT", "LOST"];
  const openLeads: Prisma.LeadCreateManyInput[] = [];
  for (let i = 0; i < 150; i++) {
    const source = pick<LeadSource>(["INSTAGRAM", "TIKTOK", "FACEBOOK", "GOOGLE_ADS", "YOUTUBE", "ORGANIC", "REFERRAL", "QUIZ", "LANDING_PAGE"]);
    const campaign = campaigns.find((c) => c.source === source);
    const stage = pick(openStages);
    openLeads.push({ id: randomUUID(), firstName: pick(FIRST), lastName: pick(LAST), phone: fakePhone(), email: `lead${i}@demo.plus-bamadiim.test`, source, stage, requestedPlanId: pick(plans).id, ownerId: stage === "NEW" && rand() < 0.4 ? null : pick(reps).emp.id, goals: pick(["לחסוך לטיול", "ללמוד עריכת וידאו", "לנהל תקציב", "להתחיל לבנות תיק עבודות"]), marketingConsent: rand() < 0.6, campaignId: campaign?.id, utmCampaign: campaign?.utmCampaign, nextFollowUpAt: ["FOLLOW_UP", "HESITATING", "INTERESTED"].includes(stage) ? daysAgo(int(-5, 3)) : null, budget: int(100, 300), createdAt: daysAgo(int(0, 60)), stageOrder: i });
  }
  await db.lead.createMany({ data: openLeads });
  const allLeads = await db.lead.findMany({ select: { id: true, ownerId: true, createdAt: true, stage: true } });
  const actData: Prisma.LeadActivityCreateManyInput[] = [];
  const callData: Prisma.SalesCallCreateManyInput[] = [];
  for (const l of allLeads) {
    actData.push({ leadId: l.id, type: "SYSTEM", content: "ליד נוצר מטופס באתר", createdAt: l.createdAt });
    if (l.ownerId && l.stage !== "NEW") {
      actData.push({ leadId: l.id, type: "NOTE", content: pick(["שיחה טובה, מתעניין במסלול הכנסה", "ביקש לחזור אחרי סופ\"ש", "מתלבט בין המסלולים", "רוצה להתייעץ עם ההורים"]), actorId: null, createdAt: new Date(l.createdAt.getTime() + 86400000) });
      callData.push({ leadId: l.id, repId: l.ownerId, startedAt: new Date(l.createdAt.getTime() + 3600000 * int(2, 30)), durationSec: int(60, 900), outcome: pick(["COMPLETED", "COMPLETED", "NO_ANSWER", "BUSY"]), recordingConsent: rand() < 0.5 });
    }
  }
  await db.leadActivity.createMany({ data: actData });
  await db.salesCall.createMany({ data: callData });

  // ── Company expenses (actuals, 6 months) ──
  const expData: Prisma.ExpenseCreateManyInput[] = [];
  for (let m = 5; m >= 0; m--) {
    const base = new Date(); base.setUTCDate(3); base.setUTCMonth(base.getUTCMonth() - m);
    if (base > new Date()) continue;
    const line = (category: ExpenseCategory, description: string, amount: number, extra: object = {}) => expData.push({ category, description, amount, vatAmount: Math.round((amount - amount / 1.18) * 100) / 100, incurredAt: new Date(base.getTime() + int(0, 20) * 86400000 > Date.now() ? base.getTime() : base.getTime() + int(0, 20) * 86400000), ...extra });
    for (const c of campaigns) line("PAID_MARKETING", `קמפיין ${c.name}`, int(700, 1300), { campaignId: c.id });
    line("SALARIES", "שכר צוות (משרות חלקיות ופרילנס)", 9000 + (5 - m) * 900);
    line("INFRASTRUCTURE", "שרתים, דומיין ותוכנות", int(600, 900));
    line("AI", "שימוש בשירותי AI", int(150, 400));
    line("ACCOUNTING", "הנהלת חשבונות", 900);
    line("SUPPLIERS", "ספקי תוכן ועיצוב", int(400, 1200), { isDirectCost: true });
    if (m === 5) { line("LEGAL", "הסכמים ותנאי שימוש", 3000); line("OTHER", "מיתוג ולוגו", 1500); line("COURSES", "הפקת קורסים", 4000); line("VIDEO_PRODUCTION", "צילום סרטוני פתיחה", 2500); }
    if (m === 2) line("FREELANCERS", "עורך וידאו פרילנס", 1800);
  }
  await db.expense.createMany({ data: expData });

  // ── Meetings, tasks, tickets, conversations ──
  const meetingData: Prisma.MeetingCreateManyInput[] = [];
  const usedSlots = new Set<string>();
  const taskData: Prisma.TaskCreateManyInput[] = [];
  for (const [k, c] of customers.filter((x) => x.active).entries()) {
    for (let j = 0; j < 3; j++) {
      const offset = j === 2 ? -int(0, 10) : int(5, 60);
      // Business days only (Sun–Thu), on the hour, never overlapping for the same coach.
      const start = daysAgo(offset, 10 + ((k + j) % 8));
      start.setUTCMinutes(0, 0, 0);
      const dir = offset > 0 ? -1 : 1;
      for (let guard = 0; guard < 60; guard++) {
        const wd = new Date(start.getTime() + 3 * 3600000).getUTCDay();
        const slot = `${c.coachId}:${start.toISOString()}`;
        if (wd !== 5 && wd !== 6 && !usedSlots.has(slot)) { usedSlots.add(slot); break; }
        if (wd === 5 || wd === 6) start.setUTCDate(start.getUTCDate() + dir);
        else start.setUTCHours(start.getUTCHours() + 1 > 16 ? 7 : start.getUTCHours() + 1);
        if (start.getUTCHours() === 7) start.setUTCDate(start.getUTCDate() + dir);
      }
      meetingData.push({ coachId: c.coachId, customerId: c.id, startsAt: start, endsAt: new Date(start.getTime() + 45 * 60000), status: offset > 0 ? "COMPLETED" : "SCHEDULED", videoUrl: "https://meet.example.test/demo-room", summary: offset > 0 ? "עברנו על התקציב החודשי ועדכנו את יעד החיסכון." : null });
    }
    taskData.push({ title: "לעדכן הוצאות השבוע באפליקציה", assigneeId: c.userId, creatorId: c.coachUserId, customerId: c.id, status: rand() < 0.6 ? "DONE" : "TODO", dueAt: daysAgo(-int(0, 5)), completedAt: rand() < 0.6 ? daysAgo(int(1, 5)) : null });
    taskData.push({ title: "לצפות בשיעור הבא בקורס", assigneeId: c.userId, creatorId: c.coachUserId, customerId: c.id, status: "TODO", dueAt: daysAgo(-int(1, 7)) });
  }
  await db.meeting.createMany({ data: meetingData });
  for (const t of [["להכין דוח רבעוני למשקיעים פוטנציאליים", ceo.user.id, -1], ["לאשר תסריטים לסרטוני טיקטוק", ceo.user.id, -1], ["פגישה עם רו\"ח", ceo.user.id, 2], ["פולואפ ללידים חמים", reps[0].user.id, -1], ["להעלות שיעור חדש לקורס עריכה", mentors[0].user.id, 1], ["לבדוק פניות דחופות", support.user.id, 0]] as const) {
    taskData.push({ title: t[0], assigneeId: t[1], creatorId: ceo.user.id, team: "STAFF", dueAt: daysAgo(-t[2]), status: "TODO" });
  }
  await db.task.createMany({ data: taskData });

  const topics: TicketTopic[] = ["PAYMENT", "SUBSCRIPTION", "COURSE", "TECHNICAL", "COACH", "CANCELLATION", "REFUND", "GENERAL"];
  const statuses: TicketStatus[] = ["NEW", "IN_PROGRESS", "WAITING_CUSTOMER", "ESCALATED", "RESOLVED", "CLOSED", "CLOSED", "RESOLVED"];
  for (let i = 0; i < 60; i++) {
    const c = pick(customers);
    const status = pick(statuses);
    const created = daysAgo(int(0, 90));
    await db.supportTicket.create({ data: { customerId: c.id, assigneeId: status === "NEW" ? null : support.emp.id, topic: pick(topics), subject: pick(["לא מצליח לצפות בשיעור", "שאלה על החיוב החודשי", "רוצה להחליף מלווה", "איך מבטלים מנוי?", "בקשה להקפאה", "האפליקציה לא נטענת"]), body: "פנייה לדוגמה (נתונים סינתטיים).", status, urgent: rand() < 0.12, createdAt: created, firstResponseAt: status === "NEW" ? null : new Date(created.getTime() + int(10, 300) * 60000), resolvedAt: ["RESOLVED", "CLOSED"].includes(status) ? new Date(created.getTime() + int(2, 48) * 3600000) : null, satisfaction: ["RESOLVED", "CLOSED"].includes(status) && rand() < 0.7 ? int(3, 5) : null } });
  }

  for (const c of customers.slice(0, 40)) {
    await db.conversation.create({ data: { title: "המלווה שלי", members: { create: [{ userId: c.userId, lastReadAt: new Date() }, { userId: c.coachUserId, lastReadAt: daysAgo(1) }] }, messages: { create: [
      { senderId: c.coachUserId, body: `היי ${c.first}, איך הולך עם התקציב השבוע?`, createdAt: daysAgo(3) },
      { senderId: c.userId, body: "הולך טוב! חסכתי 300 ₪ החודש 💪", createdAt: daysAgo(2) },
      { senderId: c.coachUserId, body: "מעולה! בוא נעדכן את יעד החיסכון בפגישה הבאה.", createdAt: daysAgo(1) },
    ] } } });
  }

  // ── Marketing content calendar ──
  for (let i = 0; i < 18; i++) {
    await db.contentItem.create({ data: { title: pick(["3 טעויות כסף של חיילים", "כמה באמת עולה טיול אחרי צבא", "מתחילים לחסוך עם 100 ₪", "יום בחיים של חייל שלומד עריכה", "מה זה תקציב ולמה זה לא משעמם"]), idea: "רעיון לתוכן קצר לרשתות", platform: pick<LeadSource>(["INSTAGRAM", "TIKTOK", "YOUTUBE", "FACEBOOK"]), ownerId: marketing.emp.id, status: pick(["IDEA", "SCRIPTING", "FILMING", "EDITING", "PENDING_APPROVAL", "PUBLISHED", "PUBLISHED"] as const), publishDate: daysAgo(int(-20, 40)), shootDate: daysAgo(int(-10, 45)), views: int(0, 40000), comments: int(0, 400), leadsCount: int(0, 25) } });
  }

  // ── Goals, activity feed, AI history ──
  const now = new Date();
  await db.goal.createMany({ data: [
    { metric: "REVENUE", period: "MONTHLY", target: 40000, startsAt: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)) },
    { metric: "SUBSCRIBERS", period: "MONTHLY", target: 180, startsAt: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)) },
    { metric: "LEADS", period: "MONTHLY", target: 120, startsAt: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)) },
    { metric: "DEALS", period: "MONTHLY", target: 40, startsAt: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)) },
    { metric: "CONVERSION", period: "MONTHLY", target: 20, startsAt: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)) },
    { metric: "PROFIT", period: "MONTHLY", target: 8000, startsAt: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)) },
    { metric: "REVENUE", period: "DAILY", target: 1500, startsAt: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())) },
    { metric: "REVENUE", period: "YEARLY", target: 400000, startsAt: new Date(Date.UTC(now.getUTCFullYear(), 0, 1)) },
  ] });
  await db.activityEvent.createMany({ data: [
    { type: "customer.joined", message: "לקוח חדש הצטרף למסלול פלוס בהכנסה", severity: "SUCCESS", createdAt: daysAgo(0, 9) },
    { type: "payment.failed", message: "תשלום נכשל — נשלחה תזכורת לעדכון אמצעי תשלום", severity: "WARNING", createdAt: daysAgo(0, 10) },
    { type: "meeting.booked", message: "לקוח קבע פגישת ליווי ליום חמישי", severity: "INFO", createdAt: daysAgo(0, 11) },
    { type: "task.done", message: "מיכל שגיא השלימה 6 משימות ליווי", severity: "INFO", createdAt: daysAgo(0, 12) },
    { type: "subscription.canceled", message: "מנוי בוטל (סיבה: עומס בשירות)", severity: "WARNING", createdAt: daysAgo(1, 15) },
  ] });

  // Churn scores
  for (const c of customers) {
    const cu = await db.customer.findUniqueOrThrow({ where: { id: c.id }, select: { lastActiveAt: true } });
    const inactive = cu.lastActiveAt ? Math.floor((Date.now() - cu.lastActiveAt.getTime()) / 86400000) : 30;
    await db.customer.update({ where: { id: c.id }, data: { churnScore: Math.min(100, inactive * 2 + (c.active ? 0 : 40) + int(0, 15)) } });
  }

  // ── Credentials: local file only ──
  credentials.push({ role: "CUSTOMER", name: "נועם לוי (לקוח לדוגמה)", email: "customer@demo.plus-bamadiim.test", password: demoCustomerPassword });
  const file = path.join(process.cwd(), ".demo-credentials.local.json");
  fs.writeFileSync(file, JSON.stringify({ warning: "פרטי התחברות זמניים לסביבת הדגמה בלבד. אין להעלות ל-git. מתחדשים בכל איפוס דמו.", generatedAt: new Date().toISOString(), users: credentials }, null, 2), { mode: 0o600 });
  console.log(`✔ Demo data seeded. Temporary credentials written to ${file}`);
}
