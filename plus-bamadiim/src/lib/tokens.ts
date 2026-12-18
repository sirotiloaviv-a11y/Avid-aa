import { createHash } from "node:crypto";
import { hmacSha256, safeEqual } from "./crypto";

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new Error("AUTH_SECRET missing");
  return s;
}

/** Stateless signed token: base64url(json).signature */
export function signToken(payload: Record<string, unknown>, ttlSec: number) {
  const body = Buffer.from(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSec })).toString("base64url");
  return `${body}.${hmacSha256(secret(), body)}`;
}

export function verifyToken<T extends Record<string, unknown>>(token: string): T | null {
  const [body, sig] = token.split(".");
  if (!body || !sig || !safeEqual(sig, hmacSha256(secret(), body))) return null;
  try {
    const data = JSON.parse(Buffer.from(body, "base64url").toString()) as T & { exp: number };
    if (data.exp < Date.now() / 1000) return null;
    return data;
  } catch {
    return null;
  }
}

/**
 * Invite / password-set tokens are bound to a fingerprint of the user's current password hash,
 * so they become invalid (single use) the moment a password is set.
 */
export function inviteFingerprint(passwordHash: string | null) {
  return createHash("sha256").update(`invite:${passwordHash ?? ""}`).digest("hex").slice(0, 16);
}
export function signInviteToken(userId: string, passwordHash: string | null, ttlSec = 7 * 86400) {
  return signToken({ uid: userId, purpose: "invite", fp: inviteFingerprint(passwordHash) }, ttlSec);
}
