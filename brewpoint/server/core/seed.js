import { unitPrice } from '../../shared/pos.js';
import { hashPassword } from './auth.js';
import { loadCatalog } from './catalog.js';
import { insertOrder } from './orders.js';
import { SCHEMA } from './schema.js';
import { addDays, businessDate, businessTime, toInstant } from './time.js';

// key: [name, category, unit, stock, minimum, full]
const INVENTORY = {
  beans: ['Coffee Beans', 'Coffee & Tea', 'g', 8400, 2000, 10000],
  black: ['Earl Grey Tea Bags', 'Coffee & Tea', 'pcs', 84, 30, 100],
  green: ['Green Tea Bags', 'Coffee & Tea', 'pcs', 71, 30, 100],
  chamomile: ['Chamomile Tea Bags', 'Coffee & Tea', 'pcs', 46, 20, 80],
  chai: ['Chai Concentrate', 'Coffee & Tea', 'ml', 2800, 900, 4000],
  milk: ['Whole Milk', 'Milk', 'ml', 18000, 6000, 24000],
  oat: ['Oat Milk', 'Milk', 'ml', 1900, 2000, 8000],
  soy: ['Soy Milk', 'Milk', 'ml', 5200, 2000, 8000],
  condensed: ['Condensed Milk', 'Milk', 'ml', 2600, 800, 4000],
  whip: ['Whipped Cream', 'Milk', 'g', 1500, 500, 2500],
  matcha: ['Matcha Powder', 'Powders', 'g', 240, 250, 1000],
  choc: ['Chocolate Powder', 'Powders', 'g', 2100, 500, 3000],
  frappe: ['Frappe Base', 'Powders', 'g', 3200, 800, 4000],
  sugar: ['Sugar', 'Powders', 'g', 6400, 1500, 8000],
  chips: ['Chocolate Chips', 'Powders', 'g', 1100, 300, 1500],
  crumbs: ['Cookie Crumbs', 'Powders', 'g', 900, 250, 1500],
  vanilla: ['Vanilla Syrup', 'Syrups', 'ml', 2300, 750, 3000],
  caramel: ['Caramel Syrup', 'Syrups', 'ml', 2650, 750, 3000],
  hazelnut: ['Hazelnut Syrup', 'Syrups', 'ml', 380, 500, 3000],
  strawberry: ['Strawberry Puree', 'Syrups', 'ml', 1400, 500, 2500],
  ube: ['Ube Syrup', 'Syrups', 'ml', 1300, 400, 2000],
  lemon: ['Lemon Juice', 'Syrups', 'ml', 1200, 300, 1500],
  ice: ['Ice', 'Supplies', 'g', 24000, 6000, 30000],
  cup: ['Paper Cups', 'Supplies', 'pcs', 420, 150, 600],
  cold: ['Cold Cups', 'Supplies', 'pcs', 360, 150, 600],
  lid: ['Cup Lids', 'Supplies', 'pcs', 690, 250, 1000],
  straw: ['Straws', 'Supplies', 'pcs', 540, 200, 800],
  bag: ['Pastry Bags', 'Supplies', 'pcs', 260, 100, 400],
  box: ['Takeaway Boxes', 'Supplies', 'pcs', 130, 50, 200],
  croissant: ['Croissants', 'Bakery', 'pcs', 22, 8, 30],
  chocCroissant: ['Chocolate Croissants', 'Bakery', 'pcs', 14, 5, 20],
  muffin: ['Blueberry Muffins', 'Bakery', 'pcs', 12, 5, 20],
  roll: ['Cinnamon Rolls', 'Bakery', 'pcs', 11, 4, 16],
  cheesecake: ['Cheesecake Slices', 'Bakery', 'pcs', 10, 4, 12],
  banana: ['Banana Bread Slices', 'Bakery', 'pcs', 0, 4, 16],
  cookie: ['Chocolate Chip Cookies', 'Bakery', 'pcs', 26, 10, 40],
  bread: ['Sourdough Slices', 'Kitchen', 'pcs', 38, 12, 48],
  tortilla: ['Flour Tortillas', 'Kitchen', 'pcs', 18, 6, 24],
  ham: ['Smoked Ham', 'Kitchen', 'g', 1200, 400, 2000],
  turkey: ['Roast Turkey', 'Kitchen', 'g', 1100, 400, 2000],
  cheese: ['Cheddar Cheese', 'Kitchen', 'g', 1500, 500, 2500],
  egg: ['Eggs', 'Kitchen', 'pcs', 48, 18, 60],
  avocado: ['Avocados', 'Kitchen', 'pcs', 14, 5, 20],
  tuna: ['Tuna', 'Kitchen', 'g', 900, 300, 1500],
  pesto: ['Basil Pesto', 'Kitchen', 'ml', 600, 150, 1000],
};

