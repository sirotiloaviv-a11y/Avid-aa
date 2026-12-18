import { describe, it, expect } from "vitest";
import { scrub } from "@/lib/logger";
import { redact } from "@/lib/audit";
import { encrypt, decrypt, safeEqual, hmacSha256 } from "@/lib/crypto";
import { signToken, verifyToken, signInviteToken, inviteFingerprint } from "@/lib/tokens";
import { generateTotpSecret, totp, verifyTotp } from "@/lib/totp";
import { sandboxProvider } from "@/lib/billing/providers";

describe("Logging never leaks sensitive data", () => {
  it("redacts card numbers, emails, phones and secret keys", () => {
    const out = JSON.stringify(scrub({ note: "card 4580 1234 5678 9012 mail a@b.co tel 050-1234567", password: "p", apiKey: "k", nested: { token: "t" } }));
    expect(out).not.toMatch(/4580|a@b\.co|050-1234567/);
    expect(out).not.toContain('"p"');
    expect(out).toContain("[redacted]");
  });
  it("audit meta redacts secrets", () => {
    expect(redact({ cvv: "123", otp: "999", amount: 5 })).toEqual({ cvv: "[REDACTED]", otp: "[REDACTED]", amount: 5 });
  });
});

describe("Crypto helpers", () => {
  it("AES-GCM round trip and tamper detection", () => {
    const c = encrypt("secret-2fa");
    expect(decrypt(c)).toBe("secret-2fa");
    expect(() => decrypt(c.slice(0, -4) + "AAAA")).toThrow();
  });
  it("constant-time compare", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
  });
});

describe("Tokens", () => {
  it("rejects tampered or expired tokens", () => {
    const t = signToken({ uid: "1" }, 60);
    expect(verifyToken(t)?.uid).toBe("1");
    expect(verifyToken(t.replace(/.$/, (c) => (c === "a" ? "b" : "a")))).toBeNull();
    expect(verifyToken(signToken({ uid: "1" }, -1))).toBeNull();
  });
  it("invite tokens become invalid after the password changes (single use)", () => {
    const tok = signInviteToken("u1", "hash-before");
    const data = verifyToken<{ fp: string }>(tok)!;
    expect(data.fp).toBe(inviteFingerprint("hash-before"));
    expect(data.fp).not.toBe(inviteFingerprint("hash-after"));
  });
});

describe("2FA (TOTP)", () => {
  it("accepts the current code and rejects others", () => {
    const s = generateTotpSecret();
    const now = Date.now();
    expect(verifyTotp(s, totp(s, now), now)).toBe(true);
    expect(verifyTotp(s, "000000", now) && totp(s, now) !== "000000").toBe(false);
  });
});

describe("Payment webhook signatures", () => {
  it("verifies HMAC and rejects a modified body", () => {
    const raw = JSON.stringify({ id: "e1", type: "payment.succeeded", reference: "R", amount: "199" });
    const sig = hmacSha256(process.env.PAYMENT_WEBHOOK_SECRET!, raw);
    expect(sandboxProvider.verifyWebhook(raw, new Headers({ "x-signature": sig }))).toBe(true);
    expect(sandboxProvider.verifyWebhook(raw.replace("199", "1"), new Headers({ "x-signature": sig }))).toBe(false);
    expect(sandboxProvider.verifyWebhook(raw, new Headers())).toBe(false);
  });
});
