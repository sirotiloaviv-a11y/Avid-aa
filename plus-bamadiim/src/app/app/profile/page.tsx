import { redirect } from "next/navigation";
import { requirePage } from "@/lib/session";
import { db } from "@/lib/db";
import { ACHIEVEMENTS } from "@/lib/personal";
import { ProfileView } from "@/components/app/profile-view";

export const dynamic = "force-dynamic";
export const metadata = { title: "פרופיל" };

export default async function ProfilePage() {
  const user = await requirePage("self.app");
  if (!user.customerId) redirect("/");
  const cid = user.customerId;
  const [sub, plans, achievements, tickets, invoices, consents, deletion, u] = await Promise.all([
    db.subscription.findFirst({ where: { customerId: cid, status: { in: ["ACTIVE", "PAST_DUE", "PAUSED", "CANCELED"] } }, include: { plan: true }, orderBy: { createdAt: "desc" } }),
    db.plan.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
    db.achievement.findMany({ where: { customerId: cid } }),
    db.supportTicket.findMany({ where: { customerId: cid }, orderBy: { createdAt: "desc" }, take: 10 }),
    db.invoice.findMany({ where: { customerId: cid }, orderBy: { issuedAt: "desc" }, take: 12 }),
    db.consentRecord.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" } }),
    db.dataDeletionRequest.findFirst({ where: { userId: user.id, status: "PENDING" } }),
    db.user.findUniqueOrThrow({ where: { id: user.id }, select: { email: true, phone: true, twoFactorEnabled: true } }),
  ]);
  const latest = (k: string) => consents.find((c) => c.kind === k)?.granted ?? false;
  const earned = new Set(achievements.map((a) => a.key));
  return (
    <ProfileView
      user={{ first: user.firstName, last: user.lastName, avatar: user.avatarUrl, email: u.email, phone: u.phone, twoFactor: u.twoFactorEnabled }}
      sub={sub ? { id: sub.id, status: sub.status, planId: sub.planId, planName: sub.plan.name, price: Number(sub.priceAtSignup), periodEnd: sub.currentPeriodEnd?.toISOString() ?? null, nextBillingAt: sub.nextBillingAt?.toISOString() ?? null, cancelAtPeriodEnd: sub.cancelAtPeriodEnd, pausedUntil: sub.pausedUntil?.toISOString() ?? null } : null}
      plans={plans.map((p) => ({ id: p.id, name: p.name, price: Number(p.monthlyPrice) }))}
      achievements={Object.entries(ACHIEVEMENTS).map(([k, a]) => ({ key: k, ...a, earned: earned.has(k) }))}
      tickets={tickets.map((t) => ({ id: t.id, subject: t.subject, status: t.status, createdAt: t.createdAt.toISOString() }))}
      invoices={invoices.map((i) => ({ id: i.id, number: i.number, amount: Number(i.amount), issuedAt: i.issuedAt.toISOString(), url: i.url }))}
      consents={{ MARKETING: latest("MARKETING"), AI_PROCESSING: latest("AI_PROCESSING") }}
      deletionPending={!!deletion}
    />
  );
}
