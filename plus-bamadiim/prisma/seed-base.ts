/**
 * Base catalog — safe for ALL environments (including production):
 * roles, permissions, departments, plans, courses, AI agents, integrations, commission rule,
 * sales scripts, objections. Contains no customers, no revenue, no personal data.
 */
import { PrismaClient, type RoleKey } from "@prisma/client";
import { PERMISSIONS, ROLE_LABELS, ROLE_PERMISSIONS } from "../src/lib/rbac";
import { AGENTS } from "../src/lib/ai/agents";

export const DEPARTMENTS = [
  ["management", "הנהלה"], ["sales", "מכירות"], ["marketing", "שיווק"], ["coaching", "ליווי כלכלי"],
  ["training", "הדרכה דיגיטלית"], ["support", "שירות לקוחות"], ["finance", "כספים"], ["tech", "טכנולוגיה"],
] as const;

export const PLANS = [
  { slug: "plus-savings", name: "פלוס בחיסכון", tagline: "לומדים לנהל כסף ולחסוך בחכמה", monthlyPrice: 149, accessTier: 1, sortOrder: 1,
    benefits: ["מלווה כלכלי אישי", "אפליקציית ניהול תקציב וחיסכון", "קורסי ניהול כסף ותקציב", "יעדי חיסכון עם מעקב", "צ'אט עם המלווה"] },
  { slug: "plus-income", name: "פלוס בהכנסה", tagline: "חיסכון + מיומנויות דיגיטליות להכנסה נוספת", monthlyPrice: 199, accessTier: 2, sortOrder: 2,
    benefits: ["כל מה שבפלוס בחיסכון", "קורסי מיומנויות דיגיטליות", "מדריך דיגיטלי", "תרגילים ומשוב על עבודות", "בניית תיק עבודות"] },
  { slug: "plus-premium", name: "פלוס פרימיום", tagline: "ליווי מלא ואישי ברמה הגבוהה ביותר", monthlyPrice: 279, accessTier: 3, sortOrder: 3,
    benefits: ["כל מה שבפלוס בהכנסה", "פגישות ליווי בתדירות גבוהה", "קורסים מתקדמים: אוטומציות ו-AI", "עבודת גמר עם משוב אישי", "עדיפות בשירות"] },
];

export const COURSES: { slug: string; title: string; description: string; tier: number; difficulty: "BEGINNER" | "INTERMEDIATE" | "ADVANCED"; permit: boolean }[] = [
  { slug: "money-basics", title: "ניהול כסף נכון", description: "היסודות: הכנסות, הוצאות, חשבון בנק, אשראי וריבית — בשפה פשוטה.", tier: 1, difficulty: "BEGINNER", permit: false },
  { slug: "budget-building", title: "בניית תקציב", description: "בונים תקציב חודשי אמיתי, מגדירים קטגוריות ועומדים בו.", tier: 1, difficulty: "BEGINNER", permit: false },
  { slug: "big-trip", title: "חיסכון לטיול הגדול", description: "מתכננים את הטיול שאחרי השחרור: יעד, לוח זמנים וחיסכון חודשי.", tier: 1, difficulty: "BEGINNER", permit: false },
  { slug: "video-editing", title: "עריכת סרטונים", description: "עריכה לרשתות חברתיות: חיתוך, כתוביות, קצב ומוזיקה.", tier: 2, difficulty: "BEGINNER", permit: true },
  { slug: "web-building", title: "בניית אתרים", description: "בונים אתר תדמית מקצועי בכלים ללא קוד ומבינים את היסודות.", tier: 2, difficulty: "INTERMEDIATE", permit: true },
  { slug: "graphic-design", title: "עיצוב גרפי", description: "עקרונות עיצוב, טיפוגרפיה, צבע ועבודה עם כלים מקצועיים.", tier: 2, difficulty: "BEGINNER", permit: true },
  { slug: "digital-marketing", title: "שיווק דיגיטלי", description: "קהלי יעד, תוכן אורגני, קמפיינים ממומנים ומדידה.", tier: 2, difficulty: "INTERMEDIATE", permit: true },
  { slug: "ai-tools", title: "שימוש בבינה מלאכותית", description: "כלי AI לעבודה יומיומית: כתיבה, עיצוב, מחקר ופרודוקטיביות.", tier: 2, difficulty: "BEGINNER", permit: false },
  { slug: "automations", title: "בניית אוטומציות", description: "חוסכים זמן עם אוטומציות: טפסים, גיליונות, התראות ותהליכים.", tier: 3, difficulty: "ADVANCED", permit: true },
  { slug: "sales", title: "מכירות", description: "מכירה הוגנת: הקשבה, הבנת צורך, הצגת ערך וסגירה בלי לחץ.", tier: 2, difficulty: "INTERMEDIATE", permit: true },
  { slug: "finding-clients", title: "מציאת לקוחות", description: "איך מוצאים לקוחות ראשונים לשירות דיגיטלי ובונים מוניטין.", tier: 3, difficulty: "INTERMEDIATE", permit: true },
  { slug: "portfolio", title: "בניית תיק עבודות", description: "בונים תיק עבודות שמציג את היכולות שלך בצורה מקצועית.", tier: 3, difficulty: "INTERMEDIATE", permit: false },
];