const CUSTOMIZATIONS = [
  { code: 's', kind: 'size', name: 'Small', price: 0, factor: 1 },
  { code: 'm', kind: 'size', name: 'Medium', price: 50, factor: 1.25 },
  { code: 'l', kind: 'size', name: 'Large', price: 100, factor: 1.5 },
  { code: 'hot', kind: 'temperature', name: 'Hot', price: 0 },
  { code: 'iced', kind: 'temperature', name: 'Iced', price: 0 },
  { code: 'shot', kind: 'addon', name: 'Extra Shot', price: 50, uses: { beans: 9 } },
  { code: 'soy', kind: 'addon', group: 'milk', name: 'Soy Milk', price: 60, swap: ['milk', 'soy'] },
  { code: 'oat', kind: 'addon', group: 'milk', name: 'Oat Milk', price: 70, swap: ['milk', 'oat'] },
  { code: 'vanilla', kind: 'addon', name: 'Vanilla Syrup', price: 40, uses: { vanilla: 15 } },
  { code: 'caramel', kind: 'addon', name: 'Caramel Syrup', price: 40, uses: { caramel: 15 } },
  { code: 'hazelnut', kind: 'addon', name: 'Hazelnut Syrup', price: 40, uses: { hazelnut: 15 } },
  { code: 'whip', kind: 'addon', name: 'Whipped Cream', price: 50, uses: { whip: 20 } },
];

const SIZES = ['s', 'm', 'l'];
const SYRUPS = ['vanilla', 'caramel', 'hazelnut'];
const MILKY = [...SIZES, 'shot', 'soy', 'oat', ...SYRUPS, 'whip'];
const STRONG = [...SIZES, 'shot', ...SYRUPS];
const SWEET = [...SIZES, 'soy', 'oat', 'vanilla', 'whip'];
const BOTH = ['hot', 'iced'];

// liquid ingredients scale with size, `fixed` ones do not
const drink = (category, name, icon, price, popularity, description, temps, options, liquid, fixed = {}) => ({
  category, name, icon, price, popularity, description, options: [...temps, ...options], liquid, fixed, temps,
});
const item = (category, name, icon, price, popularity, description, fixed) => ({
  category, name, icon, price, popularity, description, options: [], liquid: {}, fixed, temps: [],
});

