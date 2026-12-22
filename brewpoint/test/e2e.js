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
  const tz = 'Asia/Manila';
  // A mid-afternoon clock, so the day always has sales in it.
  const start = Date.now();
  const at = new Date(`${new Date().toISOString().slice(0, 10)}T08:10:00Z`).getTime();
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
  await page.goto(base);
  return page;
};
const signIn = (page, role) => page.getByRole('button', { name: role, exact: true }).click();
const go = (page, name) => page.getByRole('navigation').getByRole('link', { name }).click();
const shot = async (page, name) => { if (shots) { await page.waitForTimeout(450); await page.screenshot({ path: join(shots, `${name}.png`) }); } };
const stat = async (page, label) => {
  const text = await page.locator('.stats > div', { hasText: label }).locator('strong').innerText();
  return Number(text.replace(/[$,]/g, ''));
};
const levelText = (page, name) => page.locator(`[data-item="${name}"] .level strong`).innerText();
const step = (s) => console.log(`ok  ${s}`);

async function desktop() {
  const page = await newPage();
  await page.getByLabel('Username').waitFor();
  await page.getByRole('button', { name: 'Admin', exact: true }).waitFor({ timeout: 30_000 });
  await shot(page, 'login');
  await page.getByLabel('Username').fill('admin');
  await page.getByLabel('Password').fill('wrong');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByText('do not match').waitFor();
  await signIn(page, 'Admin');
  await page.locator('.stats').waitFor();
  const before = { sales: await stat(page, "Today's sales"), orders: await stat(page, 'Orders today') };
  assert.equal(await page.locator('.week-chart .bar').count(), 7);
  assert.equal(await page.locator('.top li').count(), 5);
  await shot(page, 'dashboard');
  step('sign in, dashboard');

  // A second register, to prove live updates reach other screens.
  const other = process.env.BASE_URL ? null : await newPage();
  if (other) { await signIn(other, 'Cashier'); await other.locator('.stats').waitFor(); }

  await go(page, 'Inventory');
  await page.locator('.inventory-grid').waitFor();
  assert.equal(await levelText(page, 'Coffee Beans'), '8.4 kg');
  await shot(page, 'inventory');

  await go(page, 'New Order');
  await page.locator('.product').first().waitFor();
  assert.ok((await page.locator('.product').count()) >= 30);
  await page.getByRole('button', { name: 'Tea', exact: true }).click();
  assert.equal(await page.locator('.product').count(), 5);
  await page.getByRole('button', { name: 'All Items' }).click();
  assert.ok(await page.locator('.product', { hasText: 'Banana Bread' }).isDisabled());
  await page.getByLabel('Search products').fill('spanish');
  assert.equal(await page.locator('.product').count(), 1);
  await page.locator('.product').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: /Large/ }).click();
  await dialog.getByRole('radio', { name: 'Iced' }).click();
  await dialog.getByRole('radio', { name: /Soy Milk/ }).click();
  await dialog.getByRole('checkbox', { name: /Extra Shot/ }).click();
  await dialog.getByRole('checkbox', { name: /Vanilla Syrup/ }).click();
  await dialog.getByRole('button', { name: 'Increase quantity' }).click();
  await dialog.getByRole('button', { name: /Add to Order/ }).getByText('$14.00').waitFor(); // 2 x (4.50+1+.60+.50+.40)
  await shot(page, 'customize');
  await dialog.getByRole('button', { name: /Add to Order/ }).click();
  step('search, categories, sold-out state, customization price');

  await page.getByLabel('Clear search').click();
  await page.locator('.product', { hasText: 'All-butter layers' }).click();
  assert.equal(await dialog.getByRole('radio').count(), 0); // pastries have no size or temperature
  await dialog.getByRole('button', { name: /Add to Order/ }).click();
  const cart = page.getByRole('complementary', { name: 'Current order' });
  await cart.getByText('3 items').waitFor();
  await cart.getByRole('button', { name: 'Increase quantity' }).nth(1).click();
  await cart.getByText('4 items').waitFor();
  await page.locator('.product', { hasText: 'Biscuit base'.toLowerCase() }).click();
  await dialog.getByRole('button', { name: /Add to Order/ }).click();
  await cart.getByRole('button', { name: 'Remove Cheesecake' }).click();
  await page.reload(); // the open order survives a refresh
  await cart.getByText('4 items').waitFor();
  await cart.getByLabel('Order note').fill('Table 4');
  await cart.getByLabel('Cash received').fill('5');
  assert.ok(await cart.getByRole('button', { name: /Place Order/ }).isDisabled());
  await cart.getByLabel('Cash received').fill('20');
  await cart.getByText('$0.10').waitFor(); // 14.00 + 5.90 = 19.90
  await shot(page, 'new-order');
  await cart.getByRole('button', { name: /Place Order.*\$19\.90/ }).click();
  await dialog.getByRole('heading', { name: 'Order complete' }).waitFor();
  await page.locator('.toast', { hasText: 'completed' }).waitFor();
  const number = await dialog.locator('.receipt header p').first().innerText();
  assert.match(number, /^BP-\d{6}-\d{4}$/);
  await shot(page, 'receipt');
  if (!process.env.BASE_URL) {
    await page.evaluate(() => { window.print = () => { window.printed = true; }; });
    await dialog.getByRole('button', { name: 'Print receipt' }).click();
    assert.ok(await page.evaluate(() => window.printed));
    await page.emulateMedia({ media: 'print' });
    assert.ok(await page.locator('#print-root .receipt').isVisible());
    assert.ok(!(await page.locator('.shell').isVisible()));
    await shot(page, 'print');
    await page.emulateMedia({ media: 'screen' });
  }
  await dialog.getByRole('button', { name: 'New order' }).click();
  await cart.getByText('No items yet').waitFor();
  step('cart, change, checkout, receipt, printing, cart cleared');

  const expectStats = async (p, sales, orders) => {
    await p.waitForFunction(([o]) => document.querySelectorAll('.stats strong')[1]?.textContent === String(o), [orders]);
    assert.equal(await stat(p, "Today's sales"), Math.round(sales * 100) / 100);
  };
  if (other) await expectStats(other, before.sales + 19.9, before.orders + 1);
  await go(page, 'Dashboard');
  await expectStats(page, before.sales + 19.9, before.orders + 1);
  await page.locator('.table').getByText(number).waitFor();
  step('dashboard updated, on a second register too');

  await go(page, 'Inventory');
  await page.locator('.inventory-grid').waitFor();
  assert.equal(await levelText(page, 'Coffee Beans'), '8.33 kg'); // 2 x (18 x 1.5 + 9) = 72 g
  assert.equal(await levelText(page, 'Soy Milk'), '4.69 L'); // 2 x 170 x 1.5 = 510 ml
  assert.equal(await levelText(page, 'Croissants'), '20 pcs');
  await page.getByRole('button', { name: 'History of Soy Milk' }).click();
  await dialog.getByText(number).waitFor();
  await shot(page, 'stock-history');
  await dialog.getByRole('button', { name: 'Close' }).click();
  step('inventory deducted by recipe, and logged');

  await page.getByRole('button', { name: 'Add item' }).click();
  await dialog.getByLabel('Ingredient name').fill('Honey');
  await dialog.getByLabel('Category').fill('Syrups');
  await dialog.getByLabel('Measurement unit').selectOption('ml');
  await dialog.getByLabel('Current stock').fill('100');
  await dialog.getByLabel('Minimum stock').fill('200');
  await dialog.getByLabel('Full stock').fill('1000');
  await dialog.getByRole('button', { name: 'Add item' }).click();
  const honey = page.locator('[data-item="Honey"]');
  await honey.getByText('Low stock').waitFor();
  await honey.getByRole('button', { name: 'Restock' }).click();
  await dialog.getByRole('button', { name: 'Add stock' }).click();
  await honey.getByText('In stock').waitFor();
  await honey.getByRole('button', { name: 'Edit Honey' }).click();
  await dialog.getByLabel('Current stock').fill('0');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await honey.getByText('Out of stock').waitFor();
  await honey.getByRole('button', { name: 'Delete Honey' }).click();
  await dialog.getByRole('button', { name: 'Delete item' }).click();
  await honey.waitFor({ state: 'detached' });
  step('inventory add, restock, edit, delete');

  await go(page, 'Order History');
  await page.getByLabel('Search orders').fill(number);
  await page.getByText('1 order,').waitFor();
  await page.getByLabel('Search orders').fill('');
  await page.getByRole('button', { name: 'Last 7 days' }).click();
  await page.getByLabel('Payment method').selectOption('gcash');
  await page.waitForFunction(() => { const c = [...document.querySelectorAll('td.how')]; return c.length && c.every((x) => x.textContent === 'GCash'); });
  await shot(page, 'orders');
  if (!process.env.BASE_URL) {
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export CSV' }).click()]);
    const rows = readFileSync(await download.path(), 'utf8').trim().split('\r\n').length - 1;
    assert.equal(rows, Number((await page.locator('.page-head p').innerText()).split(' ')[0].replace(',', '')));
  }
  await page.getByRole('button', { name: 'Next page' }).click();
  await page.getByText(/^21 to/).waitFor();
  await page.getByLabel('Payment method').selectOption('');
  await page.getByLabel('Search orders').fill(number);
  await page.getByText('1 order,').waitFor();
  await page.getByRole('button', { name: `View order ${number}` }).click();
  await dialog.getByRole('button', { name: 'Void' }).click();
  await dialog.getByRole('button', { name: 'Void order' }).click();
  await dialog.getByText('VOIDED', { exact: true }).waitFor();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await go(page, 'Dashboard');
  await expectStats(page, before.sales, before.orders);
  step('history search, filters, paging, CSV, void');

  await page.getByRole('switch', { name: 'Dark mode' }).click();
  await shot(page, 'dashboard-dark');
  await go(page, 'New Order');
  await page.locator('.product').first().click();
  await shot(page, 'customize-dark');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: /account menu/ }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByRole('heading', { name: 'Sign in' }).waitFor();
  step('dark mode, sign out');

  await signIn(page, 'Cashier');
  await go(page, 'Inventory');
  await page.locator('.inventory-grid').waitFor();
  assert.equal(await page.getByRole('button', { name: 'Restock' }).count(), 0);
  assert.equal(await page.getByRole('button', { name: 'Add item' }).count(), 0);
  step('cashier has no inventory controls');

}

