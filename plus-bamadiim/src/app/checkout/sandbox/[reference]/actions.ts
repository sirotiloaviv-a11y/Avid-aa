"use server";
import { randomToken } from "@/lib/crypto";
import { db } from "@/lib/db";
import { signSandbox } from "@/lib/billing/providers";

/** Simulates the provider calling our webhook — signed exactly like a real delivery. */
export async function sandboxDecisionAction(reference: string, approve: boolean) {
  if (process.env.APP_ENV === "production") return { ok: false as const, error: "disabled" };
  const payment = await db.payment.findUnique({ where: { reference } });
  if (!payment || payment.provider !== "sandbox" || payment.status !== "PENDING") return { ok: false as const, error: "התשלום אינו זמין" };
  const body = JSON.stringify({
    id: `sbx_evt_${randomToken(10)}`, type: approve ? "payment.succeeded" : "payment.failed", reference, providerRef: `sbx_${randomToken(8)}`,
    amount: payment.amount.toString(), currency: payment.currency, occurredAt: new Date().toISOString(), token: approve ? `sbx_tok_${randomToken(8)}` : null, failureReason: approve ? undefined : "card_declined (sandbox)",
  });
  const base = process.env.APP_URL ?? "http://localhost:3000";
  const res = await fetch(`${base}/api/webhooks/payments/sandbox`, { method: "POST", headers: { "content-type": "application/json", "x-signature": signSandbox(body) }, body });
  if (!res.ok) return { ok: false as const, error: `webhook ${res.status}` };
  return { ok: true as const, redirect: approve ? `/checkout/success?ref=${encodeURIComponent(reference)}` : `/checkout/cancel?ref=${encodeURIComponent(reference)}&declined=1` };
}
