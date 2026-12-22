import { unitPrice } from '../../shared/pos.js';
import { hashPassword } from './auth.js';
import { loadCatalog } from './catalog.js';
import { insertOrder } from './orders.js';
import { MIGRATIONS, SCHEMA, SCHEMA_VERSION } from './schema.js';
import { addDays, businessDate, businessTime, toInstant } from './time.js';

// key: [name, category, unit, stock, minimum, full]
const INVENTORY = {
  beans: ['פולי קפה', 'קפה ותה', 'g', 8400, 2000, 10000],
  black: ['שקיקי תה ארל גריי', 'קפה ותה', 'pcs', 84, 30, 100],
  green: ['שקיקי תה ירוק', 'קפה ותה', 'pcs', 71, 30, 100],
  chamomile: ['שקיקי קמומיל', 'קפה ותה', 'pcs', 46, 20, 80],
  chai: ['תרכיז צ׳אי', 'קפה ותה', 'ml', 2800, 900, 4000],
  milk: ['חלב מלא', 'חלב', 'ml', 18000, 6000, 24000],
  oat: ['חלב שיבולת שועל', 'חלב', 'ml', 1900, 2000, 8000],
  soy: ['חלב סויה', 'חלב', 'ml', 5200, 2000, 8000],
  condensed: ['חלב מרוכז', 'חלב', 'ml', 2600, 800, 4000],
  whip: ['קצפת', 'חלב', 'g', 1500, 500, 2500],
  matcha: ['אבקת מאצ׳ה', 'אבקות ויבשים', 'g', 240, 250, 1000],
  choc: ['אבקת שוקולד', 'אבקות ויבשים', 'g', 2100, 500, 3000],
  frappe: ['בסיס לפרפה', 'אבקות ויבשים', 'g', 3200, 800, 4000],
  sugar: ['סוכר', 'אבקות ויבשים', 'g', 6400, 1500, 8000],
  chips: ['שבבי שוקולד', 'אבקות ויבשים', 'g', 1100, 300, 1500],
  crumbs: ['פירורי עוגיות', 'אבקות ויבשים', 'g', 900, 250, 1500],
  vanilla: ['סירופ וניל', 'סירופים', 'ml', 2300, 750, 3000],
  caramel: ['סירופ קרמל', 'סירופים', 'ml', 2650, 750, 3000],
  hazelnut: ['סירופ אגוזי לוז', 'סירופים', 'ml', 380, 500, 3000],
  strawberry: ['מחית תותים', 'סירופים', 'ml', 1400, 500, 2500],
  halva: ['ממרח חלבה', 'סירופים', 'ml', 1300, 400, 2000],
  lemon: ['מיץ לימון', 'סירופים', 'ml', 1200, 300, 1500],
  ice: ['קרח', 'ציוד מתכלה', 'g', 24000, 6000, 30000],
  cup: ['כוסות נייר', 'ציוד מתכלה', 'pcs', 420, 150, 600],
  cold: ['כוסות לשתייה קרה', 'ציוד מתכלה', 'pcs', 360, 150, 600],
  lid: ['מכסים לכוסות', 'ציוד מתכלה', 'pcs', 690, 250, 1000],
  straw: ['קשים', 'ציוד מתכלה', 'pcs', 540, 200, 800],
  bag: ['שקיות למאפים', 'ציוד מתכלה', 'pcs', 260, 100, 400],
  box: ['קופסאות טייק אוויי', 'ציוד מתכלה', 'pcs', 130, 50, 200],
  croissant: ['קרואסונים', 'מאפייה', 'pcs', 22, 8, 30],
  chocCroissant: ['קרואסוני שוקולד', 'מאפייה', 'pcs', 14, 5, 20],
  muffin: ['מאפינס אוכמניות', 'מאפייה', 'pcs', 12, 5, 20],
  roll: ['שבלולי קינמון', 'מאפייה', 'pcs', 11, 4, 16],
  cheesecake: ['פרוסות עוגת גבינה', 'מאפייה', 'pcs', 10, 4, 12],
  banana: ['פרוסות עוגת בננות', 'מאפייה', 'pcs', 0, 4, 16],
  cookie: ['עוגיות שוקולד צ׳יפס', 'מאפייה', 'pcs', 26, 10, 40],
  bread: ['פרוסות לחם מחמצת', 'מטבח', 'pcs', 38, 12, 48],
  tortilla: ['טורטיות', 'מטבח', 'pcs', 18, 6, 24],
  halloumi: ['גבינת חלומי', 'מטבח', 'g', 1200, 400, 2000],
  mozzarella: ['גבינת מוצרלה', 'מטבח', 'g', 1100, 400, 2000],
  cheese: ['גבינה צהובה', 'מטבח', 'g', 1500, 500, 2500],
  egg: ['ביצים', 'מטבח', 'pcs', 48, 18, 60],
  avocado: ['אבוקדו', 'מטבח', 'pcs', 14, 5, 20],
  tuna: ['טונה', 'מטבח', 'g', 900, 300, 1500],
  pesto: ['פסטו בזיליקום', 'מטבח', 'ml', 600, 150, 1000],
};