const PRODUCTS = [
  drink('coffee', 'Espresso', 'espresso', 250, 5, 'A rich double shot with a golden crema', ['hot'], ['shot'], {}, { beans: 18, sugar: 4 }),
  drink('coffee', 'Americano', 'coffee', 300, 11, 'Espresso lengthened with water, clean and bold', BOTH, STRONG, { beans: 18 }, { sugar: 5 }),
  drink('coffee', 'Cappuccino', 'coffee', 375, 10, 'Espresso under a thick layer of milk foam', BOTH, MILKY, { beans: 18, milk: 150 }, { sugar: 5 }),
  drink('coffee', 'Cafe Latte', 'coffee', 395, 14, 'Smooth espresso with silky steamed milk', BOTH, MILKY, { beans: 18, milk: 220 }, { sugar: 5 }),
  drink('coffee', 'Flat White', 'coffee', 395, 6, 'Velvety microfoam over a ristretto double', ['hot'], MILKY, { beans: 20, milk: 160 }),
  drink('coffee', 'Caramel Macchiato', 'coffee', 450, 10, 'Vanilla milk marked with espresso and caramel', BOTH, MILKY, { beans: 18, milk: 210, vanilla: 10, caramel: 15 }),
  drink('coffee', 'Spanish Latte', 'coffee', 450, 12, 'Espresso with fresh and condensed milk', BOTH, MILKY, { beans: 18, milk: 170, condensed: 30 }),
  drink('coffee', 'Vanilla Latte', 'coffee', 435, 6, 'Cafe latte sweetened with vanilla', BOTH, MILKY, { beans: 18, milk: 210, vanilla: 20 }),
  drink('coffee', 'Hazelnut Latte', 'coffee', 435, 3, 'Cafe latte with roasted hazelnut', BOTH, MILKY, { beans: 18, milk: 210, hazelnut: 20 }),
  drink('coffee', 'Mocha', 'coffee', 460, 6, 'Espresso, dark chocolate and steamed milk', BOTH, MILKY, { beans: 18, milk: 200, choc: 20 }, { whip: 15 }),
  drink('coffee', 'Cold Brew', 'glass', 400, 9, 'Steeped for 18 hours, low acid and smooth', ['iced'], STRONG, { beans: 24 }),
  drink('non-coffee', 'Matcha Latte', 'leaf', 475, 8, 'Stone-ground matcha whisked into milk', BOTH, [...SWEET, 'shot'], { matcha: 4, milk: 220 }, { sugar: 8 }),
  drink('non-coffee', 'Chocolate', 'mug', 400, 5, 'Dark chocolate melted into creamy milk', BOTH, [...SWEET, 'hazelnut'], { choc: 28, milk: 230 }),
  drink('non-coffee', 'Ube Latte', 'glass', 465, 4, 'Purple yam and milk, nutty and sweet', BOTH, [...SWEET, 'shot'], { ube: 30, milk: 210 }),
  drink('non-coffee', 'Strawberry Milk', 'milk', 425, 3, 'Crushed strawberries over cold milk', ['iced'], SWEET, { strawberry: 45, milk: 200 }),
  drink('non-coffee', 'Vanilla Steamer', 'mug', 350, 1, 'Steamed milk with vanilla, no caffeine', ['hot'], SWEET, { milk: 240, vanilla: 20 }),
  drink('tea', 'Earl Grey', 'tea', 275, 3, 'Black tea scented with bergamot', BOTH, SIZES, {}, { black: 1, sugar: 5 }),
  drink('tea', 'Green Tea', 'tea', 275, 3, 'Light, grassy and gently steamed', BOTH, SIZES, {}, { green: 1 }),
  drink('tea', 'Chamomile', 'flower', 275, 1, 'Calming whole-flower herbal tea', ['hot'], SIZES, {}, { chamomile: 1 }),
  drink('tea', 'Chai Latte', 'tea', 425, 4, 'Spiced black tea with steamed milk', BOTH, [...SWEET, 'shot'], { chai: 100, milk: 140 }),
  drink('tea', 'Iced Lemon Tea', 'citrus', 325, 4, 'Black tea shaken with fresh lemon', ['iced'], SIZES, { lemon: 20 }, { black: 1, sugar: 15 }),
  drink('frappes', 'Caramel Frappe', 'frappe', 510, 5, 'Coffee and caramel blended with ice', ['iced'], MILKY, { beans: 14, milk: 120, frappe: 30, caramel: 25 }, { whip: 20 }),
  drink('frappes', 'Mocha Frappe', 'frappe', 510, 3, 'Coffee and chocolate blended with ice', ['iced'], MILKY, { beans: 14, milk: 120, frappe: 30, choc: 20 }, { whip: 20 }),
  drink('frappes', 'Java Chip Frappe', 'frappe', 535, 4, 'Mocha frappe with crunchy chocolate chips', ['iced'], MILKY, { beans: 14, milk: 120, frappe: 30, choc: 15, chips: 25 }, { whip: 20 }),
  drink('frappes', 'Matcha Frappe', 'frappe', 535, 2, 'Matcha and milk blended with ice', ['iced'], SWEET, { matcha: 5, milk: 130, frappe: 30 }, { whip: 20 }),
  drink('frappes', 'Cookies & Cream Frappe', 'frappe', 525, 3, 'Cookie crumbs blended with sweet cream', ['iced'], SWEET, { crumbs: 30, milk: 130, frappe: 30 }, { whip: 20 }),
  item('pastries', 'Croissant', 'croissant', 295, 11, 'All-butter layers, baked this morning', { croissant: 1, bag: 1 }),
  item('pastries', 'Chocolate Croissant', 'croissant', 350, 7, 'Butter pastry around dark chocolate', { chocCroissant: 1, bag: 1 }),
  item('pastries', 'Blueberry Muffin', 'muffin', 325, 5, 'Soft crumb, bursting with blueberries', { muffin: 1, bag: 1 }),
  item('pastries', 'Cinnamon Roll', 'donut', 375, 4, 'Soft swirl with cream cheese glaze', { roll: 1, bag: 1 }),
  item('pastries', 'Cheesecake', 'cake', 495, 4, 'New York style on a biscuit base', { cheesecake: 1, box: 1 }),
  item('pastries', 'Banana Bread', 'cake', 300, 2, 'Moist, toasted slice with walnuts', { banana: 1, bag: 1 }),
  item('pastries', 'Chocolate Chip Cookie', 'cookie', 225, 6, 'Crisp edges and a chewy middle', { cookie: 1, bag: 1 }),
  item('food', 'Ham & Cheese Croissant', 'croissant', 595, 4, 'Toasted croissant, smoked ham, cheddar', { croissant: 1, ham: 50, cheese: 30, box: 1 }),
  item('food', 'Turkey Pesto Panini', 'sandwich', 750, 3, 'Roast turkey, basil pesto, sourdough', { bread: 2, turkey: 80, pesto: 20, cheese: 25, box: 1 }),
  item('food', 'Tuna Melt', 'sandwich', 695, 2, 'Tuna and melted cheddar on sourdough', { bread: 2, tuna: 90, cheese: 35, box: 1 }),
  item('food', 'Avocado Toast', 'salad', 695, 3, 'Smashed avocado and egg on sourdough', { bread: 2, avocado: 1, egg: 1, box: 1 }),
  item('food', 'Breakfast Burrito', 'egg', 675, 3, 'Scrambled egg, ham and cheddar wrap', { tortilla: 1, egg: 2, ham: 40, cheese: 30, box: 1 }),
];

