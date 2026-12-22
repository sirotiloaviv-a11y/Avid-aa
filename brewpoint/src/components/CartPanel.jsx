import { Banknote, CreditCard, ShoppingBag, Smartphone, Trash2, TriangleAlert, X } from 'lucide-react';
import { PAYMENT_METHODS, lineUsage, shortages } from '../../shared/pos.js';
import { count, money, quantity } from '../lib/format.js';
import { Empty, Stepper } from './ui.jsx';

const ICONS = { cash: Banknote, gcash: Smartphone, card: CreditCard };

/** Likely notes a customer hands over for this total. */
function cashSuggestions(totalCents) {
  const ups = [500, 1000, 2000, 5000, 10000].map((n) => Math.ceil(totalCents / n) * n);
  return [...new Set(ups)].filter((n) => n > totalCents).slice(0, 3);
}

export function CartPanel({ cart, open, onClose, onEdit, onPlace, busy }) {
  const tendered = cart.tendered === '' ? null : Math.round(Number(cart.tendered) * 100);
  const cashShort = cart.method === 'cash' && tendered != null && !(tendered >= cart.totalCents);
  const left = cart.remaining();
  const blocked = !cart.lines.length || cart.shortages.length > 0 || cashShort || busy;

  return (
    <aside className={`cart ${open ? 'open' : ''}`} aria-label="Current order">
      <header>
        <h2>Current Order</h2>
        <span className="counter">{count(cart.count, 'item')}</span>
        {cart.lines.length > 0 && <button type="button" className="text-btn" onClick={cart.clear}>Clear</button>}
        <button type="button" className="icon-btn cart-close" onClick={onClose} aria-label="Close order"><X size={20} /></button>
      </header>

      <div className="cart-lines">
        {!cart.lines.length && <Empty icon={ShoppingBag} title="No items yet">Tap a product to start this order.</Empty>}
        {cart.lines.map((l) => (
          <div className="cart-line" key={l.key}>
            <button type="button" className="cart-name" onClick={() => onEdit(l)} aria-label={`Edit ${l.product.name}`}>
              <strong>{l.product.name}</strong>
              {l.selected.length > 0 && <small>{l.selected.map((c) => c.name).join(', ')}</small>}
            </button>
            <button type="button" className="icon-btn" onClick={() => cart.remove(l.key)} aria-label={`Remove ${l.product.name}`}><Trash2 size={17} /></button>
            <Stepper
              small value={l.quantity} onChange={(q) => cart.setQuantity(l.key, q)} label={`${l.product.name} quantity`}
              canAdd={!shortages(lineUsage(l.product, l.selected), left).length}
            />
            <span className="cart-price">
              {l.quantity > 1 && <small>{money(l.unitCents)} each</small>}
              <b>{money(l.totalCents)}</b>
            </span>
          </div>
        ))}
      </div>

      <footer>
        {cart.shortages.length > 0 && (
          <div className="shortage" role="alert">
            <TriangleAlert size={17} />
            <p>Not enough stock. {cart.shortages.map((s) => `${s.name}: needs ${quantity(s.needed, s.unit)}, ${quantity(s.available, s.unit)} left`).join('. ')}.</p>
          </div>
        )}
        <input className="input" value={cart.notes} maxLength={300} onChange={(e) => cart.set({ notes: e.target.value })} placeholder="Order note (optional)" aria-label="Order note" />
        <div className="pay" role="radiogroup" aria-label="Payment method">
          {PAYMENT_METHODS.map((m) => {
            const Icon = ICONS[m.id];
            return (
              <button type="button" key={m.id} role="radio" aria-checked={cart.method === m.id} onClick={() => cart.set({ method: m.id, tendered: '' })}>
                <Icon size={19} strokeWidth={1.6} />{m.label}
              </button>
            );
          })}
        </div>
        {cart.method === 'cash' && cart.lines.length > 0 && (
          <div className="cash">
            <input
              className="input" inputMode="decimal" placeholder="Cash received" aria-label="Cash received" value={cart.tendered}
              onChange={(e) => /^\d{0,6}(\.\d{0,2})?$/.test(e.target.value) && cart.set({ tendered: e.target.value })}
            />
            {cashSuggestions(cart.totalCents).map((n) => (
              <button type="button" key={n} className="chip" onClick={() => cart.set({ tendered: String(n / 100) })}>${n / 100}</button>
            ))}
          </div>
        )}
        <dl>
          <div><dt>Subtotal</dt><dd>{money(cart.totalCents)}</dd></div>
          {cart.method === 'cash' && tendered != null && cart.lines.length > 0 && (
            <div className={cashShort ? 'bad' : ''}><dt>{cashShort ? 'Still due' : 'Change'}</dt><dd>{money(Math.abs(tendered - cart.totalCents))}</dd></div>
          )}
          <div className="grand"><dt>Total</dt><dd>{money(cart.totalCents)}</dd></div>
        </dl>
        <button type="button" className="btn primary big" disabled={blocked} onClick={onPlace}>
          <span>{busy ? 'Processing…' : 'Place Order'}</span><span>{money(cart.totalCents)}</span>
        </button>
      </footer>
    </aside>
  );
}
