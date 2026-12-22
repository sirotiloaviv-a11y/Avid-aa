import { useMemo, useRef } from 'react';
import { lineUsage, mergeUsage, percentTip, selectionProblem, shortages, unitPrice } from '../../shared/pos.js';
import { useStored } from './hooks.js';

const EMPTY = { lines: [], notes: '', method: 'cash', tendered: '', tip: '', tipPercent: null };
const lineKey = (productId, ids) => `${productId}:${[...ids].sort((a, b) => a - b).join(',')}`;
const randomId = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');

/** The current order. Prices and stock always come from the live catalog. */
export function useCart(catalog, userId) {
  const [stored, setCart] = useStored(`brewpoint-il-cart-${userId}`, EMPTY);
  const cart = { ...EMPTY, ...stored }; // carts saved by older versions lack newer fields
  const requestId = useRef(null); // reused if a checkout is retried unchanged

  const index = useMemo(() => ({
    products: new Map(catalog?.products.map((p) => [p.id, p])),
    options: new Map(catalog?.customizations.map((c) => [c.id, c])),
    stock: new Map(catalog?.ingredients.map((i) => [i.id, i])),
  }), [catalog]);

  const view = useMemo(() => {
    const lines = cart.lines.flatMap((l) => {
      const product = index.products.get(l.productId);
      const selected = l.customizationIds.map((id) => index.options.get(id)).filter(Boolean);
      if (!product || selected.length !== l.customizationIds.length || selectionProblem(product, selected)) return [];
      const unit = unitPrice(product, selected);
      return [{ ...l, product, selected, unitCents: unit, totalCents: unit * l.quantity, usage: lineUsage(product, selected, l.quantity) }];
    });
    const usage = mergeUsage(lines.map((l) => l.usage));
    return {
      lines, usage,
      count: lines.reduce((n, l) => n + l.quantity, 0),
      subtotalCents: lines.reduce((n, l) => n + l.totalCents, 0),
      shortages: shortages(usage, (id) => index.stock.get(id)?.stock)
        .map((s) => ({ ...s, name: index.stock.get(s.inventoryId)?.name ?? 'רכיב', unit: index.stock.get(s.inventoryId)?.unit ?? '' })),
    };
  }, [cart.lines, index]);

  const tipCents = !view.lines.length ? 0
    : cart.tipPercent ? percentTip(view.subtotalCents, cart.tipPercent) : Math.round(Number(cart.tip || 0) * 100);
  const totalCents = view.subtotalCents + tipCents;

  const edit = (fn) => { requestId.current = null; setCart((c) => ({ ...c, ...fn(c) })); };
  /** Stock left once the cart is served, optionally ignoring one line. */
  const remaining = (exceptKey) => {
    const used = mergeUsage(view.lines.filter((l) => l.key !== exceptKey).map((l) => l.usage));
    return (id) => (index.stock.get(id)?.stock ?? 0) - (used.get(id) ?? 0);
  };

  return {
    ...cart, ...view, tipCents, totalCents, index, remaining,
    put(product, customizationIds, quantity, replaceKey) {
      const key = lineKey(product.id, customizationIds);
      edit((c) => {
        const lines = [...c.lines];
        const at = lines.findIndex((l) => l.key === replaceKey);
        const same = lines.findIndex((l) => l.key === key && l.key !== replaceKey);
        const merged = { key, productId: product.id, customizationIds, quantity: Math.min(99, quantity + (same >= 0 ? lines[same].quantity : 0)) };
        if (same >= 0) { lines[same] = merged; if (at >= 0) lines.splice(at, 1); }
        else if (at >= 0) lines[at] = merged;
        else lines.push(merged);
        return { lines };
      });
    },
    setQuantity: (key, quantity) => edit((c) => ({ lines: c.lines.map((l) => (l.key === key ? { ...l, quantity } : l)) })),
    remove: (key) => edit((c) => ({ lines: c.lines.filter((l) => l.key !== key) })),
    set: (patch) => edit(() => patch),
    clear: () => edit(() => EMPTY),
    payload: () => ({
      clientRequestId: (requestId.current ??= randomId()),
      items: view.lines.map((l) => ({ productId: l.productId, customizationIds: l.customizationIds, quantity: l.quantity })),
      notes: cart.notes,
      paymentMethod: cart.method,
      tenderedCents: cart.method === 'cash' && cart.tendered !== '' ? Math.round(Number(cart.tendered) * 100) : undefined,
      tipCents,
      expectedTotalCents: totalCents,
    }),
  };
}
