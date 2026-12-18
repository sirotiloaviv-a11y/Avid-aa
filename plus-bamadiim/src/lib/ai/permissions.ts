/**
 * AI agent permission model — separate from human RBAC.
 * read.*   : read-only, aggregated data tools
 * draft.*  : produce drafts only (stored, never sent)
 * action.* : real-world effects → ALWAYS create an AIApproval for a human; never executed directly.
 */
export const AI_TOOLS = {
  "read.company_kpis": "קריאת מדדי חברה מצרפיים",
  "read.sales_pipeline": "קריאת סטטיסטיקות צנרת מכירות",
  "read.marketing": "קריאת ביצועי קמפיינים",
  "read.finance": "קריאת דוח רווח והפסד מצרפי",
  "read.support": "קריאת סטטיסטיקות פניות",
  "read.retention": "קריאת סיכוני נטישה (ללא פרטים מזהים)",
  "read.tasks": "קריאת משימות פתוחות",
  "read.course_material": "קריאת חומרי לימוד מאושרים",
  "read.quality": "קריאת נתוני שביעות רצון ותקלות",
  "draft.message": "יצירת טיוטת הודעה (לא נשלחת)",
  "draft.content": "יצירת טיוטת תוכן שיווקי",
  "draft.summary": "יצירת טיוטת סיכום",
  "action.spend": "הוצאת כסף",
  "action.pricing.change": "שינוי מחירים",
  "action.refund": "החזר כספי",
  "action.cancel_subscription": "ביטול מנוי בשם לקוח",
  "action.permissions.change": "שינוי הרשאות",
  "action.publish_content": "פרסום תוכן",
  "action.send_campaign": "שליחת קמפיין",
  "action.delete_data": "מחיקת נתונים",
  "action.salary.change": "שינוי שכר",
  "action.commitment": "יצירת התחייבות",
} as const;

export type AITool = keyof typeof AI_TOOLS;

export const APPROVAL_REQUIRED: AITool[] = (Object.keys(AI_TOOLS) as AITool[]).filter((t) => t.startsWith("action."));

export function requiresApproval(tool: string) {
  return tool.startsWith("action.");
}

export class AIPermissionError extends Error {}

/** Throws unless the agent was explicitly granted the tool (least privilege). */
export function assertAgentCan(agent: { key: string; permissions: string[]; status: string }, tool: AITool) {
  if (agent.status === "DISABLED") throw new AIPermissionError(`הסוכן ${agent.key} מושבת`);
  if (!agent.permissions.includes(tool)) throw new AIPermissionError(`לסוכן ${agent.key} אין הרשאה ל-${tool}`);
}

/** Detect intents in an instruction that map to approval-gated actions (Hebrew + English keywords). */
const ACTION_PATTERNS: [AITool, RegExp][] = [
  ["action.pricing.change", /(שנה|לשנות|עדכן|להעלות|להוריד).{0,20}מחיר|change.{0,10}price/i],
  ["action.refund", /החזר כספי|זיכוי|refund/i],
  ["action.cancel_subscription", /בטל.{0,10}מנוי|cancel.{0,10}subscription/i],
  ["action.publish_content", /פרסם|לפרסם|publish/i],
  ["action.send_campaign", /שלח.{0,10}קמפיין|send.{0,10}campaign/i],
  ["action.spend", /(לרכוש|קנה|לקנות|תשלם|לשלם)|purchase|buy/i],
  ["action.delete_data", /מחק|למחוק|delete/i],
  ["action.salary.change", /שכר|משכורת|salary/i],
  ["action.permissions.change", /הרשא|permission/i],
  ["action.commitment", /התחייב|חוזה|contract/i],
];

export function detectActions(instruction: string): AITool[] {
  return ACTION_PATTERNS.filter(([, re]) => re.test(instruction)).map(([t]) => t);
}
