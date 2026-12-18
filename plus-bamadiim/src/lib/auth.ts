import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "./db";
import { decrypt, sha256 } from "./crypto";
import { verifyTotp } from "./totp";
import { rateLimit } from "./ratelimit";
import { audit } from "./audit";

class InvalidLogin extends CredentialsSignin { code = "invalid"; }
class TwoFactorRequired extends CredentialsSignin { code = "2fa_required"; }
class TwoFactorInvalid extends CredentialsSignin { code = "2fa_invalid"; }
class Locked extends CredentialsSignin { code = "locked"; }
class RateLimited extends CredentialsSignin { code = "rate_limited"; }

const SESSION_DAYS = 14;
const LoginSchema = z.object({ email: z.string().email().max(200), password: z.string().min(1).max(200), code: z.string().max(10).optional() });

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt", maxAge: SESSION_DAYS * 86400 },
  pages: { signIn: "/login" },
  trustHost: true,
  providers: [
    Credentials({
      credentials: { email: {}, password: {}, code: {} },
      async authorize(raw) {
        const parsed = LoginSchema.safeParse(raw);
        if (!parsed.success) throw new InvalidLogin();
        const email = parsed.data.email.toLowerCase().trim();
        const h = await headers();
        const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
        const ipHash = sha256(ip);
        const rl = await rateLimit(`login:${ipHash}:${email}`, 10, 15 * 60);
        if (!rl.ok) throw new RateLimited();

        const user = await db.user.findUnique({ where: { email } });
        // Constant-ish time: always run a bcrypt compare.
        const ok = await bcrypt.compare(parsed.data.password, user?.passwordHash ?? "$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinv");
        if (!user || !user.isActive) throw new InvalidLogin();
        if (user.lockedUntil && user.lockedUntil > new Date()) throw new Locked();
        if (!ok) {
          const failed = user.failedLogins + 1;
          await db.user.update({
            where: { id: user.id },
            data: { failedLogins: failed, lockedUntil: failed >= 8 ? new Date(Date.now() + 15 * 60000) : null },
          });
          await audit({ actorId: user.id, action: "auth.login_failed", entity: "User", entityId: user.id, ipHash });
          throw new InvalidLogin();
        }
        if (user.twoFactorEnabled && user.twoFactorSecret) {
          if (!parsed.data.code) throw new TwoFactorRequired();
          if (!verifyTotp(decrypt(user.twoFactorSecret), parsed.data.code)) throw new TwoFactorInvalid();
        }
        const session = await db.session.create({
          data: {
            userId: user.id,
            userAgent: h.get("user-agent")?.slice(0, 300) ?? null,
            ipHash,
            expiresAt: new Date(Date.now() + SESSION_DAYS * 86400000),
          },
        });
        await db.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() } });
        await audit({ actorId: user.id, action: "auth.login", entity: "Session", entityId: session.id, ipHash });
        return { id: user.id, email: user.email, name: `${user.firstName} ${user.lastName}`, sid: session.id } as never;
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.uid = user.id;
        token.sid = (user as unknown as { sid: string }).sid;
      }
      return token;
    },
    async session({ session, token }) {
      (session as unknown as { sid?: string }).sid = token.sid as string | undefined;
      (session as unknown as { uid?: string }).uid = token.uid as string | undefined;
      return session;
    },
  },
});