const CATEGORIES = [
  ['coffee', 'Coffee'], ['non-coffee', 'Non-Coffee'], ['tea', 'Tea'],
  ['frappes', 'Frappes'], ['pastries', 'Pastries'], ['food', 'Food'],
];
const USERS = [
  ['Maya Reyes', 'admin', 'admin', 'brewpoint-admin'],
  ['Leo Santos', 'cashier', 'cashier', 'brewpoint-cashier'],
];

/** Small deterministic generator so every fresh install gets the same history. */
function random(seed) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seedOrders(db, { tz, instant, userIds }) {
  const rnd = random(20260);
  const pick = (weights) => {
    let r = rnd() * weights.reduce((a, b) => a + b, 0);
    return weights.findIndex((w) => (r -= w) < 0);
  };
  const catalog = loadCatalog(db);
  const menu = PRODUCTS.map((p) => ({ ...p, product: catalog.products.find((c) => c.name === p.name) }));
  const byCode = new Map(catalog.customizations.map((c) => [c.code, c]));
  // Opening hours 7:00 to 21:00, with a morning peak and an afternoon bump.
  const hourly = [8, 13, 12, 9, 6, 7, 7, 6, 8, 7, 5, 4, 3, 2];
  const today = businessDate(instant, tz);
  const [h, m] = businessTime(instant, tz).split(':').map(Number);
  const cutoff = h * 60 + m;

  for (let back = 13; back >= 0; back--) {
    const day = addDays(today, -back);
    const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
    const count = Math.round((weekday === 0 || weekday === 6 ? 52 : 38) * (0.85 + rnd() * 0.3) * (back < 7 ? 1.06 : 1));
    const minutes = Array.from({ length: count }, () => 420 + pick(hourly) * 60 + Math.floor(rnd() * 60)).sort((a, b) => a - b);
    let n = 0;
    for (const minute of minutes) {
      const lines = Array.from({ length: 1 + pick([55, 30, 12, 3]) }, () => {
        const p = menu[pick(menu.map((x) => x.popularity))];
        const codes = [];
        if (p.temps.length) codes.push(p.temps.length > 1 ? (rnd() < 0.45 ? 'hot' : 'iced') : p.temps[0]);
        if (p.options.includes('s')) codes.push(SIZES[pick([35, 42, 23])]);
        const extras = p.options.filter((c) => byCode.get(c).kind === 'addon');
        if (extras.length && rnd() < 0.3) codes.push(extras[Math.floor(rnd() * extras.length)]);
        const selected = codes.map((c) => byCode.get(c));
        return { product: p.product, selected, quantity: 1 + pick([86, 12, 2]), unitPriceCents: unitPrice(p.product, selected) };
      });
      const method = ['cash', 'gcash', 'card'][pick([38, 34, 28])];
      const voided = rnd() < 0.012;
      if (back === 0 && minute >= cutoff) continue;
      n++;
      insertOrder(db, {
        orderNumber: `BP-${day.slice(2).replaceAll('-', '')}-${String(n).padStart(4, '0')}`,
        userId: userIds[pick([25, 75])], status: voided ? 'voided' : 'completed', lines,
        total: lines.reduce((s, l) => s + l.unitPriceCents * l.quantity, 0),
        instant: toInstant(day, minute, tz), tz,
        payment: { method, provider: 'simulated', reference: `DEMO-${day.replaceAll('-', '')}-${n}` },
      });
    }
  }
}

