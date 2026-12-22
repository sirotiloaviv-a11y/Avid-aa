import { GOALS, MEALS, PRODUCTS, SLOTS, WEEK_GOAL, WORKOUTS } from './data.js';

// ---------- תאריכים (תמיד לפי השעון המקומי) ----------
export const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const today = () => iso(new Date());
export const weekStart = (d) => addDays(d, -d.getDay());
export const shortDate = (s) => { const d = parse(s); return `${d.getDate()}.${d.getMonth() + 1}`; };
export const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
export const DAY_LETTERS = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ש'];

export function nextLive(live, now = new Date()) {
  const [h, m] = live.time.split(':').map(Number);
  const d = addDays(now, (live.weekday - now.getDay() + 7) % 7);
  d.setHours(h, m);
  if (d < now) d.setDate(d.getDate() + 7);
  return d;
}

// ---------- אימונים ----------
export const secs = (w) => w.work + w.rest;
export const minutes = (w) => Math.round((w.rounds * w.moves.length * secs(w)) / 60);
export const SHORT_MINUTES = 10;
export const PREP = 5;

/** רצף השלבים לטיימר. בגרסת הקיצור לוקחים רק כמה אינטרוולים שנכנסים ב-10 דקות. */
export function buildSteps(w, short) {
  const full = w.rounds * w.moves.length;
  const n = short ? Math.min(full, Math.floor((SHORT_MINUTES * 60) / secs(w))) : full;
  const steps = [{ kind: 'prep', move: w.moves[0], sec: PREP, i: 0 }];
  for (let i = 0; i < n; i++) {
    steps.push({ kind: 'work', move: w.moves[i % w.moves.length], sec: w.work, i });
    // במנוחה מציגים את התרגיל הבא
    steps.push({ kind: 'rest', move: w.moves[(i + 1) % w.moves.length], sec: w.rest, i, last: i === n - 1 });
  }
  return steps;
}

export function todaysWorkout(goal, date = new Date()) {
  const list = WORKOUTS.filter((w) => w.cat === goal);
  return list[date.getDay() % list.length];
}

export const doneThisWeek = (log, id, now = new Date()) => {
  const start = iso(weekStart(now));
  return log.some((l) => l.id === id && l.d >= start);
};

export function toggleDone(log, id, now = new Date()) {
  const start = iso(weekStart(now));
  return doneThisWeek(log, id, now) ? log.filter((l) => !(l.id === id && l.d >= start)) : [...log, { id, d: iso(now) }];
}

export const weekCount = (log, start) => {
  const a = iso(start), b = iso(addDays(start, 7));
  return log.filter((l) => l.d >= a && l.d < b).length;
};

/** שבועות רצופים שבהם הושלם היעד. השבוע הנוכחי נספר רק אחרי שהושלם, ולא שובר רצף. */
export function streak(log, now = new Date()) {
  let start = weekStart(now);
  let n = weekCount(log, start) >= WEEK_GOAL ? 1 : 0;
  for (;;) {
    start = addDays(start, -7);
    if (weekCount(log, start) < WEEK_GOAL) return n;
    n++;
  }
}

// ---------- תזונה וסל ----------
/** כמות לפי מסלול: גרמים מעוגלים ל-5, ביצים לשלם, ושאר היחידות לחצי. */
export const amount = (pid, base, goal) => {
  const q = base * GOALS[goal].portion;
  if (pid === 'egg') return Math.round(q);
  return PRODUCTS[pid].per === 1 ? Math.round(q * 2) / 2 : Math.round(q / 5) * 5;
};

export function mealInfo(meal, goal) {
  let kcal = 0, protein = 0;
  const items = Object.entries(meal.items).map(([pid, base]) => {
    const q = amount(pid, base, goal), pr = PRODUCTS[pid];
    kcal += (q / pr.per) * pr.kcal;
    protein += (q / pr.per) * pr.protein;
    return { pid, q, name: pr.name, unit: pr.unit };
  });
  return { items, kcal: Math.round(kcal), protein: Math.round(protein) };
}

export const defaultPlan = () =>
  DAYS.map((_, d) => Object.fromEntries(Object.keys(SLOTS).map((s, i) => [s, (d + i) % MEALS[s].length])));

