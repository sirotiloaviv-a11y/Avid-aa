export const EXPENSE_CATEGORY_LABEL: Record<string, string> = {
  PAID_MARKETING: "שיווק ממומן", VIDEO_PRODUCTION: "הפקת סרטונים", SALARIES: "משכורות", COMMISSIONS: "עמלות", ACCOUNTING: "הנהלת חשבונות",
  SUPPLIERS: "ספקים", COURSES: "קורסים", FREELANCERS: "פרילנסרים", INFRASTRUCTURE: "תוכנות ותשתיות", AI: "AI", BUSINESS_COACHING: "ליווי עסקי",
  LEGAL: "עורך דין", RENT: "שכירות", OTHER: "אחר", RESERVE: "רזרבה",
};
export const EXPENSE_CATEGORIES = Object.keys(EXPENSE_CATEGORY_LABEL).filter((k) => k !== "RESERVE");
