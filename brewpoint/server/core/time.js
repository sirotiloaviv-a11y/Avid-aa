// Business days are calendar days in the shop's own time zone.
const cache = new Map();
function parts(instant, tz) {
  if (!cache.has(tz))
    cache.set(tz, new Intl.DateTimeFormat('en-CA', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    }));
  return Object.fromEntries(cache.get(tz).formatToParts(instant).map((p) => [p.type, p.value]));
}
export function businessDate(instant, tz) {
  const p = parts(instant, tz);
  return `${p.year}-${p.month}-${p.day}`;
}
export function businessTime(instant, tz) {
  const p = parts(instant, tz);
  return `${p.hour}:${p.minute}:${p.second}`;
}
export function addDays(day, n) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** Shop-local date and minute of the day -> UTC instant. */
export function toInstant(day, minutes, tz) {
  const wall = Date.parse(`${day}T00:00:00Z`) + minutes * 60000;
  let guess = wall;
  for (let i = 0; i < 2; i++) {
    const local = Date.parse(`${businessDate(new Date(guess), tz)}T${businessTime(new Date(guess), tz)}Z`);
    guess += wall - local;
  }
  return new Date(guess);
}