export function cartFromPlan(plan, goal) {
  const need = {};
  for (const day of plan)
    for (const slot in day)
      for (const { pid, q } of mealInfo(MEALS[slot][day[slot]], goal).items) need[pid] = (need[pid] ?? 0) + q;
  return Object.fromEntries(Object.keys(PRODUCTS).filter((k) => need[k]).map((k) => [k, Math.ceil(need[k] / PRODUCTS[k].pack)]));
}

export const planSig = (plan, goal) => goal + JSON.stringify(plan);

export function cartTotals({ items, have }) {
  const ids = Object.keys(items).filter((k) => !have[k]);
  return { ids, count: ids.length, price: ids.reduce((s, k) => s + items[k] * PRODUCTS[k].price, 0) };
}

export const ils = (n) => `₪${n.toFixed(n % 1 ? 2 : 0)}`;

// ---------- פרופיל ומשקל ----------
export const healthyMin = (cm) => Math.ceil(18.5 * (cm / 100) ** 2 * 10) / 10;
const inRange = (v, a, b) => Number.isFinite(v) && v >= a && v <= b;

export function checkProfile({ goal, weight, target, height }) {
  const e = {};
  if (!inRange(weight, 35, 250)) e.weight = 'משקל בין 35 ל-250 ק"ג';
  if (!inRange(height, 130, 220)) e.height = 'גובה בין 130 ל-220 ס"מ';
  if (!inRange(target, 35, 250)) e.target = 'משקל בין 35 ל-250 ק"ג';
  else if (!e.height && target < healthyMin(height)) e.target = `היעד נמוך מהטווח התקין לגובה שלך. המינימום הוא ${healthyMin(height)} ק"ג`;
  else if (!e.weight && goal === 'loss' && target >= weight) e.target = 'בירידה במשקל היעד צריך להיות נמוך מהמשקל הנוכחי';
  else if (!e.weight && goal === 'mass' && target <= weight) e.target = 'בעלייה במסה היעד צריך להיות גבוה מהמשקל הנוכחי';
  return e;
}

// היסטוריה לדוגמה: שישה שבועות שמסתיימים במשקל שהוזן (82 ← 78.4 בברירת המחדל)
const TREND = {
  loss: { w: [3.6, 3.0, 2.1, 1.6, 0.7, 0], c: [5, 4, 3, 2.5, 1, 0] },
  tone: { w: [1.4, 1.2, 0.9, 0.4, 0.3, 0], c: [4, 3.5, 2.5, 2, 1, 0] },
  mass: { w: [-2.2, -1.9, -1.3, -0.9, -0.4, 0], c: [-1, -1, -0.5, -0.5, 0, 0] },
};
export function seedWeights(goal, weight, height, now = new Date()) {
  const waist = Math.round(height * 0.5);
  return TREND[goal].w.map((x, i) => ({
    d: iso(addDays(now, -40 + i * 7)),
    kg: Math.round((weight + x) * 10) / 10,
    waist: waist + TREND[goal].c[i],
  }));
}

/** שקילה אחת ליום: הזנה נוספת באותו יום מעדכנת את הקיימת. */
export const addWeight = (list, entry) =>
  [...list.filter((x) => x.d !== entry.d), entry].sort((a, b) => a.d.localeCompare(b.d));

export function seedLog(now = new Date()) {
  const start = weekStart(now);
  const ids = ['w1', 'w5', 'w11'];
  const log = [];
  for (let k = 3; k >= 1; k--) [0, 2, 4].forEach((day, i) => log.push({ id: ids[i], d: iso(addDays(start, -7 * k + day)) }));
  return log;
}

// ---------- מצב האפליקציה ----------
export function createState(profile) {
  const plan = defaultPlan();
  return {
    v: 1,
    profile,
    plan,
    log: seedLog(),
    weights: seedWeights(profile.goal, profile.weight, profile.height),
    cart: { items: cartFromPlan(plan, profile.goal), have: { oil: true, whey: true }, sig: planSig(plan, profile.goal) },
    day: { d: today(), water: 3, meals: { breakfast: true } },
    short: false,
    remind: false,
  };
}

/** ביום חדש המים והארוחות מתאפסים. */
export const currentDay = (day) => (day.d === today() ? day : { d: today(), water: 0, meals: {} });

const KEY = 'fit-home-portal';
export const load = () => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    return s?.v === 1 ? s : null;
  } catch { return null; }
};
export const save = (s) => {
  try { s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY); } catch { /* גלישה פרטית: ממשיכים בלי שמירה */ }
};