async function devices() {
  for (const [name, viewport] of [['tablet', { width: 1024, height: 768 }], ['small-tablet', { width: 768, height: 1024 }], ['phone', { width: 390, height: 844 }], ['small-phone', { width: 360, height: 640 }]].filter(([n]) => wants(n))) {
    const p = await newPage({ viewport, hasTouch: true });
    await signIn(p, 'Admin');
    for (const [link, ready] of [['Dashboard', '.stats'], ['New Order', '.product'], ['Order', '.table'], ['Inventory', '.inventory-grid']]) {
      await p.locator(`.sidebar nav a[title^="${link}"]`).click();
      await p.locator(ready).first().waitFor();
      const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(wide <= 0, `${name} ${link} overflows by ${wide}px`);
      await shot(p, `${name}-${link.toLowerCase().replace(' ', '-')}`);
    }
    await p.locator('.sidebar nav a[title="New Order"]').click();
    await p.locator('.product', { hasText: 'Stone-ground' }).click();
    await shot(p, `${name}-customize`);
    await p.getByRole('button', { name: /Add to Order/ }).click();
    if (viewport.width < 861) await p.getByRole('button', { name: /View order/ }).click();
    await p.getByRole('radio', { name: 'Credit Card' }).click();
    await shot(p, `${name}-cart`);
    await p.getByRole('button', { name: /Place Order/ }).click();
    await p.getByRole('heading', { name: 'Order complete' }).waitFor();
    await p.context().close();
    step(`${name} checkout`);
  }
}

try {
  if (wants('desktop')) await desktop();
  await devices();
  assert.deepEqual(problems, []);
  console.log('All browser checks passed');
} finally {
  await browser.close();
  server?.closeAllConnections();
  server?.close();
}
