import {
  MAX_LINE_QUANTITY, PAYMENT_METHODS, lineUsage, mergeUsage, paymentLabel, selectionProblem, shortages, unitPrice,
} from '../../shared/pos.js';
import { loadCatalog } from './catalog.js';
import { ApiError, badRequest, date, notFound, num, oneOf, str } from './errors.js';
import { businessDate, businessTime } from './time.js';

const METHOD_IDS = PAYMENT_METHODS.map((m) => m.id);
const PAGE_SIZE = 20;

/** Allocates the next number for the day. Call inside the order transaction. */
export function nextOrderNumber(db, day) {
  const prefix = `BP-${day.slice(2).replaceAll('-', '')}-`;
  const last = db.get(
    'SELECT MAX(CAST(substr(order_number, ?) AS INTEGER)) AS n FROM orders WHERE order_number LIKE ?',
    [prefix.length + 1, `${prefix}%`],
  );
  return prefix + String((last.n ?? 0) + 1).padStart(4, '0');
}

export function insertOrder(db, { orderNumber, requestId, userId, status = 'completed', notes = '', lines, subtotal, tip = 0, instant, tz, payment }) {
  const at = instant.toISOString();
  const total = subtotal + tip;
  const { id: orderId } = db.run(
    `INSERT INTO orders (order_number, client_request_id, user_id, status, notes, subtotal_cents, tip_cents, total_cents,
       business_date, business_time, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    [orderNumber, requestId ?? null, userId, status, notes, subtotal, tip, total, businessDate(instant, tz), businessTime(instant, tz), at],
  );
  for (const l of lines) {
    const { id: itemId } = db.run(
      `INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price_cents, line_total_cents)
       VALUES (?,?,?,?,?,?)`,
      [orderId, l.product.id, l.product.name, l.quantity, l.unitPriceCents, l.unitPriceCents * l.quantity],
    );
    for (const c of l.selected)
      db.run('INSERT INTO order_item_customizations (order_item_id, customization_id, name, price_cents) VALUES (?,?,?,?)', [
        itemId, c.id, c.name, c.priceCents,
      ]);
  }
  db.run(
    `INSERT INTO payments (order_id, method, amount_cents, tendered_cents, change_cents, status, provider, reference, created_at)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    [orderId, payment.method, total, payment.tenderedCents ?? null, payment.changeCents ?? null,
      status === 'voided' ? 'refunded' : 'paid', payment.provider, payment.reference, at],
  );
  return orderId;
}

export function getOrder(db, id) {
  const o = db.get(
    `SELECT o.*, u.name AS cashier, v.name AS voided_by_name,
            p.method, p.tendered_cents, p.change_cents, p.reference, p.provider, p.status AS payment_status
     FROM orders o JOIN users u ON u.id = o.user_id JOIN payments p ON p.order_id = o.id
     LEFT JOIN users v ON v.id = o.voided_by WHERE o.id = ?`,
    [id],
  );
  if (!o) throw notFound('הזמנה');
  const mods = db.all(
    `SELECT oic.order_item_id, oic.name, oic.price_cents AS priceCents, c.kind
     FROM order_item_customizations oic
     JOIN order_items oi ON oi.id = oic.order_item_id JOIN customizations c ON c.id = oic.customization_id
     WHERE oi.order_id = ? ORDER BY c.sort`,
    [id],
  );
  return {
    id: o.id, orderNumber: o.order_number, status: o.status, notes: o.notes,
    subtotalCents: o.subtotal_cents, tipCents: o.tip_cents, totalCents: o.total_cents, createdAt: o.created_at,
    cashier: o.cashier, voidedAt: o.voided_at, voidedBy: o.voided_by_name,
    payment: {
      method: o.method, status: o.payment_status, provider: o.provider, reference: o.reference,
      tenderedCents: o.tendered_cents, changeCents: o.change_cents,
    },
    items: db.all('SELECT * FROM order_items WHERE order_id = ? ORDER BY id', [id]).map((i) => ({
      id: i.id, productId: i.product_id, name: i.product_name, quantity: i.quantity,
      unitPriceCents: i.unit_price_cents, lineTotalCents: i.line_total_cents,
      customizations: mods.filter((m) => m.order_item_id === i.id).map(({ name, priceCents, kind }) => ({ name, priceCents, kind })),
    })),
  };
}

