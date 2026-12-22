// Pricing and recipe rules, used by both the server (authoritative) and the
// register UI (instant feedback). Money is always an integer number of agorot
// (the `Cents` suffix means hundredths of a shekel).

export const PAYMENT_METHODS = [
  { id: 'cash', label: 'מזומן' },
  { id: 'bit', label: 'ביט' },
  { id: 'card', label: 'אשראי' },
];
export const paymentLabel = (id) => PAYMENT_METHODS.find((m) => m.id === id)?.label ?? id;

export const SHOP_TIME_ZONE = 'Asia/Jerusalem';
export const MAX_LINE_QUANTITY = 99;

const round = (n) => Math.round(n * 1000) / 1000;

export function unitPrice(product, selected) {
  return product.priceCents + selected.reduce((sum, c) => sum + c.priceCents, 0);
}

export const TIP_PERCENTS = [10, 12, 15];
/** A percentage tip, rounded to a whole shekel so it is easy to pay in cash. */
export const percentTip = (subtotalCents, percent) => Math.round((subtotalCents * percent) / 10000) * 100;

/** Returns a problem description, or null when the selection is valid. */
export function selectionProblem(product, selected) {
  const allowed = new Set(product.customizationIds);
  const seen = new Set();
  const groups = {};
  for (const c of selected) {
    if (seen.has(c.id)) return `${c.name}: נבחר פעמיים`;
    seen.add(c.id);
    if (!allowed.has(c.id)) return `${c.name}: לא זמין עבור ${product.name}`;
    if (c.group) {
      if (groups[c.group]) return `אפשר לבחור רק אחד: ${groups[c.group]} או ${c.name}`;
      groups[c.group] = c.name;
    }
  }
  for (const kind of product.requiredGroups) {
    if (!groups[kind]) return `${product.name}: חסרה בחירה של ${kind === 'size' ? 'גודל' : 'טמפרטורה'}`;
  }
  return null;
}

/**
 * Ingredient usage for one cart line: Map of inventoryId -> quantity.
 * Size scales the liquid parts of the recipe, temperature picks the cup, a milk
 * alternative replaces whole milk one for one, and add-ons consume their own.
 */
export function lineUsage(product, selected, quantity = 1) {
  const usage = new Map();
  const add = (id, qty) => usage.set(id, round((usage.get(id) ?? 0) + qty * quantity));
  const temperature = selected.find((c) => c.kind === 'temperature')?.code;
  const factor = selected.find((c) => c.kind === 'size')?.sizeFactor ?? 1;
  const swaps = new Map(
    selected.filter((c) => c.replacesInventoryId).map((c) => [c.replacesInventoryId, c.replacementInventoryId]),
  );
  for (const r of product.recipe) {
    if (r.temperature && r.temperature !== temperature) continue;
    add(swaps.get(r.inventoryId) ?? r.inventoryId, r.quantity * (r.scalesWithSize ? factor : 1));
  }
  for (const c of selected) for (const i of c.ingredients) add(i.inventoryId, i.quantity);
  return usage;
}

export function mergeUsage(usages) {
  const total = new Map();
  for (const u of usages) for (const [id, q] of u) total.set(id, round((total.get(id) ?? 0) + q));
  return total;
}

/** stockOf(id) -> number. Returns [{ inventoryId, needed, available }]. */
export function shortages(usage, stockOf) {
  const out = [];
  for (const [inventoryId, needed] of usage) {
    const available = stockOf(inventoryId) ?? 0;
    if (needed > available + 1e-6) out.push({ inventoryId, needed, available });
  }
  return out;
}

export function stockStatus(item) {
  if (item.stock <= 0) return 'out';
  return item.stock <= item.minStock ? 'low' : 'ok';
}
