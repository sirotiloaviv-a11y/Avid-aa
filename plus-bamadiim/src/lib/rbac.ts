import type { RoleKey } from "@prisma/client";

/**
 * Permission catalog. Every server action / API route checks one of these keys.
 * Role defaults below; per-user overrides (allow / deny) are stored in UserPermissionOverride.
 */
export const PERMISSIONS = {
  // Company / CEO
  "company.dashboard": { module: "ניהול", description: "צפייה בדשבורד המנכ\"ל ונתונים עסקיים" },
  "company.goals.manage": { module: "ניהול", description: "הגדרת יעדים" },
  "company.settings": { module: "ניהול", description: "הגדרות מערכת ואינטגרציות" },
  "company.simulator": { module: "ניהול", description: "סימולטור עסקי ותחזיות" },
  "company.audit": { module: "ניהול", description: "צפייה ב-Audit Log" },
  // Users & permissions
  "users.manage": { module: "משתמשים", description: "ניהול משתמשים והרשאות" },
  // CRM
  "crm.leads.read.own": { module: "CRM", description: "צפייה בלידים שהוקצו אליי" },
  "crm.leads.read.all": { module: "CRM", description: "צפייה בכל הלידים" },
  "crm.leads.write": { module: "CRM", description: "עריכת לידים, הערות וסטטוסים" },
  "crm.leads.assign": { module: "CRM", description: "העברת לידים בין עובדים" },
  "crm.leads.import": { module: "CRM", description: "ייבוא / ייצוא / מיזוג לידים" },
  "crm.payment_link.send": { module: "CRM", description: "שליחת קישור תשלום" },
  // Commissions
  "commissions.read.own": { module: "עמלות", description: "צפייה בעמלות האישיות" },
  "commissions.read.all": { module: "עמלות", description: "צפייה בכל העמלות" },
  "commissions.manage": { module: "עמלות", description: "הגדרת מודל עמלות ואישור תשלום" },
  // Coaching
  "coaching.clients.read.own": { module: "ליווי", description: "צפייה בלקוחות שהוקצו אליי" },
  "coaching.clients.read.all": { module: "ליווי", description: "צפייה בכל לקוחות הליווי" },
  "coaching.clients.write": { module: "ליווי", description: "תוכניות ליווי, משימות, סיכומים" },
  "coaching.assign": { module: "ליווי", description: "חלוקת לקוחות למלווים" },
  "coaching.financial.read": { module: "ליווי", description: "צפייה במידע כלכלי אישי של לקוחות מוקצים" },
  "meetings.manage": { module: "ליווי", description: "ניהול פגישות" },
  "chat.use": { module: "צ'אט", description: "שימוש בצ'אט" },
  // LMS
  "lms.manage": { module: "לימודים", description: "ניהול קורסים ושיעורים" },
  "lms.review": { module: "לימודים", description: "בדיקת עבודות ומשוב" },
  // Finance & billing
  "finance.reports": { module: "כספים", description: "דוחות כספיים ורווחיות" },
  "finance.expenses.write": { module: "כספים", description: "רישום הוצאות ותקציב" },
  "billing.plans.manage": { module: "כספים", description: "ניהול מסלולים, מחירים וקופונים" },
  "billing.subscriptions.read": { module: "כספים", description: "צפייה במנויים ותשלומים" },
  "billing.subscriptions.write": { module: "כספים", description: "שינוי מנויים (הקפאה/ביטול)" },
  "billing.refunds.request": { module: "כספים", description: "בקשת החזר כספי" },
  "billing.refunds.approve": { module: "כספים", description: "אישור החזר כספי" },
  // HR
  "hr.read": { module: "משאבי אנוש", description: "צפייה בעובדים" },
  "hr.manage": { module: "משאבי אנוש", description: "ניהול עובדים, שכר וגישה" },
  "tasks.use": { module: "משימות", description: "ניהול משימות אישיות וצוותיות" },
  // Marketing
  "marketing.read": { module: "שיווק", description: "צפייה בדשבורד השיווק" },
  "marketing.write": { module: "שיווק", description: "קמפיינים, לוח תוכן, דפי נחיתה" },
  "marketing.publish.approve": { module: "שיווק", description: "אישור פרסום חיצוני" },
  // Support
  "support.tickets": { module: "שירות", description: "טיפול בפניות שירות" },
  "support.retention": { module: "שירות", description: "צפייה בסיכוני נטישה ופעולות שימור" },
  // AI
  "ai.view": { module: "AI", description: "צפייה במשרד סוכני ה-AI" },
  "ai.manage": { module: "AI", description: "הפעלה/עצירה, תקציבים, הרשאות סוכנים" },
  "ai.approve": { module: "AI", description: "אישור פעולות הדורשות אישור אנושי" },
  // Customer self-service
  "self.app": { module: "לקוח", description: "אפליקציית הלקוח" },
} as const;

export type PermissionKey = keyof typeof PERMISSIONS;
export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as PermissionKey[];

export const ROLE_LABELS: Record<RoleKey, string> = {
  FOUNDER: "מייסד ומנכ\"ל",
  ADMIN: "מנהל מערכת",
  SALES_MANAGER: "מנהל מכירות",
  SALES_REP: "איש מכירות",
  FINANCIAL_COACH: "מלווה כלכלי",
  DIGITAL_MENTOR: "מדריך דיגיטלי",
  SUPPORT: "שירות לקוחות",
  MARKETING_MANAGER: "מנהל שיווק",
  FINANCE_MANAGER: "מנהל כספים",
  CUSTOMER: "לקוח",
};

