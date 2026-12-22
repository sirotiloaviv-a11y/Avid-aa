// Drives the built app in a real browser: npm run build && npm run test:e2e
// Needs Playwright (npm i --no-save playwright && npx playwright install chromium).
// Pass part names (desktop, tablet, small-tablet, phone, small-phone) to run only
// those; each run has its own server and database, so parts can run side by side.
// Set BASE_URL to test something already running, SHOTS to save screenshots.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const parts = process.argv.slice(2);
const wants = (name) => !parts.length || parts.includes(name);
const shots = process.env.SHOTS;
let base = process.env.BASE_URL;
let server;
if (!base) {
  const { createApi } = await import('../server/core/api.js');
  const { initDatabase } = await import('../server/core/seed.js');
  const { openDatabase } = await import('../server/db.js');
  const { createHttpServer } = await import('../server/http.js');
  const tz = 'Asia/Jerusalem';
  // A mid-afternoon clock, so the day always has sales in it.
  const start = Date.now();
  const at = new Date(`${new Date().toISOString().slice(0, 10)}T13:10:00Z`).getTime();
  const now = () => new Date(at + Date.now() - start);
  const db = openDatabase(join(mkdtempSync(join(tmpdir(), 'brewpoint-')), 'test.db'));
  await initDatabase(db, { tz, now });
  server = createHttpServer(createApi({ db, tz, now }), { staticDir: fileURLToPath(new URL('../dist', import.meta.url)) });
  await new Promise((r) => server.listen(0, r));
  base = `http://localhost:${server.address().port}`;
}

const browser = await chromium.launch();
const problems = [];
const newPage = async (options) => {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light', deviceScaleFactor: 2, ...options })).newPage();
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/401|409/.test(m.text()) && problems.push(m.text()));
  page.setDefaultTimeout(8000);
  await page.goto(base);
  return page;
};
const signIn = (page, role) => page.getByRole('button', { name: role, exact: true }).click();
const go = (page, name) => page.getByRole('navigation').getByRole('link', { name }).click();
const shot = async (page, name) => { if (shots) { await page.waitForTimeout(450); await page.screenshot({ path: join(shots, `${name}.png`) }); } };
const stat = async (page, label) => {
  const text = await page.locator('.stats > div', { hasText: label }).locator('strong').innerText();
  return Number(text.replace(/[₪,]/g, ''));
};
const levelText = (page, name) => page.locator(`[data-item="${name}"] .level strong`).innerText();
/** Fails on any Latin word left on screen, other than names that stay in English. */
const hebrew = async (page) => {
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).direction), 'rtl');
  const text = await page.evaluate(() => document.body.innerText + [...document.querySelectorAll('[placeholder],[title],[aria-label]')].map((e) => ` ${e.placeholder ?? ''} ${e.title} ${e.ariaLabel ?? ''}`).join(' '));
  assert.deepEqual([...new Set(text.match(/[A-Za-z]+/g))].filter((w) => !['BrewPoint', 'BP', 'CSV', 'CASH', 'S', 'M', 'L', 'undefined', 'null'].includes(w)), []);
};
const step = (s) => console.log(`ok  ${s}`);