const CHAPTER_TITLES = ["מבוא והיכרות", "העקרונות המרכזיים", "תרגול ויישום"];
const LESSON_TITLES = ["למה זה חשוב", "הכלים שנשתמש בהם", "צעד אחר צעד", "טעויות נפוצות", "תרגיל מסכם", "סיכום ומה הלאה"];

export const OBJECTIONS = [
  { objection: "יקר לי", response: "מבין לגמרי — זה כסף שצריך לחשוב עליו. בוא נראה יחד כמה אתה מוציא היום על דברים שלא תכננת, ונבדוק אם המסלול הבסיסי מתאים יותר. אם זה לא מסתדר כרגע — זה בסדר גמור.", principle: "שקיפות במחיר והצעת חלופה זולה יותר, ללא לחץ" },
  { objection: "אין לי זמן", response: "בצבא הזמן באמת מוגבל. התוכן בנוי ביחידות של 10–15 דקות, ואפשר להתקדם בקצב שלך. נגדיר יחד זמינות כללית שמתאימה לך.", principle: "התאמה לזמינות אמיתית" },
  { objection: "אני צריך לחשוב על זה", response: "בהחלט, זו החלטה שלך. אשלח לך סיכום של מה שדיברנו ותוכל לחזור אליי מתי שנוח. יש שאלה ספציפית שעוזרת לך להחליט?", principle: "כבוד לזמן ההחלטה, ללא דדליין מלאכותי" },
  { objection: "אין לי אפשרות לעבוד כרגע", response: "חשוב לדעת: עבודה בתשלום במהלך השירות מחייבת היתר מתאים. בינתיים אפשר ללמוד ולבנות מיומנויות ותיק עבודות, ולהתחיל לעבוד כשזה מותר ומתאים.", principle: "מידע מדויק על היתר עבודה, בלי הבטחות הכנסה" },
  { objection: "אני רוצה להתייעץ", response: "מצוין שאתה מתייעץ. אשמח לשלוח חומר מסודר להורים או לחברים, ואם תרצו — לקבוע שיחה משותפת קצרה.", principle: "עידוד התייעצות" },
  { objection: "אני לא בטוח שזה מתאים לי", response: "בוא נבדוק יחד: מה המטרה שלך לשחרור? אם נראה שזה לא מתאים — אגיד לך בכנות. אפשר גם לבטל בכל עת בלי התחייבות.", principle: "כנות לגבי התאמה וביטול קל" },
];

