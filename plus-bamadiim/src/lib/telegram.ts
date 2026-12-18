import "server-only";
import { db } from "./db";
import { formatILS } from "./money";
import { profitAndLoss, revenueBetween, subscriptionStats, salesStats, repPerformance, campaignPerformance } from "./finance";
import { startOfIsraelDay, israelParts, israelMidnight } from "./time";
import { safeEqual } from "./crypto";

/**
 * Telegram CEO bot. Sends ONLY aggregated business data, never customer PII, card data
 * or personal financial records. Accepts messages only from the approved chat id.
 */
export function telegramStatus() {
  if (!process.env.TELEGRAM_BOT_TOKEN || !process.env.TELEGRAM_CEO_CHAT_ID) return "pending" as const;
  return "configured" as const;
}

export function isAuthorizedChat(chatId: string | number | undefined) {
  const allowed = process.env.TELEGRAM_CEO_CHAT_ID;
  return !!allowed && chatId !== undefined && safeEqual(String(chatId), allowed);
}

export function verifyTelegramSecret(header: string | null) {
  const s = process.env.TELEGRAM_WEBHOOK_SECRET;
  return !!s && !!header && safeEqual(header, s);
}

export async function sendTelegram(text: string) {
  if (telegramStatus() !== "configured") {
    await db.outboundMessage.create({ data: { channel: "TELEGRAM", toMasked: "CEO", template: "telegram", body: text, status: "SANDBOX", error: "ממתין לחיבור: TELEGRAM_BOT_TOKEN / TELEGRAM_CEO_CHAT_ID" } });
    return { sent: false, reason: "pending" };
  }
  const res = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: process.env.TELEGRAM_CEO_CHAT_ID, text }),
  });
  await db.outboundMessage.create({ data: { channel: "TELEGRAM", toMasked: "CEO", template: "telegram", body: text, status: res.ok ? "SENT" : "FAILED" } });
  return { sent: res.ok };
}

export async function dailyReport(now = new Date()) {
  const from = startOfIsraelDay(now);
  const tomorrow = new Date(from.getTime() + 86400000);
  const [pnl, subs, sales, reps, failed, errors, tasks] = await Promise.all([
    profitAndLoss(from, now), subscriptionStats(from, now), salesStats(from, now), repPerformance(from, now),
    db.payment.count({ where: { status: "FAILED", updatedAt: { gte: from } } }),
    db.paymentEvent.count({ where: { status: "FAILED", createdAt: { gte: from } } }),
    db.task.findMany({ where: { dueAt: { gte: tomorrow, lt: new Date(tomorrow.getTime() + 86400000) }, status: { in: ["TODO", "IN_PROGRESS"] }, assignee: { role: { key: "FOUNDER" } } }, select: { title: true }, take: 10 }),
  ]);
  const top = reps.filter((r) => r.won > 0).slice(0, 3).map((r) => `  • ${r.name}: ${r.won} עסקאות`).join("\n") || "  • אין עסקאות היום";
  return [
    `📊 דוח יומי — פלוס במדים`,
    `הכנסות היום: ${formatILS(pnl.revenueGross)}`,
    `הוצאות היום: ${formatILS(pnl.totalExpenses)}`,
    `רווח תפעולי משוער: ${formatILS(pnl.operatingProfit)}`,
    `מנויים חדשים: ${subs.newSubs} | ביטולים: ${subs.canceled}`,
    `לידים חדשים: ${sales.leads} | עסקאות: ${sales.deals}`,
    `אנשי מכירות:\n${top}`,
    `תשלומים שנכשלו: ${failed} | תקלות webhook: ${errors}`,
    `משימות למחר:\n${tasks.map((t) => `  • ${t.title}`).join("\n") || "  • אין משימות"}`,
  ].join("\n");
}

/** Answer the CEO's natural-language questions with aggregated numbers. */
export async function answerQuestion(q: string, now = new Date()) {
  const p = israelParts(now);
  const today = startOfIsraelDay(now);
  const month = israelMidnight(p.year, p.month, 1);
  const week = new Date(today.getTime() - p.weekday * 86400000);
  const t = q.replace(/[?؟]/g, "").trim();
  if (/הכנסנו|הכנסות/.test(t)) return `הכנסות היום: ${formatILS((await revenueBetween(today, now)).gross)}`;
  if (/כמה מנויים/.test(t)) return `מנויים פעילים: ${(await subscriptionStats(month, now)).active}`;
  if (/מוביל|איש המכירות/.test(t)) {
    const r = (await repPerformance(month, now))[0];
    return r ? `איש המכירות המוביל החודש: ${r.name} (${r.won} עסקאות, ${formatILS(r.revenue)})` : "אין עדיין נתוני מכירות החודש";
  }
  if (/הוצאנו/.test(t)) return `הוצאות החודש: ${formatILS((await profitAndLoss(month, now)).totalExpenses)}`;
  if (/רווח/.test(t)) {
    const pnl = await profitAndLoss(month, now);
    return `רווח תפעולי החודש: ${formatILS(pnl.operatingProfit)} | משוער לאחר מס: ${formatILS(pnl.netAfterTax)}`;
  }
  if (/קמפיין/.test(t)) {
    const c = (await campaignPerformance()).filter((x) => x.spend > 0).sort((a, b) => b.roas - a.roas)[0];
    return c ? `הקמפיין המשתלם ביותר: ${c.name} (ROAS ${c.roas.toFixed(2)})` : "אין נתוני קמפיינים";
  }
  if (/ביטלו/.test(t)) return `ביטולים השבוע: ${(await subscriptionStats(week, now)).canceled}`;
  if (/משימות/.test(t)) {
    const tomorrow = new Date(today.getTime() + 86400000);
    const tasks = await db.task.findMany({ where: { dueAt: { gte: tomorrow, lt: new Date(tomorrow.getTime() + 86400000) }, status: { in: ["TODO", "IN_PROGRESS"] }, assignee: { role: { key: "FOUNDER" } } }, select: { title: true } });
    return tasks.length ? `המשימות שלך למחר:\n${tasks.map((x) => `• ${x.title}`).join("\n")}` : "אין משימות למחר";
  }
  return "אפשר לשאול: כמה הכנסנו היום? כמה מנויים יש לנו? מי איש המכירות המוביל? כמה הוצאנו החודש? מה הרווח שלנו? איזה קמפיין הכי משתלם? כמה לקוחות ביטלו השבוע? מה המשימות שלי למחר?";
}
