import type { PersonalCategory } from "@prisma/client";

export const EXPENSE_CATEGORIES: { key: PersonalCategory; label: string; emoji: string }[] = [
  { key: "FOOD", label: "אוכל", emoji: "🍔" }, { key: "ENTERTAINMENT", label: "בילויים", emoji: "🎉" }, { key: "TRANSPORT", label: "תחבורה", emoji: "🚌" },
  { key: "CLOTHING", label: "בגדים", emoji: "👕" }, { key: "SUBSCRIPTIONS", label: "מנויים", emoji: "📱" }, { key: "SHOPPING", label: "קניות", emoji: "🛍️" },
  { key: "STUDIES", label: "לימודים", emoji: "📚" }, { key: "TRAVEL", label: "טיולים", emoji: "✈️" }, { key: "OTHER", label: "אחרות", emoji: "📦" },
];
export const INCOME_CATEGORIES: { key: PersonalCategory; label: string; emoji: string }[] = [
  { key: "SALARY", label: "משכורת שירות", emoji: "💼" }, { key: "GIFT", label: "מתנה", emoji: "🎁" }, { key: "SIDE_INCOME", label: "הכנסה נוספת", emoji: "💡" }, { key: "OTHER", label: "אחר", emoji: "📦" },
];
export const CAT_LABEL = Object.fromEntries([...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES].map((c) => [c.key, c.label])) as Record<PersonalCategory, string>;
export const CAT_EMOJI = Object.fromEntries([...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES].map((c) => [c.key, c.emoji])) as Record<PersonalCategory, string>;

export const GOAL_TYPES = [
  { key: "TRIP", label: "טיול אחרי הצבא", emoji: "🌏" }, { key: "CAR", label: "רכב ראשון", emoji: "🚗" }, { key: "STUDIES", label: "לימודים", emoji: "🎓" },
  { key: "BUSINESS", label: "פתיחת עסק", emoji: "🚀" }, { key: "EMERGENCY", label: "קרן חירום", emoji: "🛟" }, { key: "PERSONAL", label: "מטרה אישית", emoji: "⭐" },
] as const;

export const ACHIEVEMENTS: Record<string, { label: string; emoji: string; description: string }> = {
  first_transaction: { label: "צעד ראשון", emoji: "👣", description: "רשמת את התנועה הראשונה" },
  first_goal: { label: "חולם בגדול", emoji: "🎯", description: "הגדרת יעד חיסכון" },
  goal_50: { label: "חצי דרך", emoji: "🌓", description: "הגעת ל-50% מיעד" },
  goal_100: { label: "יעד הושג", emoji: "🏆", description: "השלמת יעד חיסכון" },
  first_lesson: { label: "לומד", emoji: "📖", description: "השלמת שיעור ראשון" },
  course_done: { label: "בוגר", emoji: "🎓", description: "השלמת קורס" },
  onboarded: { label: "יצאנו לדרך", emoji: "🚀", description: "השלמת שאלון אפיון" },
};

export const DAILY_TIPS = [
  "לפני קנייה לא מתוכננת — חכו 24 שעות. אם עדיין רוצים, זה כנראה שווה.",
  "העבירו סכום קבוע לחיסכון ביום קבלת המשכורת, לפני שמתחילים להוציא.",
  "בדקו פעם בחודש את המנויים שלכם — בטלו את מה שלא בשימוש.",
  "יעד חיסכון עם תאריך ותמונה הוא יעד שקל יותר לעמוד בו.",
  "גם 50 ₪ בשבוע הם 2,600 ₪ בשנה.",
  "רשמו הוצאות קטנות — הן אלה שמצטברות בלי שמרגישים.",
  "לפני עבודה בתשלום במהלך השירות — בדקו את הצורך בהיתר מתאים.",
];