const CUSTOMIZATIONS = [
  { code: 's', kind: 'size', name: 'קטן', price: 0, factor: 1 },
  { code: 'm', kind: 'size', name: 'בינוני', price: 200, factor: 1.25 },
  { code: 'l', kind: 'size', name: 'גדול', price: 400, factor: 1.5 },
  { code: 'hot', kind: 'temperature', name: 'חם', price: 0 },
  { code: 'iced', kind: 'temperature', name: 'קר', price: 0 },
  { code: 'shot', kind: 'addon', name: 'שוט נוסף', price: 300, uses: { beans: 9 } },
  { code: 'soy', kind: 'addon', group: 'milk', name: 'חלב סויה', price: 200, swap: ['milk', 'soy'] },
  { code: 'oat', kind: 'addon', group: 'milk', name: 'חלב שיבולת שועל', price: 300, swap: ['milk', 'oat'] },
  { code: 'vanilla', kind: 'addon', name: 'סירופ וניל', price: 200, uses: { vanilla: 15 } },
  { code: 'caramel', kind: 'addon', name: 'סירופ קרמל', price: 200, uses: { caramel: 15 } },
  { code: 'hazelnut', kind: 'addon', name: 'סירופ אגוזי לוז', price: 200, uses: { hazelnut: 15 } },
  { code: 'whip', kind: 'addon', name: 'קצפת', price: 200, uses: { whip: 20 } },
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
  drink('coffee', 'אספרסו', 'espresso', 900, 5, 'אספרסו כפול ועשיר עם קרמה זהובה', ['hot'], ['shot'], {}, { beans: 18, sugar: 4 }),
  drink('coffee', 'אמריקנו', 'coffee', 1200, 11, 'אספרסו מוארך במים, נקי ועוצמתי', BOTH, STRONG, { beans: 18 }, { sugar: 5 }),
  drink('coffee', 'קפוצ׳ינו', 'coffee', 1500, 10, 'אספרסו מתחת לשכבה עבה של קצף חלב', BOTH, MILKY, { beans: 18, milk: 150 }, { sugar: 5 }),
  drink('coffee', 'קפה לאטה', 'coffee', 1600, 14, 'אספרסו חלק עם חלב מוקצף וקטיפתי', BOTH, MILKY, { beans: 18, milk: 220 }, { sugar: 5 }),
  drink('coffee', 'פלאט וייט', 'coffee', 1600, 6, 'קצף חלב דק על ריסטרטו כפול', ['hot'], MILKY, { beans: 20, milk: 160 }),
  drink('coffee', 'קרמל מקיאטו', 'coffee', 1900, 10, 'חלב בטעם וניל, אספרסו וקרמל', BOTH, MILKY, { beans: 18, milk: 210, vanilla: 10, caramel: 15 }),
  drink('coffee', 'ספניש לאטה', 'coffee', 1900, 12, 'אספרסו עם חלב טרי וחלב מרוכז', BOTH, MILKY, { beans: 18, milk: 170, condensed: 30 }),
  drink('coffee', 'לאטה וניל', 'coffee', 1800, 6, 'קפה לאטה במתיקות וניל עדינה', BOTH, MILKY, { beans: 18, milk: 210, vanilla: 20 }),
  drink('coffee', 'לאטה אגוזי לוז', 'coffee', 1800, 3, 'קפה לאטה עם אגוזי לוז קלויים', BOTH, MILKY, { beans: 18, milk: 210, hazelnut: 20 }),
  drink('coffee', 'מוקה', 'coffee', 1900, 6, 'אספרסו, שוקולד מריר וחלב מוקצף', BOTH, MILKY, { beans: 18, milk: 200, choc: 20 }, { whip: 15 }),
  drink('coffee', 'קולד ברו', 'glass', 1800, 9, 'חליטה קרה של 18 שעות, חלקה ועדינה', ['iced'], STRONG, { beans: 24 }),
  drink('non-coffee', 'מאצ׳ה לאטה', 'leaf', 2200, 8, 'מאצ׳ה יפנית טחונה, מוקצפת בחלב', BOTH, [...SWEET, 'shot'], { matcha: 4, milk: 220 }, { sugar: 8 }),
  drink('non-coffee', 'שוקו', 'mug', 1700, 5, 'שוקולד מריר מומס בחלב קרמי', BOTH, [...SWEET, 'hazelnut'], { choc: 28, milk: 230 }),
  drink('non-coffee', 'לאטה חלבה', 'glass', 2100, 4, 'חלב עם חלבה משומשום מלא', BOTH, [...SWEET, 'shot'], { halva: 30, milk: 210 }),
  drink('non-coffee', 'חלב תותים', 'milk', 1800, 3, 'תותים כתושים עם חלב קר', ['iced'], SWEET, { strawberry: 45, milk: 200 }),
  drink('non-coffee', 'סטימר וניל', 'mug', 1400, 1, 'חלב חם עם וניל, ללא קפאין', ['hot'], SWEET, { milk: 240, vanilla: 20 }),
  drink('tea', 'תה ארל גריי', 'tea', 1200, 3, 'תה שחור בניחוח ברגמוט', BOTH, SIZES, {}, { black: 1, sugar: 5 }),
  drink('tea', 'תה ירוק', 'tea', 1200, 3, 'תה קליל ורענן בחליטה עדינה', BOTH, SIZES, {}, { green: 1 }),
  drink('tea', 'תה קמומיל', 'flower', 1200, 1, 'חליטת פרחים מרגיעה', ['hot'], SIZES, {}, { chamomile: 1 }),
  drink('tea', 'צ׳אי לאטה', 'tea', 1900, 4, 'תה שחור מתובל עם חלב מוקצף', BOTH, [...SWEET, 'shot'], { chai: 100, milk: 140 }),
  drink('tea', 'תה קר לימון', 'citrus', 1500, 4, 'תה שחור קר עם לימון סחוט', ['iced'], SIZES, { lemon: 20 }, { black: 1, sugar: 15 }),
  drink('frappes', 'פרפה קרמל', 'frappe', 2400, 5, 'קפה וקרמל טחונים עם קרח', ['iced'], MILKY, { beans: 14, milk: 120, frappe: 30, caramel: 25 }, { whip: 20 }),
  drink('frappes', 'פרפה מוקה', 'frappe', 2400, 3, 'קפה ושוקולד טחונים עם קרח', ['iced'], MILKY, { beans: 14, milk: 120, frappe: 30, choc: 20 }, { whip: 20 }),
  drink('frappes', 'פרפה שוקולד צ׳יפס', 'frappe', 2500, 4, 'פרפה מוקה עם שבבי שוקולד פריכים', ['iced'], MILKY, { beans: 14, milk: 120, frappe: 30, choc: 15, chips: 25 }, { whip: 20 }),
  drink('frappes', 'פרפה מאצ׳ה', 'frappe', 2600, 2, 'מאצ׳ה וחלב טחונים עם קרח', ['iced'], SWEET, { matcha: 5, milk: 130, frappe: 30 }, { whip: 20 }),
  drink('frappes', 'פרפה קוקיז אנד קרים', 'frappe', 2500, 3, 'פירורי עוגיות עם שמנת מתוקה', ['iced'], SWEET, { crumbs: 30, milk: 130, frappe: 30 }, { whip: 20 }),
  item('pastries', 'קרואסון חמאה', 'croissant', 1400, 11, 'שכבות חמאה פריכות, נאפה הבוקר', { croissant: 1, bag: 1 }),
  item('pastries', 'קרואסון שוקולד', 'croissant', 1600, 7, 'בצק חמאה במילוי שוקולד מריר', { chocCroissant: 1, bag: 1 }),
  item('pastries', 'מאפין אוכמניות', 'muffin', 1500, 5, 'מאפין רך מלא באוכמניות', { muffin: 1, bag: 1 }),
  item('pastries', 'שבלול קינמון', 'donut', 1800, 4, 'שבלול רך בציפוי גבינת שמנת', { roll: 1, bag: 1 }),
  item('pastries', 'עוגת גבינה', 'cake', 2600, 4, 'סגנון ניו יורק על בסיס ביסקוויט', { cheesecake: 1, box: 1 }),
  item('pastries', 'עוגת בננות', 'cake', 1500, 2, 'פרוסה עסיסית עם אגוזי מלך', { banana: 1, bag: 1 }),
  item('pastries', 'עוגיית שוקולד צ׳יפס', 'cookie', 1000, 6, 'פריכה בקצוות ורכה במרכז', { cookie: 1, bag: 1 }),
  item('food', 'קרואסון גבינות', 'croissant', 2800, 4, 'קרואסון חם עם חלומי וגבינה צהובה', { croissant: 1, halloumi: 50, cheese: 30, box: 1 }),
  item('food', 'פניני מוצרלה ופסטו', 'sandwich', 4200, 3, 'מוצרלה, פסטו בזיליקום ולחם מחמצת', { bread: 2, mozzarella: 80, pesto: 20, cheese: 25, box: 1 }),
  item('food', 'טוסט טונה', 'sandwich', 4200, 2, 'טונה וגבינה צהובה על לחם מחמצת', { bread: 2, tuna: 90, cheese: 35, box: 1 }),
  item('food', 'טוסט אבוקדו', 'salad', 4400, 3, 'אבוקדו מעוך וביצה על לחם מחמצת', { bread: 2, avocado: 1, egg: 1, box: 1 }),
  item('food', 'בוריטו בוקר', 'egg', 3900, 3, 'ביצה מקושקשת, חלומי וגבינה צהובה', { tortilla: 1, egg: 2, halloumi: 40, cheese: 30, box: 1 }),
];