/** Creates and fills an empty database. Does nothing on an existing one. */
export async function initDatabase(db, { tz, now = () => new Date(), demoOrders = true }) {
  if (db.get('PRAGMA user_version').user_version > 0) return false;
  const hashes = await Promise.all(USERS.map((u) => hashPassword(u[3])));
  const instant = now();
  const at = instant.toISOString();
  db.tx(() => {
    db.exec(SCHEMA);
    const userIds = USERS.map(([name, username, role, password], i) =>
      db.run('INSERT INTO users (name, username, password_hash, role, demo_password, created_at) VALUES (?,?,?,?,?,?)',
        [name, username, hashes[i], role, password, at]).id);

    const inv = {};
    for (const [key, v] of Object.entries(INVENTORY)) {
      inv[key] = db.run(
        'INSERT INTO inventory (name, category, unit, stock, min_stock, full_stock, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)', [...v, at, at]).id;
      db.run(`INSERT INTO inventory_transactions (inventory_id, user_id, type, quantity_change, stock_after, note, created_at)
              VALUES (?,?,'opening',?,?,'Opening count',?)`, [inv[key], userIds[0], v[3], v[3], at]);
    }
    const cust = {};
    CUSTOMIZATIONS.forEach((c, i) => {
      cust[c.code] = db.run(
        `INSERT INTO customizations (code, kind, group_code, name, price_cents, size_factor, replaces_inventory_id, replacement_inventory_id, sort)
         VALUES (?,?,?,?,?,?,?,?,?)`,
        [c.code, c.kind, c.kind === 'addon' ? (c.group ?? null) : c.kind, c.name, c.price, c.factor ?? null,
          c.swap ? inv[c.swap[0]] : null, c.swap ? inv[c.swap[1]] : null, i]).id;
      for (const [k, q] of Object.entries(c.uses ?? {}))
        db.run('INSERT INTO customization_ingredients VALUES (?,?,?)', [cust[c.code], inv[k], q]);
    });
    const cats = Object.fromEntries(CATEGORIES.map(([slug, name], i) =>
      [slug, db.run('INSERT INTO categories (slug, name, sort) VALUES (?,?,?)', [slug, name, i]).id]));

    PRODUCTS.forEach((p, i) => {
      const { id } = db.run('INSERT INTO products (category_id, name, description, icon, price_cents, sort) VALUES (?,?,?,?,?,?)',
        [cats[p.category], p.name, p.description, p.icon, p.price, i]);
      for (const code of p.options) db.run('INSERT INTO product_customizations VALUES (?,?)', [id, cust[code]]);
      const recipe = (key, qty, scales, temperature) =>
        db.run('INSERT INTO product_recipes (product_id, inventory_id, quantity, scales_with_size, temperature) VALUES (?,?,?,?,?)',
          [id, inv[key], qty, scales ? 1 : 0, temperature]);
      for (const [k, q] of Object.entries(p.liquid)) recipe(k, q, true, null);
      for (const [k, q] of Object.entries(p.fixed)) recipe(k, q, false, null);
      if (p.temps.length) recipe('lid', 1, false, null);
      if (p.temps.includes('hot')) recipe('cup', 1, false, 'hot');
      if (p.temps.includes('iced')) {
        recipe('cold', 1, false, 'iced');
        recipe('straw', 1, false, 'iced');
        recipe('ice', 150, true, 'iced');
      }
    });
    if (demoOrders) seedOrders(db, { tz, instant, userIds });
  });
  return true;
}
