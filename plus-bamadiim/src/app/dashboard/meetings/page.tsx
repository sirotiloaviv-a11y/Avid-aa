import { requirePage } from "@/lib/session";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/dash/page-header";
import { MeetingsCalendar } from "@/components/coach/meetings-calendar";

export const dynamic = "force-dynamic";
export const metadata = { title: "יומן פגישות" };

export default async function MeetingsPage() {
  const user = await requirePage("meetings.manage");
  const all = can(user, "coaching.clients.read.all");
  const where = all ? {} : { coachId: user.employeeId ?? "-" };
  const from = new Date(Date.now() - 45 * 86400000), to = new Date(Date.now() + 60 * 86400000);
  const [meetings, availability] = await Promise.all([
    db.meeting.findMany({ where: { ...where, startsAt: { gte: from, lt: to } }, include: { customer: { include: { user: { select: { firstName: true, lastName: true } } } }, coach: { include: { user: { select: { firstName: true } } } } }, orderBy: { startsAt: "asc" } }),
    user.employeeId ? db.coachAvailability.findMany({ where: { coachId: user.employeeId }, orderBy: [{ weekday: "asc" }, { startMin: "asc" }] }) : [],
  ]);
  return (
    <div className="space-y-6">
      <PageHeader title="יומן פגישות" description="כל השעות לפי שעון ישראל · מניעת כפילויות אוטומטית" />
      <MeetingsCalendar
        showCoach={all}
        meetings={meetings.map((m) => ({ id: m.id, customerId: m.customerId, title: m.title, who: `${m.customer.user.firstName} ${m.customer.user.lastName}`, coach: m.coach.user.firstName, startsAt: m.startsAt.toISOString(), endsAt: m.endsAt.toISOString(), status: m.status, videoUrl: m.videoUrl }))}
        availability={availability.map((a) => ({ weekday: a.weekday, startMin: a.startMin, endMin: a.endMin }))}
        canEditAvailability={!!user.employeeId}
      />
    </div>
  );
}
