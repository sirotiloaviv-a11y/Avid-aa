import type { PermissionKey } from "@/lib/rbac";

export interface NavItem { href: string; label: string; icon: string; perms: PermissionKey[]; group: string }

/** Staff navigation. Items render only if the user has at least one of `perms` (server enforces again on every page). */
export const NAV: NavItem[] = [
  { href: "/dashboard", label: "דשבורד מנכ\"ל", icon: "LayoutDashboard", perms: ["company.dashboard"], group: "ניהול" },
  { href: "/dashboard/goals", label: "יעדים", icon: "Target", perms: ["company.goals.manage"], group: "ניהול" },
  { href: "/dashboard/simulator", label: "סימולטור עסקי", icon: "LineChart", perms: ["company.simulator"], group: "ניהול" },
  { href: "/dashboard/ai", label: "משרד סוכני AI", icon: "Bot", perms: ["ai.view"], group: "ניהול" },
  { href: "/dashboard/crm", label: "CRM ולידים", icon: "KanbanSquare", perms: ["crm.leads.read.all", "crm.leads.read.own"], group: "מכירות" },
  { href: "/dashboard/sales", label: "הדשבורד שלי", icon: "Trophy", perms: ["commissions.read.own"], group: "מכירות" },
  { href: "/dashboard/commissions", label: "עמלות", icon: "Coins", perms: ["commissions.read.all"], group: "מכירות" },
  { href: "/dashboard/scripts", label: "תסריטים והתנגדויות", icon: "MessageSquareQuote", perms: ["crm.leads.write"], group: "מכירות" },
  { href: "/dashboard/coach", label: "פורטל מלווים", icon: "HeartHandshake", perms: ["coaching.clients.read.own", "coaching.clients.read.all"], group: "ליווי" },
  { href: "/dashboard/meetings", label: "יומן פגישות", icon: "CalendarDays", perms: ["meetings.manage"], group: "ליווי" },
  { href: "/dashboard/chat", label: "צ'אט", icon: "MessagesSquare", perms: ["chat.use"], group: "ליווי" },
  { href: "/dashboard/lms", label: "ניהול קורסים", icon: "GraduationCap", perms: ["lms.manage", "lms.review"], group: "ליווי" },
  { href: "/dashboard/finance", label: "דוחות כספיים", icon: "Landmark", perms: ["finance.reports"], group: "כספים" },
  { href: "/dashboard/finance/expenses", label: "הוצאות ותקציב", icon: "Receipt", perms: ["finance.expenses.write"], group: "כספים" },
  { href: "/dashboard/billing", label: "מנויים ותשלומים", icon: "CreditCard", perms: ["billing.subscriptions.read", "billing.plans.manage"], group: "כספים" },
  { href: "/dashboard/marketing", label: "שיווק", icon: "Megaphone", perms: ["marketing.read"], group: "מחלקות" },
  { href: "/dashboard/support", label: "שירות לקוחות", icon: "LifeBuoy", perms: ["support.tickets"], group: "מחלקות" },
  { href: "/dashboard/hr", label: "משאבי אנוש", icon: "Users", perms: ["hr.read"], group: "מחלקות" },
  { href: "/dashboard/tasks", label: "משימות", icon: "ListChecks", perms: ["tasks.use"], group: "מחלקות" },
  { href: "/dashboard/settings", label: "הגדרות והרשאות", icon: "Settings", perms: ["users.manage", "company.settings"], group: "מערכת" },
  { href: "/dashboard/audit", label: "Audit Log", icon: "ScrollText", perms: ["company.audit"], group: "מערכת" },
];
