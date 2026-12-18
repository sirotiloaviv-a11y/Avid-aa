import { NextResponse } from "next/server";
import { isAuthorizedChat, verifyTelegramSecret, answerQuestion, dailyReport, sendTelegram, telegramStatus } from "@/lib/telegram";
import { rateLimit } from "@/lib/ratelimit";
import { audit } from "@/lib/audit";
import { logger } from "@/lib/logger";

/**
 * Telegram CEO bot webhook. Security:
 *  - Secret header (set via setWebhook secret_token) must match TELEGRAM_WEBHOOK_SECRET.
 *  - Only the approved CEO chat id is answered; everything else is silently ignored.
 *  - Message text is only matched against a fixed set of questions: it is never executed,
 *    never used as a command to the system, and never forwarded to an AI agent with tools.
 *  - Answers contain aggregates only — no customer PII or personal financial data.
 */
export async function POST(req: Request) {
  if (telegramStatus() !== "configured") return NextResponse.json({ ok: false, error: "telegram not configured" }, { status: 503 });
  if (!verifyTelegramSecret(req.headers.get("x-telegram-bot-api-secret-token"))) return NextResponse.json({ ok: false }, { status: 401 });
  const raw = await req.text();
  if (raw.length > 32_768) return NextResponse.json({ ok: false }, { status: 413 });
  let update: { message?: { chat?: { id?: number }; text?: string } };
  try { update = JSON.parse(raw); } catch { return NextResponse.json({ ok: false }, { status: 400 }); }
  const chatId = update.message?.chat?.id;
  const text = (update.message?.text ?? "").slice(0, 300);
  if (!isAuthorizedChat(chatId)) {
    logger.warn("telegram: message from unapproved chat ignored");
    return NextResponse.json({ ok: true }); // 200 so Telegram doesn't retry; nothing is answered
  }
  const rl = await rateLimit("telegram:ceo", 30, 3600);
  if (!rl.ok) return NextResponse.json({ ok: true });
  const reply = /^\/(report|דוח)/.test(text.trim()) ? await dailyReport() : await answerQuestion(text);
  await sendTelegram(reply);
  await audit({ actorType: "SYSTEM", action: "telegram.answered", entity: "Telegram", meta: { kind: text.startsWith("/") ? "command" : "question" } });
  return NextResponse.json({ ok: true });
}
