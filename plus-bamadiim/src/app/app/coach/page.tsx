import { redirect } from "next/navigation";
import { requirePage } from "@/lib/session";
import { db } from "@/lib/db";
import { listConversations } from "@/lib/chat";
import { freeSlots } from "@/lib/meetings";
import { CoachTabs } from "@/components/app/coach-tabs";

export const dynamic = "force-dynamic";
export const metadata = { title: "המלווה שלי" };

export default async function CoachPage() {
  const user = await requirePage("self.app");
  if (!user.customerId) redirect("/");
  const assignment = await db.coachAssignment.findFirst({ where: { customerId: user.customerId, active: true }, include: { coach: { include: { user: true } } }, orderBy: { startedAt: "asc" } });
  const [conversations, meetings, slots, plans] = await Promise.all([
    listConversations(user.id),
    db.meeting.findMany({ where: { customerId: user.customerId, startsAt: { gte: new Date(Date.now() - 30 * 86400000) } }, orderBy: { startsAt: "asc" } }),
    assignment ? freeSlots(assignment.coachId, 14) : Promise.resolve([]),
    db.financialPlan.findMany({ where: { customerId: user.customerId, status: "APPROVED" }, orderBy: { updatedAt: "desc" }, take: 1 }),
  ]);
  return (
    <CoachTabs
      meId={user.id}
      coach={assignment ? { name: `${assignment.coach.user.firstName} ${assignment.coach.user.lastName}`, first: assignment.coach.user.firstName, last: assignment.coach.user.lastName, avatar: assignment.coach.user.avatarUrl, title: assignment.coach.title } : null}
      conversations={conversations.map((c) => ({ ...c, others: c.others.map((o) => ({ id: o.id, firstName: o.firstName, lastName: o.lastName, avatarUrl: o.avatarUrl })) }))}
      meetings={meetings.map((m) => ({ id: m.id, startsAt: m.startsAt.toISOString(), endsAt: m.endsAt.toISOString(), status: m.status, title: m.title, videoUrl: m.videoUrl, summary: m.summary }))}
      slots={slots}
      plan={plans[0] ? (plans[0].content as { summary: string; steps: string[] }) : null}
    />
  );
}