async function desktop() {
  const page = await newPage();
  await page.getByLabel('שם משתמש').waitFor();
  await page.getByRole('button', { name: 'ניהול', exact: true }).waitFor({ timeout: 30_000 });
  await shot(page, 'login');
  await page.getByLabel('שם משתמש').fill('admin');
  await page.getByLabel('סיסמה').fill('wrong');
  await page.getByRole('button', { name: 'כניסה' }).click();
  await page.getByText('שגויים').waitFor();
  await signIn(page, 'ניהול');
  await page.locator('.stats').waitFor();
  const before = { sales: await stat(page, 'מכירות היום'), orders: await stat(page, 'הזמנות היום') };
  assert.equal(await page.locator('.week-chart .bar').count(), 7);
  assert.equal(await page.locator('.top li').count(), 5);
  await shot(page, 'dashboard');
  await hebrew(page);
  // Sidebar on the right, today's bar on the left, dates as dd.mm.yyyy
  const x = (sel) => page.locator(sel).evaluate((e) => e.getBoundingClientRect().left);
  assert.ok((await x('.sidebar')) > (await x('main')));
  assert.ok((await x('.week-chart .bar >> nth=6 >> path')) < (await x('.week-chart .bar >> nth=0 >> path')));
  step('sign in, dashboard, right-to-left');

  // A second register, to prove live updates reach other screens.
  const other = process.env.BASE_URL ? null : await newPage();
  if (other) { await signIn(other, 'קופה'); await other.locator('.stats').waitFor(); }

  await go(page, 'מלאי');
  await page.locator('.inventory-grid').waitFor();
  assert.equal(await levelText(page, 'פולי קפה'), '8.4 ק״ג');
  await hebrew(page);
  await shot(page, 'inventory');

  await go(page, 'הזמנה חדשה');
  await page.locator('.product').first().waitFor();
  assert.ok((await page.locator('.product').count()) >= 30);
  await page.getByRole('button', { name: 'תה', exact: true }).click();
  assert.equal(await page.locator('.product').count(), 5);
  await page.getByRole('button', { name: 'כל הפריטים' }).click();
  assert.ok(await page.locator('.product', { hasText: 'עוגת בננות' }).isDisabled());
  await page.getByLabel('חיפוש מוצרים').fill('ספניש');
  assert.equal(await page.locator('.product').count(), 1);
  await page.locator('.product').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: /גדול/ }).click();
  await dialog.getByRole('radio', { name: 'קר', exact: true }).click();
  await dialog.getByRole('radio', { name: /חלב סויה/ }).click();
  await dialog.getByRole('checkbox', { name: /שוט נוסף/ }).click();
  await dialog.getByRole('checkbox', { name: /סירופ וניל/ }).click();
  await dialog.getByRole('button', { name: 'הוספת כמות' }).click();
  await dialog.getByRole('button', { name: /הוספה להזמנה/ }).getByText('₪60.00').waitFor(); // 2 x (19+4+2+3+2)
  await hebrew(page);
  await shot(page, 'customize');
  await dialog.getByRole('button', { name: /הוספה להזמנה/ }).click();
  step('search, categories, sold-out state, customization price');

  await page.getByLabel('ניקוי החיפוש').click();
  await page.locator('.product', { hasText: 'שכבות חמאה' }).click();
  assert.equal(await dialog.getByRole('radio').count(), 0); // pastries have no size or temperature
  await dialog.getByRole('button', { name: /הוספה להזמנה/ }).click();
  const cart = page.getByRole('complementary', { name: 'הזמנה נוכחית' });
  await cart.getByText('3 פריטים').waitFor();
  await cart.getByRole('button', { name: 'הוספת כמות' }).nth(1).click();
  await cart.getByText('4 פריטים').waitFor();
  await page.locator('.product', { hasText: 'סגנון ניו יורק' }).click();
  await dialog.getByRole('button', { name: /הוספה להזמנה/ }).click();
  await cart.getByRole('button', { name: 'הסרת עוגת גבינה' }).click();
  await page.reload(); // the open order survives a refresh
  await cart.getByText('4 פריטים').waitFor();
  await cart.getByLabel('הערה להזמנה').fill('שולחן 4');
  await cart.getByRole('button', { name: 'טיפ 10%' }).click();
  await cart.getByRole('button', { name: /ביצוע הזמנה.*₪97\.00/ }).waitFor(); // 88 + 9
  await cart.getByLabel('סכום טיפ').fill('1234567.50');
  await cart.getByRole('button', { name: /ביצוע הזמנה.*₪1,234,655\.50/ }).waitFor(); // no limit
  await shot(page, 'big-tip');
  await cart.getByLabel('סכום טיפ').fill('7.50');
  await cart.getByLabel('התקבל במזומן').fill('50');
  assert.ok(await cart.getByRole('button', { name: /ביצוע הזמנה/ }).isDisabled());
  await cart.getByLabel('התקבל במזומן').fill('100');
  await cart.getByText('₪4.50').waitFor(); // 60 + 28 + 7.50 = 95.50
  await shot(page, 'new-order');
  await cart.getByRole('button', { name: /ביצוע הזמנה.*₪95\.50/ }).click();
  await dialog.getByRole('heading', { name: 'ההזמנה הושלמה' }).waitFor();
  await page.locator('.toast', { hasText: 'הושלמה' }).waitFor();
  assert.match(await dialog.locator('.receipt').innerText(), /טיפ\s+₪7\.50/);
  const number = await dialog.locator('.receipt header p').first().innerText();
  assert.match(number, /^BP-\d{6}-\d{4}$/);
  await shot(page, 'receipt');
  if (!process.env.BASE_URL) {
    await page.evaluate(() => { window.print = () => { window.printed = true; }; });
    await dialog.getByRole('button', { name: 'הדפסת קבלה' }).click();
    assert.ok(await page.evaluate(() => window.printed));
    await page.emulateMedia({ media: 'print' });
    assert.ok(await page.locator('#print-root .receipt').isVisible());
    assert.ok(!(await page.locator('.shell').isVisible()));
    await shot(page, 'print');
    await page.emulateMedia({ media: 'screen' });
  }
  await dialog.getByRole('button', { name: 'הזמנה חדשה' }).click();
  await cart.getByText('אין עדיין פריטים').waitFor();
  step('cart, change, checkout, receipt, printing, cart cleared');

  const expectStats = async (p, sales, orders) => {
    await p.waitForFunction(([o]) => document.querySelectorAll('.stats strong')[1]?.textContent === String(o), [orders]);
    assert.equal(await stat(p, 'מכירות היום'), Math.round(sales * 100) / 100);
  };
  if (other) await expectStats(other, before.sales + 88, before.orders + 1);
  await go(page, 'לוח בקרה');
  await expectStats(page, before.sales + 88, before.orders + 1);
  await page.locator('.table').getByText(number).waitFor();
  await page.locator('.stats').getByText('₪7.50 טיפים').waitFor(); // apart from sales
  step('dashboard updated, on a second register too');

  await go(page, 'מלאי');
  await page.locator('.inventory-grid').waitFor();
  assert.equal(await levelText(page, 'פולי קפה'), '8.33 ק״ג'); // 2 x (18 x 1.5 + 9) = 72 g
  assert.equal(await levelText(page, 'חלב סויה'), '4.69 ליטר'); // 2 x 170 x 1.5 = 510 ml
  assert.equal(await levelText(page, 'קרואסונים'), '20 יח׳');
  await page.getByRole('button', { name: 'תנועות של חלב סויה' }).click();
  await dialog.getByText(number).waitFor();
  await shot(page, 'stock-history');
  await dialog.getByRole('button', { name: 'סגירה' }).click();
  step('inventory deducted by recipe, and logged');

  await page.getByRole('button', { name: 'הוספת פריט' }).click();
  await dialog.getByLabel('שם הרכיב').fill('דבש');
  await dialog.getByLabel('קטגוריה').fill('סירופים');
  await dialog.getByLabel('יחידת מידה').selectOption('ml');
  await dialog.getByLabel('מלאי נוכחי').fill('100');
  await dialog.getByLabel('מלאי מינימום').fill('200');
  await dialog.getByLabel('מלאי מלא').fill('1000');
  await dialog.getByRole('button', { name: 'הוספת פריט' }).click();
  const honey = page.locator('[data-item="דבש"]');
  await honey.getByText('מלאי נמוך').waitFor();
  await honey.getByRole('button', { name: 'חידוש מלאי' }).click();
  await dialog.getByRole('button', { name: 'הוספה למלאי' }).click();
  await honey.getByText('במלאי').waitFor();
  await honey.getByRole('button', { name: 'עריכת דבש' }).click();
  await dialog.getByLabel('מלאי נוכחי').fill('0');
  await dialog.getByRole('button', { name: 'שמירת שינויים' }).click();
  await honey.getByText('אזל מהמלאי').waitFor();
  await honey.getByRole('button', { name: 'מחיקת דבש' }).click();
  await dialog.getByRole('button', { name: 'מחיקת פריט' }).click();
  await honey.waitFor({ state: 'detached' });
  step('inventory add, restock, edit, delete');

  await go(page, 'היסטוריית הזמנות');
  await page.getByLabel('חיפוש הזמנות').fill(number);
  await page.getByText('הזמנה אחת,').waitFor();
  await page.getByLabel('חיפוש הזמנות').fill('');
  await page.getByRole('button', { name: '7 ימים אחרונים' }).click();
  await page.getByLabel('אמצעי תשלום').selectOption('bit');
  await page.waitForFunction(() => { const c = [...document.querySelectorAll('td.how')]; return c.length && c.every((x) => x.textContent === 'ביט'); });
  await hebrew(page);
  assert.match(await page.locator('td.when').first().innerText(), /^\d\d\.\d\d\.\d{4}, \d\d:\d\d$/);
  assert.match(await page.locator('.date-field').first().innerText(), /^\d\d\.\d\d\.\d{4}$/);
  await shot(page, 'orders');
  if (!process.env.BASE_URL) {
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'ייצוא CSV' }).click()]);
    const rows = readFileSync(await download.path(), 'utf8').trim().split('\r\n').length - 1;
    assert.equal(rows, Number((await page.locator('.page-head p').innerText()).split(' ')[0].replace(',', '')));
  }
  await page.getByRole('button', { name: 'העמוד הבא' }).click();
  await page.getByText(/^21 עד/).waitFor();
  await page.getByLabel('אמצעי תשלום').selectOption('');
  await page.getByLabel('חיפוש הזמנות').fill(number);
  await page.getByText('הזמנה אחת,').waitFor();
  await page.getByRole('button', { name: `צפייה בהזמנה ${number}` }).click();
  await dialog.getByRole('button', { name: 'ביטול', exact: true }).click();
  await dialog.getByRole('button', { name: 'ביטול הזמנה' }).click();
  await dialog.getByText('מבוטלת', { exact: true }).waitFor();
  await dialog.getByRole('button', { name: 'סגירה' }).click();
  await go(page, 'לוח בקרה');
  await expectStats(page, before.sales, before.orders);
  step('history search, filters, paging, CSV, void');

  await page.getByRole('switch', { name: 'מצב כהה' }).click();
  await shot(page, 'dashboard-dark');
  await go(page, 'הזמנה חדשה');
  await page.locator('.product').first().click();
  await shot(page, 'customize-dark');
  await dialog.getByRole('button', { name: 'סגירה' }).click();
  await page.getByRole('button', { name: /תפריט משתמש/ }).click();
  await page.getByRole('button', { name: 'התנתקות' }).click();
  await page.getByRole('heading', { name: 'כניסה לקופה' }).waitFor();
  step('dark mode, sign out');

  await signIn(page, 'קופה');
  await go(page, 'מלאי');
  await page.locator('.inventory-grid').waitFor();
  assert.equal(await page.getByRole('button', { name: 'חידוש מלאי' }).count(), 0);
  assert.equal(await page.getByRole('button', { name: 'הוספת פריט' }).count(), 0);
  step('cashier has no inventory controls');

}

