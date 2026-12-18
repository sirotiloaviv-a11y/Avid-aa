import { hmacSha256, safeEqual } from "../crypto";

export interface CheckoutRequest {
  reference: string;
  amount: string; // decimal string, ILS incl. VAT
  currency: string;
  description: string;
  customerName: string;
  customerEmail?: string | null;
  successUrl: string;
  cancelUrl: string;
  recurring: boolean;
}

export interface NormalizedEvent {
  eventId: string;
  type: "payment.succeeded" | "payment.failed" | "refund.succeeded";
  reference: string;
  providerRef: string | null;
  amount: string;
  currency: string;
  occurredAt: Date;
  failureReason?: string;
  token?: string | null; // provider recurring token reference (never card data)
}

export interface PaymentProvider {
  key: string;
  name: string;
  /** True when credentials exist. Unconfigured providers never pretend to work. */
  isConfigured(): boolean;
  mode(): "sandbox" | "live" | "not_connected";
  createCheckout(req: CheckoutRequest): Promise<{ url: string }>;
  verifyWebhook(rawBody: string, headers: Headers): boolean;
  parseWebhook(rawBody: string): NormalizedEvent;
  refund(providerRef: string, amount: string): Promise<{ ok: boolean; providerRef?: string; error?: string }>;
  chargeToken(token: string, amount: string, reference: string): Promise<{ ok: boolean; providerRef?: string; error?: string }>;
}

function verifyHmac(secret: string | undefined, rawBody: string, signature: string | null) {
  if (!secret || !signature) return false;
  return safeEqual(hmacSha256(secret, rawBody), signature.replace(/^sha256=/, ""));
}

/**
 * Local sandbox provider. A hosted-style checkout page lives at /checkout/sandbox/[reference];
 * approving it sends a signed webhook exactly like a real provider would.
 */
export const sandboxProvider: PaymentProvider = {
  key: "sandbox",
  name: "Sandbox (סביבת בדיקות)",
  isConfigured: () => true,
  mode: () => "sandbox",
  async createCheckout(req) {
    const base = process.env.APP_URL ?? "http://localhost:3000";
    return { url: `${base}/checkout/sandbox/${encodeURIComponent(req.reference)}` };
  },
  verifyWebhook(raw, headers) {
    return verifyHmac(process.env.PAYMENT_WEBHOOK_SECRET, raw, headers.get("x-signature"));
  },
  parseWebhook(raw) {
    const j = JSON.parse(raw);
    return {
      eventId: String(j.id),
      type: j.type,
      reference: String(j.reference),
      providerRef: j.providerRef ?? null,
      amount: String(j.amount),
      currency: String(j.currency ?? "ILS"),
      occurredAt: new Date(j.occurredAt ?? Date.now()),
      failureReason: j.failureReason,
      token: j.token ?? null,
    };
  },
  async refund(providerRef) {
    return { ok: true, providerRef: `sbx_rf_${providerRef}` };
  },
  async chargeToken(token, _amount, reference) {
    // Deterministic sandbox: tokens containing "fail" decline.
    if (token.includes("fail")) return { ok: false, error: "card_declined (sandbox)" };
    return { ok: true, providerRef: `sbx_${reference}` };
  },
};

function notConnected(op: string): never {
  throw new Error(`${op}: הספק אינו מחובר. יש להגדיר פרטי Terminal/API במשתני הסביבה.`);
}

/**
 * Cardcom adapter (LowProfile hosted page). Wired to the documented flow but only activates
 * when credentials exist; requests go to Cardcom's test terminal until production approval.
 */