export function createOrder({ db, now, tz, provider }, user, body) {
  const requestId = str(body.clientRequestId, 'clientRequestId', { max: 80, required: false }) || null;
  const notes = str(body.notes, 'הערה להזמנה', { max: 300, required: false });
  const method = oneOf(body.paymentMethod, 'אמצעי תשלום', METHOD_IDS);
  // No upper limit, beyond what a number can hold exactly.
  const tip = num(body.tipCents ?? 0, 'טיפ', { integer: true, max: Number.MAX_SAFE_INTEGER });
  if (!Array.isArray(body.items) || body.items.length === 0) throw badRequest('יש להוסיף לפחות פריט אחד להזמנה');
  if (body.items.length > 100) throw badRequest('אפשר להוסיף עד 100 שורות להזמנה');

  return db.tx(() => {
    if (requestId) {
      const prior = db.get('SELECT id, user_id FROM orders WHERE client_request_id = ?', [requestId]);
      if (prior) {
        if (prior.user_id !== user.id) throw new ApiError(409, 'DUPLICATE_REQUEST', 'התשלום הזה כבר בוצע');
        return getOrder(db, prior.id);
      }
    }
    const catalog = loadCatalog(db);
    const products = new Map(catalog.products.map((p) => [p.id, p]));
    const customizations = new Map(catalog.customizations.map((c) => [c.id, c]));

    const lines = body.items.map((item, i) => {
      const product = products.get(item?.productId);
      if (!product) throw badRequest(`פריט ${i + 1} כבר לא בתפריט`, { line: i });
      const quantity = num(item.quantity, `כמות ${product.name}`, { integer: true, min: 1, max: MAX_LINE_QUANTITY });
      const ids = item.customizationIds ?? [];
      if (!Array.isArray(ids)) throw badRequest('רשימת התוספות אינה תקינה', { line: i });
      const selected = ids.map((id) => {
        const c = customizations.get(id);
        if (!c) throw badRequest(`${product.name}: אחת התוספות כבר לא זמינה`, { line: i });
        return c;
      });
      const problem = selectionProblem(product, selected);
      if (problem) throw badRequest(problem, { line: i });
      return { product, selected, quantity, unitPriceCents: unitPrice(product, selected) };
    });
    const subtotal = lines.reduce((sum, l) => sum + l.unitPriceCents * l.quantity, 0);
    const total = subtotal + tip;
    if (!Number.isSafeInteger(total)) throw badRequest('טיפ: הסכום גדול מכדי לשמור', { field: 'tipCents' });
    if (body.expectedTotalCents != null && body.expectedTotalCents !== total)
      throw new ApiError(409, 'PRICE_CHANGED', 'המחירים השתנו. יש לבדוק את הסכום המעודכן ולבצע את ההזמנה שוב.', { totalCents: total });

    const stock = new Map(catalog.ingredients.map((i) => [i.id, i]));
    const usage = mergeUsage(lines.map((l) => lineUsage(l.product, l.selected, l.quantity)));
    const missing = shortages(usage, (id) => stock.get(id)?.stock);
    if (missing.length) {
      const items = missing.map((m) => ({ ...m, name: stock.get(m.inventoryId)?.name ?? 'לא ידוע', unit: stock.get(m.inventoryId)?.unit ?? '' }));
      throw new ApiError(409, 'INSUFFICIENT_STOCK', `אין מספיק במלאי: ${items.map((m) => m.name).join(', ')}`, { items });
    }

    const payment = { method, provider: provider.name, ...provider.charge({ method, amountCents: total, tenderedCents: body.tenderedCents }) };
    const instant = now();
    const orderNumber = nextOrderNumber(db, businessDate(instant, tz));
    const orderId = insertOrder(db, { orderNumber, requestId, userId: user.id, notes, lines, subtotal, tip, instant, tz, payment });

    for (const [id, qty] of usage) {
      const r = db.run(
        'UPDATE inventory SET stock = max(0, round(stock - ?, 3)), updated_at = ? WHERE id = ? AND deleted_at IS NULL AND stock + 0.000001 >= ?',
        [qty, instant.toISOString(), id, qty],
      );
      if (r.changes !== 1) throw new ApiError(409, 'INSUFFICIENT_STOCK', `אין מספיק במלאי: ${stock.get(id)?.name}`);
      db.run(
        `INSERT INTO inventory_transactions (inventory_id, order_id, user_id, type, quantity_change, stock_after, note, created_at)
         SELECT id, ?, ?, 'sale', ?, stock, ?, ? FROM inventory WHERE id = ?`,
        [orderId, user.id, -qty, orderNumber, instant.toISOString(), id],
      );
    }
    return getOrder(db, orderId);
  });
}

