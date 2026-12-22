import { stockStatus } from '../../shared/pos.js';
import { ApiError, badRequest, notFound, num, str } from './errors.js';

const shape = (r) => {
  const item = {
    id: r.id, name: r.name, category: r.category, unit: r.unit, stock: r.stock,
    minStock: r.min_stock, fullStock: r.full_stock, updatedAt: r.updated_at,
  };
  return { ...item, status: stockStatus(item) };
};
export const listInventory = (db) =>
  db.all('SELECT * FROM inventory WHERE deleted_at IS NULL ORDER BY category, name').map(shape);

function find(db, id) {
  const r = db.get('SELECT * FROM inventory WHERE id = ? AND deleted_at IS NULL', [id]);
  if (!r) throw notFound('Inventory item');
  return shape(r);
}
function fields(body) {
  const f = {
    name: str(body.name, 'Name', { max: 60 }),
    category: str(body.category, 'Category', { max: 40 }),
    unit: str(body.unit, 'Unit', { max: 12 }),
    stock: num(body.stock, 'Current stock'),
    minStock: num(body.minStock, 'Minimum stock'),
    fullStock: num(body.fullStock, 'Full stock level', { exclusiveMin: true }),
  };
  if (f.fullStock < f.minStock) throw badRequest('Full stock level must be at least the minimum', { field: 'fullStock' });
  return f;
}
function assertNameFree(db, name, id = 0) {
  if (db.get('SELECT 1 AS x FROM inventory WHERE name = ? COLLATE NOCASE AND deleted_at IS NULL AND id <> ?', [name, id]))
    throw new ApiError(409, 'NAME_TAKEN', `${name} is already in your inventory`, { field: 'name' });
}
export function record(db, { id, userId, type, change, note = '', at }) {
  db.run(
    `INSERT INTO inventory_transactions (inventory_id, user_id, type, quantity_change, stock_after, note, created_at)
     SELECT id, ?, ?, ?, stock, ?, ? FROM inventory WHERE id = ?`,
    [userId, type, change, note, at, id],
  );
}
const usedBy = (db, id) => ({
  products: db.all(
    'SELECT DISTINCT p.name FROM product_recipes r JOIN products p ON p.id = r.product_id WHERE r.inventory_id = ? AND p.active = 1 ORDER BY p.name', [id],
  ).map((p) => p.name),
  addOns: db.all(
    `SELECT DISTINCT c.name FROM customizations c LEFT JOIN customization_ingredients i ON i.customization_id = c.id
     WHERE c.active = 1 AND (i.inventory_id = ? OR c.replacement_inventory_id = ?) ORDER BY c.name`, [id, id],
  ).map((c) => c.name),
});

export function getInventoryItem(db, id) {
  return {
    item: find(db, id),
    usedBy: usedBy(db, id),
    transactions: db.all(
      `SELECT t.id, t.type, t.quantity_change AS change, t.stock_after AS stockAfter, t.note, t.created_at AS createdAt, u.name AS user
       FROM inventory_transactions t LEFT JOIN users u ON u.id = t.user_id WHERE t.inventory_id = ? ORDER BY t.id DESC LIMIT 50`, [id]),
  };
}
export function createInventoryItem({ db, now }, user, body) {
  const f = fields(body);
  return db.tx(() => {
    assertNameFree(db, f.name);
    const at = now().toISOString();
    const { id } = db.run(
      'INSERT INTO inventory (name, category, unit, stock, min_stock, full_stock, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)',
      [f.name, f.category, f.unit, f.stock, f.minStock, f.fullStock, at, at]);
    record(db, { id, userId: user.id, type: 'opening', change: f.stock, note: 'Item added', at });
    return find(db, id);
  });
}
export function updateInventoryItem({ db, now }, user, id, body) {
  return db.tx(() => {
    const before = find(db, id);
    // Without a stock value the count is left alone, so editing a name cannot
    // overwrite sales made while the form was open.
    const f = fields({ ...body, stock: body.stock ?? before.stock });
    assertNameFree(db, f.name, id);
    const at = now().toISOString();
    db.run('UPDATE inventory SET name=?, category=?, unit=?, stock=?, min_stock=?, full_stock=?, updated_at=? WHERE id=?',
      [f.name, f.category, f.unit, f.stock, f.minStock, f.fullStock, at, id]);
    const change = Math.round((f.stock - before.stock) * 1000) / 1000;
    if (change) record(db, { id, userId: user.id, type: 'adjustment', change, note: 'Stock count corrected', at });
    return find(db, id);
  });
}
export function restockInventoryItem({ db, now }, user, id, body) {
  const quantity = num(body.quantity, 'Quantity', { exclusiveMin: true });
  const note = str(body.note, 'Note', { max: 120, required: false });
  return db.tx(() => {
    find(db, id);
    const at = now().toISOString();
    db.run('UPDATE inventory SET stock = round(stock + ?, 3), updated_at = ? WHERE id = ?', [quantity, at, id]);
    record(db, { id, userId: user.id, type: 'restock', change: quantity, note, at });
    return find(db, id);
  });
}
/** Refuses while recipes use the item, unless the caller confirms detaching it. */
export function deleteInventoryItem({ db, now }, id, { detach }) {
  return db.tx(() => {
    const item = find(db, id);
    const used = usedBy(db, id);
    if ((used.products.length || used.addOns.length) && !detach)
      throw new ApiError(409, 'ITEM_IN_USE', `${item.name} is used by menu recipes`, used);
    db.run('DELETE FROM product_recipes WHERE inventory_id = ?', [id]);
    db.run(`UPDATE customizations SET active = 0 WHERE replacement_inventory_id = ?
            OR id IN (SELECT customization_id FROM customization_ingredients WHERE inventory_id = ?)`, [id, id]);
    db.run('UPDATE inventory SET deleted_at = ? WHERE id = ?', [now().toISOString(), id]);
    return { deleted: true };
  });
}
