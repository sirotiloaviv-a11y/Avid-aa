import { SHOP_TIME_ZONE } from '../../shared/pos.js';

/** Keeps signs and symbols on the correct side of a number in Hebrew text. */
export const ltr = (s) => `\u2066${s}\u2069`;
const amount = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = (agorot) => `₪${amount.format(agorot / 100)}`;
export const plus = (agorot) => ltr(`+${money(agorot)}`);
export const percent = (n) => ltr(`${n > 0 ? '+' : ''}${n}%`);
export const number = (n) => n.toLocaleString('he-IL', { maximumFractionDigits: 2 });

/** count(1, 'הזמנה אחת', 'הזמנות') -> "הזמנה אחת", count(5, ...) -> "5 הזמנות" */
export const count = (n, one, many) => (n === 1 ? one : `${number(n)} ${many}`);

const UNITS = { g: 'גרם', ml: 'מ״ל', pcs: 'יח׳', kg: 'ק״ג', l: 'ליטר' };
export const unitLabel = (unit) => UNITS[unit] ?? unit;
/** 8400 g -> 8.4 kg, 420 pcs -> 420 units, with Hebrew unit names. */
export function quantity(n, unit, signed) {
  const big = { g: 'kg', ml: 'l' }[unit];
  const [v, u] = big && Math.abs(n) >= 1000 ? [n / 1000, big] : [n, unit];
  const digits = Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: 2 });
  return `${signed ? ltr((v < 0 ? '-' : '+') + digits) : digits} ${unitLabel(u)}`;
}

let timeZone = SHOP_TIME_ZONE;
export const setTimeZone = (tz) => { timeZone = tz; };
const fmt = (options) => (iso) => new Intl.DateTimeFormat('he-IL', { timeZone, ...options }).format(new Date(iso));
export const time = fmt({ hour: '2-digit', minute: '2-digit' });
export const dateTime = fmt({ day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
export const shopHour = () => Number(new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
export const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
/** For plain calendar dates, which have no time zone. */
export const dayLabel = (day, options) => new Intl.DateTimeFormat('he-IL', { timeZone: 'UTC', ...options }).format(new Date(`${day}T00:00:00Z`));
export const numericDate = (day) => dayLabel(day, { day: '2-digit', month: '2-digit', year: 'numeric' });