export const cardcomProvider: PaymentProvider = {
  key: "cardcom",
  name: "Cardcom",
  isConfigured: () => !!(process.env.CARDCOM_TERMINAL && process.env.CARDCOM_API_NAME),
  mode() { return this.isConfigured() ? (process.env.APP_ENV === "production" ? "live" : "sandbox") : "not_connected"; },
  async createCheckout(req) {
    if (!this.isConfigured()) notConnected("Cardcom");
    const res = await fetch("https://secure.cardcom.solutions/api/v11/LowProfile/Create", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        TerminalNumber: Number(process.env.CARDCOM_TERMINAL),
        ApiName: process.env.CARDCOM_API_NAME,
        ReturnValue: req.reference,
        Amount: Number(req.amount),
        SuccessRedirectUrl: req.successUrl,
        FailedRedirectUrl: req.cancelUrl,
        WebHookUrl: `${process.env.APP_URL}/api/webhooks/payments/cardcom`,
        Operation: req.recurring ? "ChargeAndCreateToken" : "ChargeOnly",
        ProductName: req.description,
        Language: "he",
        ISOCoinId: 1,
      }),
    });
    const j = (await res.json()) as { ResponseCode: number; Url?: string; Description?: string };
    if (j.ResponseCode !== 0 || !j.Url) throw new Error(`Cardcom: ${j.Description ?? "create failed"}`);
    return { url: j.Url };
  },
  verifyWebhook(raw, headers) {
    return verifyHmac(process.env.CARDCOM_WEBHOOK_SECRET, raw, headers.get("x-signature"));
  },
  parseWebhook(raw) {
    const j = JSON.parse(raw);
    const ok = Number(j.ResponseCode) === 0;
    return {
      eventId: String(j.LowProfileId ?? j.TranzactionId),
      type: ok ? "payment.succeeded" : "payment.failed",
      reference: String(j.ReturnValue),
      providerRef: j.TranzactionId ? String(j.TranzactionId) : null,
      amount: String(j.Amount ?? j.TranzactionInfo?.Amount ?? "0"),
      currency: "ILS",
      occurredAt: new Date(),
      failureReason: ok ? undefined : String(j.Description ?? "declined"),
      token: j.TokenInfo?.Token ?? null,
    };
  },
  async refund() { if (!this.isConfigured()) notConnected("Cardcom refund"); return { ok: false, error: "Refund via Cardcom requires production approval" }; },
  async chargeToken() { if (!this.isConfigured()) notConnected("Cardcom charge"); return { ok: false, error: "Recurring charge via Cardcom requires production approval" }; },
};

export const tranzilaProvider: PaymentProvider = {
  key: "tranzila",
  name: "Tranzila",
  isConfigured: () => !!(process.env.TRANZILA_TERMINAL && process.env.TRANZILA_API_KEY),
  mode() { return this.isConfigured() ? (process.env.APP_ENV === "production" ? "live" : "sandbox") : "not_connected"; },
  async createCheckout(req) {
    if (!this.isConfigured()) notConnected("Tranzila");
    const params = new URLSearchParams({ sum: req.amount, currency: "1", lang: "il", tranmode: req.recurring ? "AK" : "A", pdesc: req.description, ref: req.reference, success_url_address: req.successUrl, fail_url_address: req.cancelUrl, notify_url_address: `${process.env.APP_URL}/api/webhooks/payments/tranzila` });
    return { url: `https://direct.tranzila.com/${process.env.TRANZILA_TERMINAL}/iframenew.php?${params}` };
  },
  verifyWebhook(raw, headers) {
    return verifyHmac(process.env.TRANZILA_WEBHOOK_SECRET, raw, headers.get("x-signature"));
  },
  parseWebhook(raw) {
    const j = Object.fromEntries(new URLSearchParams(raw));
    const ok = j.Response === "000";
    return {
      eventId: String(j.index ?? j.ConfirmationCode ?? `${j.ref}-${j.Response}`),
      type: ok ? "payment.succeeded" : "payment.failed",
      reference: String(j.ref),
      providerRef: j.index ?? null,
      amount: String(j.sum ?? "0"),
      currency: "ILS",
      occurredAt: new Date(),
      failureReason: ok ? undefined : `Response ${j.Response}`,
      token: j.TranzilaTK ?? null,
    };
  },
  async refund() { if (!this.isConfigured()) notConnected("Tranzila refund"); return { ok: false, error: "Refund via Tranzila requires production approval" }; },
  async chargeToken() { if (!this.isConfigured()) notConnected("Tranzila charge"); return { ok: false, error: "Recurring charge via Tranzila requires production approval" }; },
};

export const PROVIDERS: Record<string, PaymentProvider> = {
  sandbox: sandboxProvider,
  cardcom: cardcomProvider,
  tranzila: tranzilaProvider,
};

export function getProvider(key?: string): PaymentProvider {
  const k = key ?? process.env.PAYMENT_PROVIDER ?? "sandbox";
  const p = PROVIDERS[k];
  if (!p) throw new Error(`Unknown payment provider: ${k}`);
  // Never route real money outside production.
  if (k !== "sandbox" && process.env.APP_ENV !== "production" && !p.isConfigured()) return sandboxProvider;
  return p;
}

/** Signs a sandbox webhook body (used by the sandbox checkout page and tests). */
export function signSandbox(rawBody: string) {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET;
  if (!secret) throw new Error("PAYMENT_WEBHOOK_SECRET missing");
  return hmacSha256(secret, rawBody);
}