export const INTEGRATIONS = [
  ["sandbox-payments", "סליקת Sandbox", "payments", "SANDBOX"], ["cardcom", "Cardcom", "payments", "NOT_CONNECTED"], ["tranzila", "Tranzila", "payments", "NOT_CONNECTED"],
  ["invoices", "ספק חשבוניות ישראלי", "finance", "NOT_CONNECTED"], ["telegram", "Telegram Bot (מנכ\"ל)", "messaging", "NOT_CONNECTED"],
  ["whatsapp", "WhatsApp Business", "messaging", "NOT_CONNECTED"], ["sms", "SMS", "messaging", "NOT_CONNECTED"], ["email", "מערכת אימייל (SMTP)", "messaging", "NOT_CONNECTED"],
  ["telephony", "מערכת טלפוניה", "sales", "NOT_CONNECTED"], ["instagram-leads", "Instagram Leads", "marketing", "NOT_CONNECTED"], ["facebook-leads", "Facebook Lead Ads", "marketing", "NOT_CONNECTED"],
  ["google-meet", "Google Meet", "meetings", "NOT_CONNECTED"], ["zoom", "Zoom", "meetings", "NOT_CONNECTED"],
  ["openai", "OpenAI", "ai", "NOT_CONNECTED"], ["anthropic", "Anthropic", "ai", "NOT_CONNECTED"], ["s3", "Object Storage (S3)", "infrastructure", "NOT_CONNECTED"], ["sentry", "Error Monitoring", "infrastructure", "NOT_CONNECTED"],
] as const;

