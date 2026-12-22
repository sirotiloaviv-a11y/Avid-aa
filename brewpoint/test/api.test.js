import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { createApi } from '../server/core/api.js';
import { initDatabase } from '../server/core/seed.js';
import { openDatabase } from '../server/db.js';

const TZ = 'Asia/Manila';
let db, api, admin, cashier, catalog, clock;

const call = (method, path, body, token = cashier) => {
  const [p, q] = path.split('?');
  return api.handle({ method, path: p, query: Object.fromEntries(new URLSearchParams(q)), body: body ?? (method === 'GET' ? undefined : {}), token });
};
const ok = async (...args) => {
  const r = await call(...args);
  assert.ok(r.status < 300, JSON.stringify(r.json));
  return r.json?.data ?? r.text;
};
const fails = async (status, code, ...args) => {
  const r = await call(...args);
  assert.equal(r.status, status, JSON.stringify(r.json));
  assert.equal(r.json.error.code, code);
  return r.json.error;
};
const product = (name) => catalog.products.find((p) => p.name === name);
const opts = (...codes) => codes.map((c) => catalog.customizations.find((x) => x.code === c).id);
const line = (name, codes = [], quantity = 1) => ({ productId: product(name).id, customizationIds: opts(...codes), quantity });
const stock = (name) => db.get('SELECT stock FROM inventory WHERE name = ? AND deleted_at IS NULL', [name]).stock;
const setStock = (name, n) => db.run('UPDATE inventory SET stock = ? WHERE name = ?', [n, name]);
const order = (items, extra = {}) => ({ items, paymentMethod: 'cash', ...extra });
const snapshot = () => JSON.stringify([
  db.all('SELECT id, stock FROM inventory'), ...['orders', 'order_items', 'payments', 'inventory_transactions'].map((t) => db.get(`SELECT COUNT(*) AS n FROM ${t}`)),
]);

beforeEach(async () => {
  clock = new Date('2026-03-10T07:30:00Z'); // 15:30 in Manila
  db = openDatabase(':memory:');
  await initDatabase(db, { tz: TZ, now: () => clock });
  api = createApi({ db, tz: TZ, now: () => clock });
  const login = async (u) => (await api.handle({ method: 'POST', path: '/api/auth/login', body: { username: u, password: `brewpoint-${u}` } })).setToken;
  [admin, cashier] = [await login('admin'), await login('cashier')];
  catalog = await ok('GET', '/api/catalog');
});

test('menu: at least 30 products, each with a recipe', () => {
  assert.ok(catalog.products.length >= 30);
  for (const p of catalog.products) assert.ok(p.recipe.length, p.name);
});

test('order: server prices it and deducts size, temperature, milk swap and add-ons', async () => {
  const before = Object.fromEntries(['Coffee Beans', 'Whole Milk', 'Oat Milk', 'Vanilla Syrup', 'Cold Cups', 'Paper Cups', 'Cup Lids', 'Ice'].map((n) => [n, stock(n)]));
  const o = await ok('POST', '/api/orders', order([line('Cafe Latte', ['l', 'iced', 'shot', 'oat', 'vanilla'], 2)]));
  assert.equal(o.totalCents, 2 * (395 + 100 + 50 + 70 + 40));
  assert.match(o.orderNumber, /^BP-260310-\d{4}$/);
  const used = (n) => Math.round((before[n] - stock(n)) * 1000) / 1000;
  assert.equal(used('Coffee Beans'), 2 * (18 * 1.5 + 9));
  assert.equal(used('Oat Milk'), 2 * 220 * 1.5);
  assert.equal(used('Whole Milk'), 0);
  assert.equal(used('Vanilla Syrup'), 30);
  assert.equal(used('Cold Cups'), 2);
  assert.equal(used('Paper Cups'), 0);
  assert.equal(used('Cup Lids'), 2);
  assert.equal(used('Ice'), 450);
});

test('order: a client-supplied price is ignored, a stale total is refused', async () => {
  const o = await ok('POST', '/api/orders', order([{ ...line('Croissant'), unitPriceCents: 1, priceCents: 1 }]));
  assert.equal(o.totalCents, 295);
  await fails(409, 'PRICE_CHANGED', 'POST', '/api/orders', order([line('Croissant')], { expectedTotalCents: 1 }));
});

test('order: refused as a whole when any ingredient is short, with nothing written', async () => {
  setStock('Cheesecake Slices', 1);
  const before = snapshot();
  // Two separate lines, each fine alone, but not together.
  const e = await fails(409, 'INSUFFICIENT_STOCK', 'POST', '/api/orders', order([line('Croissant'), line('Cheesecake'), line('Cheesecake')]));
  assert.deepEqual(e.details.items.map((i) => [i.name, i.needed, i.available]), [['Cheesecake Slices', 2, 1]]);
  assert.equal(snapshot(), before);
});

