import "server-only";
import { db } from "./db";
import { israelMidnight, israelParts } from "./time";
import { UserError } from "./actions";

export const SLOT_MIN = 45;

/** Overlap check — the single source of truth against double booking (coach OR customer). */
export async function hasConflict(coachId: string, customerId: string, startsAt: Date, endsAt: Date, ignoreId?: string) {
  const c = await db.meeting.findFirst({
    where: { id: ignoreId ? { not: ignoreId } : undefined, status: { in: ["SCHEDULED", "RESCHEDULED"] }, OR: [{ coachId }, { customerId }], startsAt: { lt: endsAt }, endsAt: { gt: startsAt } },
  });
  return !!c;
}

/** Free slots for the next `days` days based on weekly availability (Israel time) minus booked meetings. */
export async function freeSlots(coachId: string, days = 14, now = new Date()) {
  const [avail, booked] = await Promise.all([
    db.coachAvailability.findMany({ where: { coachId } }),
    db.meeting.findMany({ where: { coachId, status: { in: ["SCHEDULED", "RESCHEDULED"] }, startsAt: { gte: now, lt: new Date(now.getTime() + days * 86400000) } } }),
  ]);
  const out: { start: string; end: string }[] = [];
  const p = israelParts(now);
  for (let d = 0; d < days; d++) {
    const dayStart = israelMidnight(p.year, p.month, p.day + d);
    const wd = israelParts(new Date(dayStart.getTime() + 12 * 3600000)).weekday;
    for (const a of avail.filter((x) => x.weekday === wd)) {
      for (let m = a.startMin; m + SLOT_MIN <= a.endMin; m += SLOT_MIN) {
        const s = new Date(dayStart.getTime() + m * 60000);
        const e = new Date(s.getTime() + SLOT_MIN * 60000);
        if (s.getTime() < now.getTime() + 2 * 3600000) continue;
        if (booked.some((b) => b.startsAt < e && b.endsAt > s)) continue;
        out.push({ start: s.toISOString(), end: e.toISOString() });
      }
    }
  }
  return out;
}

export function meetingLink(id: string) {
  // Placeholder room until a Google Meet / Zoom integration is connected (see Integrations page).
  return `https://meet.plus-bamadiim.local/room/${id.slice(-10)}`;
}

export async function bookMeeting(coachId: string, customerId: string, startsAt: Date, title = "פגישת ליווי") {
  const endsAt = new Date(startsAt.getTime() + SLOT_MIN * 60000);
  if (startsAt.getTime() < Date.now()) throw new UserError("לא ניתן לקבוע פגישה בעבר");
  // Serializable transaction prevents a race where two bookings pass the check concurrently.
  return db.$transaction(async (tx) => {
    const clash = await tx.meeting.findFirst({ where: { status: { in: ["SCHEDULED", "RESCHEDULED"] }, OR: [{ coachId }, { customerId }], startsAt: { lt: endsAt }, endsAt: { gt: startsAt } } });
    if (clash) throw new UserError("המועד כבר תפוס — בחרו מועד אחר");
    const m = await tx.meeting.create({ data: { coachId, customerId, startsAt, endsAt, title } });
    return tx.meeting.update({ where: { id: m.id }, data: { videoUrl: meetingLink(m.id) } });
  }, { isolationLevel: "Serializable" });
}
