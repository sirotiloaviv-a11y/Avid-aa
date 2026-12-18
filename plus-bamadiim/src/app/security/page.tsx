import Link from "next/link";
import { requirePage } from "@/lib/session";
import { db } from "@/lib/db";
import { Logo } from "@/components/logo";
import { SecurityPanel } from "./security-panel";

export const dynamic = "force-dynamic";
export const metadata = { title: "אבטחת חשבון" };

export default async function SecurityPage({ searchParams }: { searchParams: Promise<{ setup2fa?: string }> }) {
  const user = await requirePage(undefined, { skip2fa: true });
  const { setup2fa } = await searchParams;
  const [u, sessions] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: user.id }, select: { twoFactorEnabled: true } }),
    db.session.findMany({ where: { userId: user.id, revokedAt: null, expiresAt: { gt: new Date() } }, orderBy: { lastSeenAt: "desc" } }),
  ]);
  return (
    <main id="main" className="mx-auto max-w-xl space-y-6 px-4 py-8">
      <div className="flex items-center justify-between"><Logo /><Link href={user.role === "CUSTOMER" ? "/app/profile" : "/dashboard"} className="text-sm underline">חזרה</Link></div>
      <h1 className="font-display text-2xl font-bold">אבטחת החשבון</h1>
      {setup2fa && !u.twoFactorEnabled && <p role="alert" className="rounded-xl bg-warning/15 p-3 text-sm">לחשבונות צוות נדרש אימות דו-שלבי לפני כניסה למערכת.</p>}
      <SecurityPanel enabled={u.twoFactorEnabled} currentSessionId={user.sessionId} sessions={sessions.map((s) => ({ id: s.id, userAgent: s.userAgent, createdAt: s.createdAt.toISOString(), lastSeenAt: s.lastSeenAt.toISOString() }))} />
    </main>
  );
}
