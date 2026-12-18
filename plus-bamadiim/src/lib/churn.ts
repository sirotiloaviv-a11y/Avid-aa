/**
 * Churn-risk score (0–100). Transparent heuristic, no dark patterns:
 * used only to prompt a human to offer help — never to make cancellation harder.
 */
export interface ChurnSignals {
  daysInactive: number;
  lessonsCompletedLast30: number;
  savingsProgressDelta: number; // change in goal progress over 30 days (pct points)
  openComplaints: number;
  cancellationRequested: boolean;
  failedPayments: number;
}

export function churnScore(s: ChurnSignals) {
  let score = 0;
  score += Math.min(35, s.daysInactive * 2);
  if (s.lessonsCompletedLast30 === 0) score += 15;
  else if (s.lessonsCompletedLast30 < 3) score += 7;
  if (s.savingsProgressDelta <= 0) score += 10;
  score += Math.min(15, s.openComplaints * 8);
  score += Math.min(10, s.failedPayments * 5);
  if (s.cancellationRequested) score += 25;
  return Math.min(100, Math.round(score));
}

export function churnLevel(score: number): "low" | "medium" | "high" {
  return score >= 60 ? "high" : score >= 35 ? "medium" : "low";
}

/** Fair retention suggestions — offered by a human, customer is free to cancel anytime. */
export function retentionSuggestions(s: ChurnSignals): string[] {
  const out: string[] = [];
  if (s.daysInactive > 10) out.push("שיחת היכרות מחודשת עם המלווה כדי להבין מה השתנה");
  if (s.lessonsCompletedLast30 === 0) out.push("להציע שיעור קצר של 10 דקות שמתאים לזמינות הנוכחית");
  if (s.savingsProgressDelta <= 0) out.push("לעדכן יחד את יעד החיסכון כך שיהיה מציאותי");
  if (s.openComplaints > 0) out.push("לטפל בפנייה הפתוחה לפני כל דבר אחר");
  if (s.failedPayments > 0) out.push("לעדכן אמצעי תשלום דרך עמוד התשלום המאובטח");
  if (s.cancellationRequested) out.push("לכבד את בקשת הביטול; אפשר להציע הקפאה כחלופה — ללא לחץ");
  return out;
}