async function devices() {
  for (const [name, viewport] of [['tablet', { width: 1024, height: 768 }], ['small-tablet', { width: 768, height: 1024 }], ['phone', { width: 390, height: 844 }], ['small-phone', { width: 360, height: 640 }]].filter(([n]) => wants(n))) {
    const p = await newPage({ viewport, hasTouch: true });
    await signIn(p, 'ניהול');
    for (const [link, ready] of [['dashboard', '.stats'], ['new-order', '.product'], ['orders', '.table'], ['inventory', '.inventory-grid']]) {
      await p.locator(`.sidebar nav a[href="#${link}"]`).click();
      await p.locator(ready).first().waitFor();
      const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(wide <= 0, `${name} ${link} overflows by ${wide}px`);
      await shot(p, `${name}-${link}`);
    }
    await p.locator('.sidebar nav a[href="#new-order"]').click();
    await p.locator('.product', { hasText: 'מאצ׳ה יפנית' }).click();
    await shot(p, `${name}-customize`);
    await p.getByRole('button', { name: /הוספה להזמנה/ }).click();
    if (viewport.width < 861) await p.getByRole('button', { name: /להזמנה,/ }).click();
    await p.getByRole('radio', { name: 'אשראי' }).click();
    await shot(p, `${name}-cart`);
    await p.getByRole('button', { name: /ביצוע הזמנה/ }).click();
    await p.getByRole('heading', { name: 'ההזמנה הושלמה' }).waitFor();
    await p.context().close();
    step(`${name} checkout`);
  }
}

try {
  if (wants('desktop')) await desktop();
  await devices();
  assert.deepEqual(problems, []);
  console.log('All browser checks passed');
} catch (e) {
  if (problems.length) console.error('Page errors:', problems);
  throw e;
} finally {
  await browser.close();
  server?.closeAllConnections();
  server?.close();
}