/** Voids an order, refunds the simulated payment and returns its ingredients. */
export function voidOrder({ db, now }, user, id) {
  return db.tx(() => {
    const order = getOrder(db, id);
    if (order.status === 'voided') throw new ApiError(409, 'ALREADY_VOIDED', 'ההזמנה כבר בוטלה');
    const at = now().toISOString();
    db.run("UPDATE orders SET status = 'voided', voided_at = ?, voided_by = ? WHERE id = ?", [at, user.id, id]);
    db.run("UPDATE payments SET status = 'refunded' WHERE order_id = ?", [id]);
    for (const t of db.all("SELECT inventory_id, quantity_change FROM inventory_transactions WHERE order_id = ? AND type = 'sale'", [id])) {
      db.run('UPDATE inventory SET stock = round(stock + ?, 3), updated_at = ? WHERE id = ?', [-t.quantity_change, at, t.inventory_id]);
      db.run(
        `INSERT INTO inventory_transactions (inventory_id, order_id, user_id, type, quantity_change, stock_after, note, created_at)
         SELECT id, ?, ?, 'void', ?, stock, ?, ? FROM inventory WHERE id = ?`,
        [id, user.id, -t.quantity_change, `ביטול ${order.orderNumber}`, at, t.inventory_id],
      );
    }
    return getOrder(db, id);
  });
}

function filters(q) {
  const where = [];
  const args = [];
  const search = str(q.search, 'חיפוש', { max: 100, required: false });
  if (search) {
    const like = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
    where.push(`(o.order_number LIKE ? ESCAPE '\\' OR u.name LIKE ? ESCAPE '\\' OR EXISTS
      (SELECT 1 FROM order_items oi WHERE oi.order_id = o.id AND oi.product_name LIKE ? ESCAPE '\\'))`);
    args.push(like, like, like);
  }
  const from = date(q.from, 'מתאריך');
  const to = date(q.to, 'עד תאריך');
  if (from && to && from > to) throw badRequest('תאריך ההתחלה מאוחר מתאריך הסיום', { field: 'from' });
  if (from) { where.push('o.business_date >= ?'); args.push(from); }
  if (to) { where.push('o.business_date <= ?'); args.push(to); }
  if (q.payment) { where.push('p.method = ?'); args.push(oneOf(q.payment, 'אמצעי תשלום', METHOD_IDS)); }
  if (q.status) { where.push('o.status = ?'); args.push(oneOf(q.status, 'סטטוס', ['completed', 'voided'])); }
  return {
    sql: `FROM orders o JOIN users u ON u.id = o.user_id JOIN payments p ON p.order_id = o.id ${where.length ? `WHERE ${where.join(' AND ')}` : ''}`,
    args,
  };
}
const ROW = `SELECT o.id, o.order_number AS orderNumber, o.created_at AS createdAt, o.business_date AS businessDate,
  o.business_time AS businessTime, o.status, o.notes, o.subtotal_cents AS subtotalCents,
  o.tip_cents AS tipCents, o.total_cents AS totalCents, p.method AS paymentMethod, u.name AS cashier,
  (SELECT group_concat(quantity || '× ' || product_name, ', ') FROM order_items WHERE order_id = o.id) AS items`;

export function listOrders(db, q) {
  const f = filters(q);
  const summary = db.get(
    `SELECT COUNT(*) AS count, COALESCE(SUM(CASE WHEN o.status = 'completed' THEN o.subtotal_cents END), 0) AS sales,
            COALESCE(SUM(CASE WHEN o.status = 'completed' THEN o.tip_cents END), 0) AS tips ${f.sql}`, f.args);
  const pages = Math.max(1, Math.ceil(summary.count / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Number.parseInt(q.page, 10) || 1));
  return {
    orders: db.all(`${ROW} ${f.sql} ORDER BY o.created_at DESC, o.id DESC LIMIT ? OFFSET ?`, [...f.args, PAGE_SIZE, (page - 1) * PAGE_SIZE]),
    page, pages, pageSize: PAGE_SIZE, count: summary.count, salesCents: summary.sales, tipsCents: summary.tips,
  };
}
export const recentOrders = (db, limit) => {
  const f = filters({});
  return db.all(`${ROW} ${f.sql} ORDER BY o.created_at DESC, o.id DESC LIMIT ?`, [...f.args, limit]);
};

export function exportCsv(db, q) {
  const f = filters(q);
  // A leading =, +, - or @ in free text would run as a formula in a spreadsheet.
  const cell = (v) => {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  const rows = db.all(`${ROW} ${f.sql} ORDER BY o.created_at DESC, o.id DESC`, f.args).map((o) => [
    o.orderNumber, o.businessDate.split('-').reverse().join('/'), o.businessTime, o.items, (o.subtotalCents / 100).toFixed(2), (o.tipCents / 100).toFixed(2), (o.totalCents / 100).toFixed(2),
    paymentLabel(o.paymentMethod), o.status === 'voided' ? 'בוטלה' : 'הושלמה', o.cashier, o.notes,
  ]);
  const header = ['מספר הזמנה', 'תאריך', 'שעה', 'פריטים', 'סכום ביניים (₪)', 'טיפ (₪)', 'סה״כ (₪)', 'אמצעי תשלום', 'סטטוס', 'קופאי/ת', 'הערות'];
  return `\ufeff${[header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
}
