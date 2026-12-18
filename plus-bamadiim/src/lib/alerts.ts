import "server-only";
import type { Severity } from "@prisma/client";
import { db } from "./db";
import { breakEven } from "./finance";

export interface SmartAlert { id: string; severity: Severity; title: string; detail: string; href: string }

/** Rule-based alerts for the CEO, ordered by severity. */
export async function smartAlerts(): Promise<SmartAlert[]> {
  const week = new Date(Date.now() - 7 * 86400000);
  const [failedPayments, overdue, highChurn, failedEvents, pendingApprovals, urgentTickets, be, pendingRefunds] = await Promise.all([
    db.payment.count({ where: { status: "FAILED", createdAt: { gte: week } } }),
    db.lead.count({ where: { nextFollowUpAt: { lt: new Date() }, stage: { in: ["FOLLOW_UP", "HESITATING", "INTERESTED"] }, archivedAt: null } }),
    db.customer.count({ where: { churnScore: { gte: 60 }, subscriptions: { some: { status: { in: ["ACTIVE", "PAST_DUE"] } } } } }),
    db.paymentEvent.count({ where: { status: "FAILED" } }),
    db.aIApproval.count({ where: { status: "PENDING" } }),
    db.supportTicket.count({ where: { urgent: true, status: { notIn: ["RESOLVED", "CLOSED"] } } }),
    breakEven(),
    db.refund.count({ where: { status: "REQUESTED" } }),
  ]);
  const out: SmartAlert[] = [];
  if (failedEvents) out.push({ id: "webhooks", severity: "CRITICAL", title: `${failedEvents} אירועי סליקה נכשלו`, detail: "נדרשת בדיקת reconciliation", href: "/dashboard/billing?tab=events" });
  if (be.runwayMonths !== null && be.runwayMonths < 3) out.push({ id: "runway", severity: "CRITICAL", title: `נותרו ${be.runwayMonths} חודשי פעילות`, detail: "יתרת המזומנים נמוכה ביחס להפסד החודשי", href: "/dashboard/finance" });
  if (failedPayments) out.push({ id: "failed", severity: "WARNING", title: `${failedPayments} תשלומים נכשלו השבוע`, detail: "נשלחו תזכורות לעדכון אמצעי תשלום", href: "/dashboard/billing" });
  if (urgentTickets) out.push({ id: "tickets", severity: "WARNING", title: `${urgentTickets} פניות דחופות פתוחות`, detail: "ממתינות לטיפול", href: "/dashboard/support" });
  if (pendingApprovals) out.push({ id: "ai", severity: "WARNING", title: `${pendingApprovals} פעולות AI ממתינות לאישורך`, detail: "שום פעולה לא תבוצע ללא אישור", href: "/dashboard/ai" });
  if (pendingRefunds) out.push({ id: "refunds", severity: "WARNING", title: `${pendingRefunds} בקשות החזר ממתינות`, detail: "נדרש אישור", href: "/dashboard/billing" });
  if (highChurn) out.push({ id: "churn", severity: "INFO", title: `${highChurn} לקוחות בסיכון נטישה גבוה`, detail: "מומלץ ליזום שיחת עזרה", href: "/dashboard/support?tab=retention" });
  if (overdue) out.push({ id: "followups", severity: "INFO", title: `${overdue} פולואפים באיחור`, detail: "לידים שמחכים לחזרה", href: "/dashboard/crm" });
  return out;
}