test('order: a failure part-way through rolls everything back', async () => {
  db.exec(`CREATE TRIGGER boom BEFORE INSERT ON inventory_transactions WHEN NEW.quantity_change = -1 AND NEW.type = 'sale'
           BEGIN SELECT RAISE(ABORT, 'disk trouble'); END`);
  const before = snapshot();
  const quiet = createApi({ db, tz: TZ, now: () => clock, onError() {} });
  const r = await quiet.handle({ method: 'POST', path: '/api/orders', body: order([line('Cafe Latte', ['s', 'hot'])]), token: cashier });
  assert.equal(r.status, 500);
  assert.equal(snapshot(), before);
});

test('order: concurrent checkouts cannot oversell, numbers stay unique', async () => {
  setStock('Cheesecake Slices', 3);
  const rs = await Promise.all(Array.from({ length: 8 }, () => call('POST', '/api/orders', order([line('Cheesecake')]))));
  const good = rs.filter((r) => r.status === 201);
  assert.equal(good.length, 3);
  assert.equal(new Set(good.map((r) => r.json.data.orderNumber)).size, 3);
  assert.equal(stock('Cheesecake Slices'), 0);
});

test('order: retrying the same request does not charge twice', async () => {
  const body = order([line('Croissant')], { clientRequestId: 'abc' });
  const before = stock('Croissants');
  const [a, b] = [await ok('POST', '/api/orders', body), await ok('POST', '/api/orders', body)];
  assert.equal(a.id, b.id);
  assert.equal(stock('Croissants'), before - 1);
});

test('order: invalid input is rejected', async () => {
  const bad = (items, extra) => fails(400, 'VALIDATION_ERROR', 'POST', '/api/orders', order(items, extra));
  await bad([]);
  await bad([{ productId: 9999, quantity: 1 }]);
  await bad([line('Croissant', [], 0)]);
  await bad([line('Croissant', [], -2)]);
  await bad([line('Croissant', [], 1.5)]);
  await bad([line('Croissant', ['m'])]);
  await bad([line('Cafe Latte', ['hot'])]);
  await bad([line('Cafe Latte', ['s', 'm', 'hot'])]);
  await bad([line('Cafe Latte', ['s', 'hot', 'soy', 'oat'])]);
  await bad([line('Cafe Latte', ['s', 'hot', 'shot', 'shot'])]);
  await bad([line('Cold Brew', ['s', 'hot'])]);
  await bad([line('Croissant')], { paymentMethod: 'bitcoin' });
  await bad([line('Croissant')], { tenderedCents: 100 });
});

test('cash: change is calculated', async () => {
  const o = await ok('POST', '/api/orders', order([line('Croissant')], { tenderedCents: 500 }));
  assert.equal(o.payment.changeCents, 205);
});

test('dashboard: moves with each order and each void', async () => {
  const a = await ok('GET', '/api/dashboard');
  const o = await ok('POST', '/api/orders', order([line('Croissant', [], 2)]));
  const b = await ok('GET', '/api/dashboard');
  assert.equal(b.today.orders, a.today.orders + 1);
  assert.equal(b.today.salesCents, a.today.salesCents + 590);
  assert.equal(b.today.averageCents, Math.round(b.today.salesCents / b.today.orders));
  assert.equal(b.week.at(-1).salesCents, b.today.salesCents);
  assert.equal(b.recentOrders[0].orderNumber, o.orderNumber);
  await ok('POST', `/api/orders/${o.id}/void`, {}, admin);
  assert.equal((await ok('GET', '/api/dashboard')).today.salesCents, a.today.salesCents);
});

test('void: returns exactly what was used, once, admin only', async () => {
  const before = db.all('SELECT id, stock FROM inventory');
  const o = await ok('POST', '/api/orders', order([line('Mocha', ['m', 'hot', 'soy', 'whip'], 3)]));
  await fails(403, 'FORBIDDEN', 'POST', `/api/orders/${o.id}/void`);
  const v = await ok('POST', `/api/orders/${o.id}/void`, {}, admin);
  assert.equal(v.payment.status, 'refunded');
  assert.deepEqual(db.all('SELECT id, stock FROM inventory'), before);
  await fails(409, 'ALREADY_VOIDED', 'POST', `/api/orders/${o.id}/void`, {}, admin);
});

test('business day follows the shop time zone', async () => {
  clock = new Date('2026-03-10T15:59:00Z');
  assert.match((await ok('POST', '/api/orders', order([line('Croissant')]))).orderNumber, /^BP-260310-/);
  clock = new Date('2026-03-10T16:01:00Z'); // past midnight in Manila
  assert.equal((await ok('POST', '/api/orders', order([line('Croissant')]))).orderNumber, 'BP-260311-0001');
  assert.equal((await ok('GET', '/api/dashboard')).today.orders, 1);
});