const CATEGORIES = [
  ['coffee', 'קפה'], ['non-coffee', 'ללא קפה'], ['tea', 'תה'],
  ['frappes', 'פרפה'], ['pastries', 'מאפים'], ['food', 'אוכל'],
];
const USERS = [
  ['מאיה לוי', 'admin', 'admin', 'brewpoint-admin'],
  ['ליאור כהן', 'cashier', 'cashier', 'brewpoint-cashier'],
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
    const count = Math.round((weekday === 5 || weekday === 6 ? 52 : 38) * (0.85 + rnd() * 0.3) * (back < 7 ? 1.06 : 1));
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
      const method = ['cash', 'bit', 'card'][pick([38, 34, 28])];
      const voided = rnd() < 0.012;
      if (back === 0 && minute >= cutoff) continue;
      n++;
      insertOrder(db, {
        orderNumber: `BP-${day.slice(2).replaceAll('-', '')}-${String(n).padStart(4, '0')}`,
        userId: userIds[pick([25, 75])], status: voided ? 'voided' : 'completed', lines,
        subtotal: lines.reduce((s, l) => s + l.unitPriceCents * l.quantity, 0),
        instant: toInstant(day, minute, tz), tz,
        payment: { method, provider: 'simulated', reference: `DEMO-${day.replaceAll('-', '')}-${n}` },
      });
    }
  }
}

/**
 * Creates and fills an empty database, or upgrades an older one in place.
 * Returns 'created', 'upgraded', or false when there was nothing to do.
 */
export async function initDatabase(db, { tz, now = () => new Date(), demoOrders = true }) {
  let version = db.get('PRAGMA user_version').user_version;
  if (version === SCHEMA_VERSION) return false;
  if (MIGRATIONS[version]) {
    db.tx(() => {
      for (; MIGRATIONS[version]; version++) db.exec(MIGRATIONS[version]);
    });
    return 'upgraded';
  }
  if (version > 0)
    throw new Error(`This database is version ${version}, but this edition needs ${SCHEMA_VERSION}. Its amounts are in another currency, so it was left untouched. Set DATABASE_PATH to a new file.`);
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
              VALUES (?,?,'opening',?,?,'ספירת פתיחה',?)`, [inv[key], userIds[0], v[3], v[3], at]);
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
  return 'created';
}