const staffBase: PermissionKey[] = ["tasks.use", "chat.use"];

export const ROLE_PERMISSIONS: Record<RoleKey, PermissionKey[]> = {
  FOUNDER: ALL_PERMISSIONS.filter((p) => p !== "self.app" && p !== "crm.leads.read.own" && p !== "coaching.clients.read.own" && p !== "commissions.read.own"),
  ADMIN: ["users.manage", "company.settings", "company.audit", "hr.read", "crm.leads.read.all", "billing.subscriptions.read", "support.tickets", "lms.manage", ...staffBase],
  SALES_MANAGER: ["crm.leads.read.all", "crm.leads.write", "crm.leads.assign", "crm.leads.import", "crm.payment_link.send", "commissions.read.all", "marketing.read", "hr.read", ...staffBase],
  SALES_REP: ["crm.leads.read.own", "crm.leads.write", "crm.payment_link.send", "commissions.read.own", ...staffBase],
  FINANCIAL_COACH: ["coaching.clients.read.own", "coaching.clients.write", "coaching.financial.read", "meetings.manage", ...staffBase],
  DIGITAL_MENTOR: ["coaching.clients.read.own", "coaching.clients.write", "meetings.manage", "lms.manage", "lms.review", ...staffBase],
  SUPPORT: ["support.tickets", "support.retention", "billing.subscriptions.read", "billing.refunds.request", ...staffBase],
  MARKETING_MANAGER: ["marketing.read", "marketing.write", ...staffBase],
  FINANCE_MANAGER: ["finance.reports", "finance.expenses.write", "billing.subscriptions.read", "billing.subscriptions.write", "billing.refunds.request", "commissions.read.all", ...staffBase],
  CUSTOMER: ["self.app", "chat.use"],
};

export const STAFF_ROLES: RoleKey[] = ["FOUNDER", "ADMIN", "SALES_MANAGER", "SALES_REP", "FINANCIAL_COACH", "DIGITAL_MENTOR", "SUPPORT", "MARKETING_MANAGER", "FINANCE_MANAGER"];

export function isStaff(role: RoleKey) {
  return role !== "CUSTOMER";
}

/** Apply per-user overrides on top of the role defaults. Deny wins over the role default. */
export function effectivePermissions(role: RoleKey, overrides: { key: string; allow: boolean }[] = []): Set<PermissionKey> {
  const set = new Set<PermissionKey>(ROLE_PERMISSIONS[role]);
  for (const o of overrides) {
    if (!(o.key in PERMISSIONS)) continue;
    // A customer can never be granted staff permissions, regardless of overrides.
    if (role === "CUSTOMER" && o.allow && o.key !== "self.app" && o.key !== "chat.use") continue;
    if (o.allow) set.add(o.key as PermissionKey);
    else set.delete(o.key as PermissionKey);
  }
  return set;
}

export interface AuthzUser {
  id: string;
  role: RoleKey;
  permissions: Set<PermissionKey>;
  employeeId?: string | null;
  customerId?: string | null;
}

export function can(user: AuthzUser | null | undefined, perm: PermissionKey) {
  return !!user && user.permissions.has(perm);
}

export function canAny(user: AuthzUser | null | undefined, perms: PermissionKey[]) {
  return !!user && perms.some((p) => user.permissions.has(p));
}

export class ForbiddenError extends Error {
  status = 403;
  constructor(message = "אין לך הרשאה לבצע פעולה זו") {
    super(message);
  }
}

export function assertCan(user: AuthzUser | null | undefined, perm: PermissionKey) {
  if (!can(user, perm)) throw new ForbiddenError();
}

/** Record-level scope for leads. */
export function leadScope(user: AuthzUser) {
  if (can(user, "crm.leads.read.all")) return {};
  if (can(user, "crm.leads.read.own") && user.employeeId) return { ownerId: user.employeeId };
  throw new ForbiddenError();
}

/** Record-level scope for coaching clients (customers). */
export function customerScope(user: AuthzUser) {
  if (can(user, "coaching.clients.read.all") || can(user, "company.dashboard")) return {};
  if (can(user, "coaching.clients.read.own") && user.employeeId)
    return { coachAssignments: { some: { coachId: user.employeeId, active: true } } };
  throw new ForbiddenError();
}

export function commissionScope(user: AuthzUser) {
  if (can(user, "commissions.read.all")) return {};
  if (can(user, "commissions.read.own") && user.employeeId) return { repId: user.employeeId };
  throw new ForbiddenError();
}

/** Default landing page per role after login. */
export function homeFor(role: RoleKey) {
  switch (role) {
    case "CUSTOMER": return "/app";
    case "SALES_REP": return "/dashboard/sales";
    case "SALES_MANAGER": return "/dashboard/crm";
    case "FINANCIAL_COACH":
    case "DIGITAL_MENTOR": return "/dashboard/coach";
    case "SUPPORT": return "/dashboard/support";
    case "MARKETING_MANAGER": return "/dashboard/marketing";
    case "FINANCE_MANAGER": return "/dashboard/finance";
    case "ADMIN": return "/dashboard/settings";
    default: return "/dashboard";
  }
}