test('history: search, filters, paging and CSV agree', async () => {
  const o = await ok('POST', '/api/orders', order([line('Tuna Melt')], { paymentMethod: 'gcash', notes: '=HYPERLINK("x"), please' }));
  assert.equal((await ok('GET', `/api/orders?search=${o.orderNumber}`)).count, 1);
  assert.equal((await ok('GET', '/api/orders?search=%25')).count, 0);
  const all = await ok('GET', '/api/orders');
  assert.equal(all.orders.length, 20);
  const parts = await Promise.all(['cash', 'gcash', 'card'].map((p) => ok('GET', `/api/orders?payment=${p}`)));
  assert.equal(parts.reduce((n, p) => n + p.count, 0), all.count);
  const day = await ok('GET', '/api/orders?from=2026-03-10&to=2026-03-10');
  assert.ok(day.count > 0 && day.orders.every((x) => x.businessDate === '2026-03-10'));
  const csv = await ok('GET', '/api/orders/export?from=2026-03-10&to=2026-03-10');
  assert.equal(csv.trim().split('\r\n').length, day.count + 1);
  assert.ok(csv.includes(`"'=HYPERLINK(""x""), please"`));
  await fails(400, 'VALIDATION_ERROR', 'GET', '/api/orders?from=yesterday');
  await fails(400, 'VALIDATION_ERROR', 'GET', '/api/orders?from=2026-03-10&to=2026-03-01');
});

test('inventory: admin can add, edit, restock and delete, and it is logged', async () => {
  const body = { name: 'Honey', category: 'Syrups', unit: 'ml', stock: 100, minStock: 50, fullStock: 500 };
  await fails(403, 'FORBIDDEN', 'POST', '/api/inventory', body);
  const item = await ok('POST', '/api/inventory', body, admin);
  await fails(409, 'NAME_TAKEN', 'POST', '/api/inventory', { ...body, name: 'honey' }, admin);
  await fails(400, 'VALIDATION_ERROR', 'POST', '/api/inventory', { ...body, name: 'X', stock: -1 }, admin);
  assert.equal((await ok('POST', `/api/inventory/${item.id}/restock`, { quantity: 25 }, admin)).stock, 125);
  await fails(400, 'VALIDATION_ERROR', 'POST', `/api/inventory/${item.id}/restock`, { quantity: 0 }, admin);
  assert.equal((await ok('PUT', `/api/inventory/${item.id}`, { ...body, stock: 40 }, admin)).status, 'low');
  const d = await ok('GET', `/api/inventory/${item.id}`);
  assert.deepEqual(d.transactions.map((t) => [t.type, t.change]), [['adjustment', -85], ['restock', 25], ['opening', 100]]);
  await ok('DELETE', `/api/inventory/${item.id}`, {}, admin);
  await fails(404, 'NOT_FOUND', 'GET', `/api/inventory/${item.id}`);
});

test('inventory: deleting an ingredient in use needs confirmation, then leaves the menu consistent', async () => {
  const { id } = db.get("SELECT id FROM inventory WHERE name = 'Oat Milk'");
  assert.deepEqual((await fails(409, 'ITEM_IN_USE', 'DELETE', `/api/inventory/${id}`, {}, admin)).details.addOns, ['Oat Milk']);
  await ok('DELETE', `/api/inventory/${id}?detach=1`, {}, admin);
  assert.ok(!(await ok('GET', '/api/catalog')).customizations.some((c) => c.code === 'oat'));
  await fails(400, 'VALIDATION_ERROR', 'POST', '/api/orders', order([line('Cafe Latte', ['s', 'hot', 'oat'])]));
  await ok('POST', '/api/orders', order([line('Cafe Latte', ['s', 'hot'])]));
});

test('auth: sign-in is required, sessions end, repeated failures lock', async () => {
  await fails(401, 'UNAUTHENTICATED', 'GET', '/api/dashboard', undefined, 'f'.repeat(64));
  await ok('POST', '/api/auth/password', { currentPassword: 'brewpoint-cashier', newPassword: 'new-password' });
  assert.deepEqual((await ok('GET', '/api/config')).demoAccounts.map((a) => a.username), ['admin']);
  await ok('POST', '/api/auth/logout');
  await fails(401, 'UNAUTHENTICATED', 'GET', '/api/dashboard');
  clock = new Date(clock.getTime() + 13 * 3600_000);
  await fails(401, 'UNAUTHENTICATED', 'GET', '/api/dashboard', undefined, admin);
  for (let i = 0; i < 8; i++) await fails(401, 'INVALID_CREDENTIALS', 'POST', '/api/auth/login', { username: 'cashier', password: 'nope' });
  await fails(429, 'TOO_MANY_ATTEMPTS', 'POST', '/api/auth/login', { username: 'cashier', password: 'new-password' });
});

test('unknown routes and methods give structured errors', async () => {
  await fails(404, 'NOT_FOUND', 'GET', '/api/nope');
  await fails(405, 'METHOD_NOT_ALLOWED', 'DELETE', '/api/catalog');
});
