import { TZ } from "./utils";

/** Offset (minutes) of Asia/Jerusalem from UTC at the given instant. Handles DST. */
export function tzOffsetMinutes(at: Date, timeZone = TZ) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return Math.round((asUtc - at.getTime()) / 60000);
}

/** Wall-clock parts in Israel time. */
export function israelParts(at = new Date()) {
  const local = new Date(at.getTime() + tzOffsetMinutes(at) * 60000);
  return { year: local.getUTCFullYear(), month: local.getUTCMonth(), day: local.getUTCDate(), weekday: local.getUTCDay(), hour: local.getUTCHours(), minute: local.getUTCMinutes() };
}

/** UTC instant for Israel-local midnight of the given (y, m, d). */
export function israelMidnight(year: number, month: number, day: number) {
  const guess = new Date(Date.UTC(year, month, day));
  return new Date(guess.getTime() - tzOffsetMinutes(guess) * 60000);
}

export function startOfIsraelDay(at = new Date()) {
  const p = israelParts(at);
  return israelMidnight(p.year, p.month, p.day);
}

export type RangeKey = "today" | "yesterday" | "7d" | "30d" | "month" | "prevMonth" | "year" | "custom";

export function resolveRange(key: RangeKey, from?: string, to?: string, now = new Date()): { from: Date; to: Date; label: string } {
  const p = israelParts(now);
  const today = israelMidnight(p.year, p.month, p.day);
  const day = 86400000;
  switch (key) {
    case "today": return { from: today, to: now, label: "היום" };
    case "yesterday": return { from: new Date(today.getTime() - day), to: today, label: "אתמול" };
    case "7d": return { from: new Date(today.getTime() - 6 * day), to: now, label: "7 ימים" };
    case "30d": return { from: new Date(today.getTime() - 29 * day), to: now, label: "30 ימים" };
    case "prevMonth": return { from: israelMidnight(p.year, p.month - 1, 1), to: israelMidnight(p.year, p.month, 1), label: "חודש קודם" };
    case "year": return { from: israelMidnight(p.year, 0, 1), to: now, label: "שנה" };
    case "custom": {
      const f = from ? new Date(from) : israelMidnight(p.year, p.month, 1);
      const t = to ? new Date(new Date(to).getTime() + day) : now;
      return { from: f, to: t, label: "טווח מותאם" };
    }
    case "month":
    default: return { from: israelMidnight(p.year, p.month, 1), to: now, label: "חודש נוכחי" };
  }
}

export function greetingFor(at = new Date()) {
  const h = israelParts(at).hour;
  if (h < 5) return "לילה טוב";
  if (h < 12) return "בוקר טוב";
  if (h < 17) return "צהריים טובים";
  if (h < 21) return "ערב טוב";
  return "לילה טוב";
}
