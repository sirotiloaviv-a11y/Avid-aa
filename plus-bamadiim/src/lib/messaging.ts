import { db } from "./db";

/**
 * Outbound messaging adapter. Until a provider is connected (and outside production),
 * messages are stored as SANDBOX and never leave the system.
 */
export type Channel = "EMAIL" | "SMS" | "WHATSAPP";

export function maskRecipient(to: string) {
  if (to.includes("@")) {
    const [u, d] = to.split("@");
    return `${u.slice(0, 2)}***@${d}`;
  }
  return to.length > 4 ? `${"*".repeat(to.length - 4)}${to.slice(-4)}` : "****";
}

function providerConfigured(channel: Channel) {
  if (channel === "EMAIL") return !!process.env.SMTP_URL;
  if (channel === "SMS") return !!process.env.SMS_PROVIDER_KEY;
  return !!process.env.WHATSAPP_TOKEN && !!process.env.WHATSAPP_PHONE_ID;
}

export async function sendMessage(opts: { channel: Channel; to: string; template: string; body: string; userId?: string; marketing?: boolean; consent?: boolean }) {
  if (opts.marketing && !opts.consent) {
    return db.outboundMessage.create({ data: { channel: opts.channel, toMasked: maskRecipient(opts.to), userId: opts.userId, template: opts.template, body: opts.body, status: "BLOCKED_NO_CONSENT" } });
  }
  // Live delivery is intentionally not wired yet: providers get connected only after approval
  // (see docs/INTEGRATIONS.md). Until then every message is recorded as SANDBOX.
  return db.outboundMessage.create({
    data: { channel: opts.channel, toMasked: maskRecipient(opts.to), userId: opts.userId, template: opts.template, body: opts.body, status: "SANDBOX", error: providerConfigured(opts.channel) ? "provider configured but live sending disabled" : null },
  });
}
