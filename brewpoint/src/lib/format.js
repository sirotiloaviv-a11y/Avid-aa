const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
export const money = (cents) => usd.format(cents / 100);
export const count = (n, one, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

/** 8400 g -> "8.4 kg", 420 pcs -> "420 pcs" */
export function quantity(n, unit) {
  const big = { g: 'kg', ml: 'L' }[unit];
  const [v, u] = big && Math.abs(n) >= 1000 ? [n / 1000, big] : [n, unit];
  return `${v.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${u}`;
}

let timeZone;
export const setTimeZone = (tz) => { timeZone = tz; };
const fmt = (options) => (iso) => new Intl.DateTimeFormat('en-US', { timeZone, ...options }).format(new Date(iso));
export const time = fmt({ hour: 'numeric', minute: '2-digit' });
export const shortDate = fmt({ month: 'short', day: 'numeric' });
export const dateTime = fmt({ month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
export const shopHour = () => Number(new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
export const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
/** For plain calendar dates, which have no time zone. */
export const dayLabel = (day, options) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...options }).format(new Date(`${day}T00:00:00Z`));
