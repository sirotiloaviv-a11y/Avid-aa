import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import type { RoleKey } from "@prisma/client";
import { auth } from "./auth";
import { db } from "./db";
import { effectivePermissions, ForbiddenError, homeFor, isStaff, type AuthzUser, type PermissionKey } from "./rbac";
import { env } from "./env";

export interface CurrentUser extends AuthzUser {
  sessionId: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  twoFactorEnabled: boolean;
  roleLabel: string;
}

/** Resolve the signed-in user and verify their server-side session is still valid. Cached per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const s = (await auth()) as unknown as { sid?: string; uid?: string } | null;
  if (!s?.sid || !s.uid) return null;
  const session = await db.session.findUnique({
    where: { id: s.sid },
    include: {
      user: {
        include: {
          role: true,
          permissionOverrides: { include: { permission: true } },
          employee: { select: { id: true, status: true } },
          customer: { select: { id: true } },
        },
      },
    },
  });
  if (!session || session.userId !== s.uid || session.revokedAt || session.expiresAt < new Date()) return null;
  const u = session.user;
  if (!u.isActive || (u.employee && u.employee.status === "TERMINATED")) return null;
  // Throttled "last seen" update for the devices screen.
  if (Date.now() - session.lastSeenAt.getTime() > 5 * 60000) {
    await db.session.update({ where: { id: session.id }, data: { lastSeenAt: new Date() } }).catch(() => {});
  }
  return {
    id: u.id,
    sessionId: session.id,
    email: u.email,
    firstName: u.firstName,
    lastName: u.lastName,
    avatarUrl: u.avatarUrl,
    twoFactorEnabled: u.twoFactorEnabled,
    role: u.role.key as RoleKey,
    roleLabel: u.role.nameHe,
    permissions: effectivePermissions(u.role.key, u.permissionOverrides.map((o) => ({ key: o.permission.key, allow: o.allow }))),
    employeeId: u.employee?.id ?? null,
    customerId: u.customer?.id ?? null,
  };
});

/** For pages: redirect to login when signed out, to the role's home when unauthorized. */
export async function requirePage(perm?: PermissionKey | PermissionKey[], opts: { skip2fa?: boolean } = {}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (perm) {
    const perms = Array.isArray(perm) ? perm : [perm];
    if (!perms.some((p) => user.permissions.has(p))) redirect(`${homeFor(user.role)}?denied=1`);
  }
  if (!opts.skip2fa && env.requireStaff2fa && isStaff(user.role) && !user.twoFactorEnabled) redirect("/security?setup2fa=1");
  return user;
}

/** For server actions / API routes: throw instead of redirecting. */
export async function requireUser(perm?: PermissionKey | PermissionKey[], opts: { skip2fa?: boolean } = {}) {
  const user = await getCurrentUser();
  if (!user) throw new ForbiddenError("נדרשת התחברות");
  if (!opts.skip2fa && env.requireStaff2fa && isStaff(user.role) && !user.twoFactorEnabled) throw new ForbiddenError("נדרש אימות דו-שלבי");
  if (perm) {
    const perms = Array.isArray(perm) ? perm : [perm];
    if (!perms.some((p) => user.permissions.has(p))) throw new ForbiddenError();
  }
  return user;
}
