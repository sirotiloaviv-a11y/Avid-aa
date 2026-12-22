import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from './src/lib.js';
import { GOALS, MEALS, WORKOUTS } from './src/data.js';

test('חלופות לכל ארוחה קרובות בקלוריות', () => {
  for (const goal in GOALS) for (const slot in MEALS) {
    const k = MEALS[slot].map((m) => L.mealInfo(m, goal).kcal);
    assert.ok(Math.max(...k) / Math.min(...k) < 1.35, `${goal} ${slot} ${k}`);
  }
});
test('אורך האימונים 12-25 דקות, והקיצור בדיוק 10', () => {
  for (const w of WORKOUTS) {
    assert.ok(L.minutes(w) >= 12 && L.minutes(w) <= 25, w.id);
    const sum = (s) => L.buildSteps(w, s).reduce((a, x) => a + x.sec, 0) - L.PREP;
    assert.equal(sum(false), L.minutes(w) * 60);
    assert.equal(sum(true), 600);
  }
});
test('רצף: שלושה שבועות, והשבוע הנוכחי נוסף כשמשלימים יעד', () => {
  let log = L.seedLog();
  assert.equal(L.streak(log), 3);
  for (const id of ['a', 'b', 'c']) log = L.toggleDone(log, id);
  assert.equal(L.streak(log), 4);
  assert.equal(L.streak(L.toggleDone(log, 'a')), 3);
});
test('היסטוריה לדוגמה יורדת מ-82 ל-78.4 ושקילה באותו יום מתעדכנת', () => {
  let w = L.seedWeights('loss', 78.4, 176);
  assert.equal(w[0].kg, 82); assert.equal(w.at(-1).kg, 78.4);
  w = L.addWeight(L.addWeight(w, { d: L.today(), kg: 78 }), { d: L.today(), kg: 77.9 });
  assert.equal(w.length, 7); assert.equal(w.at(-1).kg, 77.9);
});
test('החלפת מנה משנה את הסל, ומה שיש בבית לא נספר', () => {
  const plan = L.defaultPlan(), a = L.cartFromPlan(plan, 'loss');
  plan.forEach((d) => (d.lunch = 2));
  assert.ok(L.cartFromPlan(plan, 'loss').tofu > a.tofu);
  assert.ok(L.cartTotals({ items: a, have: { whey: true } }).price < L.cartTotals({ items: a, have: {} }).price);
});
test('בדיקת פרופיל', () => {
  const ok = { goal: 'loss', weight: 78.4, target: 72, height: 176 };
  assert.deepEqual(L.checkProfile(ok), {});
  assert.ok(L.checkProfile({ ...ok, target: 50 }).target);
  assert.ok(L.checkProfile({ ...ok, goal: 'mass' }).target);
  assert.ok(L.checkProfile({ ...ok, weight: NaN }).weight);
});
