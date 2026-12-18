import { NextResponse } from "next/server";
import { PROVIDERS } from "@/lib/billing/providers";
import { processWebhook } from "@/lib/billing/webhooks";
import { rateLimit } from "@/lib/ratelimit";
import { clientIp } from "@/lib/http";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Payment provider webhooks. Raw body is verified BEFORE parsing; every delivery is logged. */
export async function POST(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider: key } = await params;
  const provider = PROVIDERS[key];
  if (!provider) return NextResponse.json({ error: "unknown provider" }, { status: 404 });
  if (!(await rateLimit(`wh:${clientIp(req)}`, 300, 60)).ok) return NextResponse.json({ error: "rate limited" }, { status: 429 });
  const raw = await req.text();
  if (raw.length > 64 * 1024) return NextResponse.json({ error: "payload too large" }, { status: 413 });
  const signatureOk = provider.verifyWebhook(raw, req.headers);
  let ev;
  try {
    ev = provider.parseWebhook(raw);
    if (!ev.eventId || !ev.reference || !ev.type) throw new Error("missing fields");
  } catch {
    logger.warn("webhook.parse_failed", { provider: key });
    return NextResponse.json({ error: "invalid payload" }, { status: 400 });
  }
  let payload: unknown;
  try { payload = JSON.parse(raw); } catch { payload = { raw: "[non-json]" }; }
  const outcome = await processWebhook(key, ev, payload, signatureOk);
  logger.info("webhook.processed", { provider: key, eventId: ev.eventId, status: outcome.status });
  switch (outcome.status) {
    case "rejected": return NextResponse.json({ error: outcome.reason }, { status: outcome.httpStatus });
    case "failed": return NextResponse.json({ error: outcome.reason }, { status: 422 });
    default: return NextResponse.json({ ok: true, status: outcome.status });
  }
}