export async function seedBase(db: PrismaClient) {
  for (const [key, meta] of Object.entries(PERMISSIONS)) {
    await db.permission.upsert({ where: { key }, create: { key, module: meta.module, description: meta.description }, update: { module: meta.module, description: meta.description } });
  }
  const perms = await db.permission.findMany();
  for (const [key, label] of Object.entries(ROLE_LABELS) as [RoleKey, string][]) {
    const role = await db.role.upsert({ where: { key }, create: { key, nameHe: label }, update: { nameHe: label } });
    await db.rolePermission.deleteMany({ where: { roleId: role.id } });
    await db.rolePermission.createMany({ data: ROLE_PERMISSIONS[key].map((p) => ({ roleId: role.id, permissionId: perms.find((x) => x.key === p)!.id })) });
  }
  for (const [key, nameHe] of DEPARTMENTS) await db.department.upsert({ where: { key }, create: { key, nameHe }, update: { nameHe } });

  const product = await db.product.upsert({ where: { key: "coaching-subscription" }, create: { key: "coaching-subscription", name: "מנוי ליווי פלוס במדים" }, update: {} });
  for (const p of PLANS) {
    await db.plan.upsert({ where: { slug: p.slug }, create: { ...p, productId: product.id, includesCoach: true }, update: { name: p.name, benefits: p.benefits, accessTier: p.accessTier, tagline: p.tagline } });
  }

  for (const [i, c] of COURSES.entries()) {
    const exists = await db.course.findUnique({ where: { slug: c.slug } });
    if (exists) continue;
    await db.course.create({
      data: {
        slug: c.slug, title: c.title, description: c.description, requiredTier: c.tier, difficulty: c.difficulty, showPermitNotice: c.permit, sortOrder: i, durationMin: 90 + i * 15,
        coverUrl: `/covers/${(i % 6) + 1}.svg`,
        chapters: {
          create: CHAPTER_TITLES.map((title, ci) => ({
            title, order: ci,
            lessons: { create: [0, 1].map((li) => ({ title: LESSON_TITLES[ci * 2 + li], order: li, durationSec: 420 + li * 180, content: `${c.title} — ${title}: ${LESSON_TITLES[ci * 2 + li]}. ${c.description} בשיעור זה נלמד את העקרונות המעשיים, נראה דוגמה ונסיים בתרגיל קצר. חומר הלימוד מאושר על ידי צוות ההדרכה.` })) },
          })),
        },
        quizzes: { create: { title: `מבחן מסכם — ${c.title}`, questions: [
          { q: `מה המטרה המרכזית של הקורס "${c.title}"?`, options: ["ללמוד מיומנות מעשית ולתרגל אותה", "לקבל הבטחה לרווח", "לדלג על תרגול"], answer: 0 },
          { q: "מה הדרך הטובה ביותר להתקדם?", options: ["לצפות בלי לתרגל", "ללמוד בקצב קבוע ולתרגל", "ללמוד הכל ביום אחד"], answer: 1 },
          { q: "לפני עבודה בתשלום במהלך השירות צריך:", options: ["כלום", "לבדוק את הצורך בהיתר מתאים", "רק לפתוח עוסק"], answer: 1 },
        ] } },
        assignments: { create: [{ title: "תרגיל מעשי", description: `ישמו את מה שלמדתם ב"${c.title}" והגישו תוצר קצר.` }, { title: "עבודת גמר", description: "פרויקט מסכם שמציג את כל מה שלמדתם בקורס.", isFinal: true }] },
      },
    });
  }

  for (const a of AGENTS) {
    await db.aIAgent.upsert({ where: { key: a.key }, create: { key: a.key, name: a.name, avatar: a.avatar, department: a.department, description: a.description, permissions: a.permissions, status: "IDLE" }, update: { name: a.name, description: a.description, permissions: a.permissions, department: a.department } });
  }
  for (const [key, name, category, status] of INTEGRATIONS) await db.integration.upsert({ where: { key }, create: { key, name, category, status }, update: { name, category } });

  if (!(await db.commissionRule.count())) {
    await db.commissionRule.create({ data: { name: "מודל עמלות בסיסי", fixedPerDeal: 50, percentOfFirstPayment: 10, tiers: [{ fromDeals: 10, percent: 12 }, { fromDeals: 20, percent: 15 }], targetBonusAmount: 500, monthlyDealTarget: 20, monthlySalesBonusThreshold: 5000, monthlySalesBonusAmount: 300, eligibilityDays: 14, clawbackOnRefund: true } });
  }
  if (!(await db.objection.count())) await db.objection.createMany({ data: OBJECTIONS });
  if (!(await db.salesScript.count())) {
    await db.salesScript.createMany({ data: [
      { title: "פתיחת שיחה", stage: "FIRST_CALL", body: "היי [שם], מדבר/ת [שם הנציג] מפלוס במדים. השארת פרטים בשאלון ההתאמה — יש לך 5 דקות? אשמח להבין מה המטרה שלך לקראת השחרור." },
      { title: "בירור צרכים", stage: "INTERESTED", body: "מה היית רוצה שיהיה לך ביום השחרור? כמה אתה מצליח לחסוך היום? איזה תחום דיגיטלי מעניין אותך?" },
      { title: "הצגת מסלול", stage: "HESITATING", body: "לפי מה שסיפרת, נראה שהמסלול [מסלול] מתאים כי [סיבה]. המחיר [מחיר] לחודש, אפשר לבטל בכל עת ישירות באפליקציה." },
      { title: "סגירה הוגנת", stage: "PAYMENT_LINK_SENT", body: "אם זה מתאים לך — אשלח קישור לעמוד תשלום מאובטח של חברת הסליקה. אם תרצה לחשוב — זה לגמרי בסדר." },
    ] });
  }
  await db.businessBudget.count().then(async (n) => {
    if (n) return;
    const start = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - 5, 1));
    const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 3, 1));
    await db.businessBudget.createMany({ data: [
      ["שיווק", "PAID_MARKETING", 15000], ["אתר ומערכות", "INFRASTRUCTURE", 4000], ["מיתוג", "OTHER", 1500], ["הפקת קורסים", "COURSES", 4000],
      ["הקמה חשבונאית והסכמים", "ACCOUNTING", 3000], ["תוכנות והוצאות שוטפות", "INFRASTRUCTURE", 4500], ["שירות וליווי לקוחות", "SALARIES", 9000], ["רזרבה", "RESERVE", 19000],
    ].map(([name, category, amount]) => ({ name: String(name), category: String(category), amount: Number(amount), periodStart: start, periodEnd: end })) });
  });
  // Future business coaching expense — INACTIVE until the CEO decides. Never auto-activated.
  if (!(await db.expense.count({ where: { category: "BUSINESS_COACHING", kind: "RECURRING_TEMPLATE" } }))) {
    await db.expense.create({ data: { category: "BUSINESS_COACHING", kind: "RECURRING_TEMPLATE", description: "ליווי עסקי — מתן ניסטור (חודשי)", vendor: "מתן ניסטור", amount: 3000, incurredAt: new Date(), isActive: false } });
  }
  for (const [key, value] of Object.entries({ vatRate: 0.18, corporateTaxRate: 0.23, initialCapital: 60000, businessCoachingTriggerProfit: 10000 })) {
    await db.businessSetting.upsert({ where: { key }, create: { key, value }, update: {} });
  }
}
