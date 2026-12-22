import { Banknote, CreditCard, ShoppingBag, Smartphone, Trash2, TriangleAlert, X } from 'lucide-react';
import { PAYMENT_METHODS, TIP_PERCENTS, lineUsage, shortages } from '../../shared/pos.js';
import { count, money, quantity } from '../lib/format.js';
import { Empty, Stepper } from './ui.jsx';

const ICONS = { cash: Banknote, bit: Smartphone, card: CreditCard };

/** Likely notes a customer hands over for this total. */
function cashSuggestions(totalCents) {
  if (totalCents > 100000) return []; // past a few notes, typing is quicker
  const ups = [2000, 5000, 10000, 20000].map((n) => Math.ceil(totalCents / n) * n);
  return [...new Set(ups)].filter((n) => n > totalCents).slice(0, 3);
}

export function CartPanel({ cart, open, onClose, onEdit, onPlace, busy }) {
  const tendered = cart.tendered === '' ? null : Math.round(Number(cart.tendered) * 100);
  const cashShort = cart.method === 'cash' && tendered != null && !(tendered >= cart.totalCents);
  const left = cart.remaining();
  const isAmount = (v) => /^\d*(\.\d{0,2})?$/.test(v);
  const tooBig = !Number.isSafeInteger(cart.totalCents);
  const blocked = !cart.lines.length || cart.shortages.length > 0 || cashShort || tooBig || busy;

  return (
    <aside className={`cart ${open ? 'open' : ''}`} aria-label="הזמנה נוכחית">
      <header>
        <h2>הזמנה נוכחית</h2>
        <span className="counter">{count(cart.count, 'פריט אחד', 'פריטים')}</span>
        {cart.lines.length > 0 && <button type="button" className="text-btn" onClick={cart.clear}>ניקוי</button>}
        <button type="button" className="icon-btn cart-close" onClick={onClose} aria-label="סגירת ההזמנה"><X size={20} /></button>
      </header>

      <div className="cart-lines">
        {!cart.lines.length && <Empty icon={ShoppingBag} title="אין עדיין פריטים">לחיצה על מוצר תוסיף אותו להזמנה.</Empty>}
        {cart.lines.map((l) => (
          <div className="cart-line" key={l.key}>
            <button type="button" className="cart-name" onClick={() => onEdit(l)} aria-label={`עריכת ${l.product.name}`}>
              <strong>{l.product.name}</strong>
              {l.selected.length > 0 && <small>{l.selected.map((c) => c.name).join(', ')}</small>}
            </button>
            <button type="button" className="icon-btn" onClick={() => cart.remove(l.key)} aria-label={`הסרת ${l.product.name}`}><Trash2 size={17} /></button>
            <Stepper
              small value={l.quantity} onChange={(q) => cart.setQuantity(l.key, q)} label={`כמות ${l.product.name}`}
              canAdd={!shortages(lineUsage(l.product, l.selected), left).length}
            />
            <span className="cart-price">
              {l.quantity > 1 && <small>{money(l.unitCents)} ליח׳</small>}
              <b>{money(l.totalCents)}</b>
            </span>
          </div>
        ))}
      </div>

      <footer>
        {cart.shortages.length > 0 && (
          <div className="shortage" role="alert">
            <TriangleAlert size={17} />
            <p>אין מספיק במלאי. {cart.shortages.map((s) => `${s.name}: דרוש ${quantity(s.needed, s.unit)}, נותר ${quantity(s.available, s.unit)}`).join('. ')}.</p>
          </div>
        )}
        <input className="input" value={cart.notes} maxLength={300} onChange={(e) => cart.set({ notes: e.target.value })} placeholder="הערה להזמנה (לא חובה)" aria-label="הערה להזמנה" />
        <div className="pay" role="radiogroup" aria-label="אמצעי תשלום">
          {PAYMENT_METHODS.map((m) => {
            const Icon = ICONS[m.id];
            return (
              <button type="button" key={m.id} role="radio" aria-checked={cart.method === m.id} onClick={() => cart.set({ method: m.id, tendered: '' })}>
                <Icon size={19} strokeWidth={1.6} />{m.label}
              </button>
            );
          })}
        </div>
        {cart.lines.length > 0 && (
          <div className="cash" role="group" aria-label="טיפ">
            <label className="input tagged"><span>טיפ</span><input
              inputMode="decimal" placeholder="כל סכום" aria-label="סכום טיפ" value={cart.tip}
              onChange={(e) => isAmount(e.target.value) && cart.set({ tip: e.target.value, tipPercent: null })}
            /></label>
            {TIP_PERCENTS.map((p) => (
              <button type="button" key={p} className="chip" aria-pressed={cart.tipPercent === p} aria-label={`טיפ ${p}%`} onClick={() => cart.set({ tip: '', tipPercent: cart.tipPercent === p ? null : p })}>{p}%</button>
            ))}
          </div>
        )}
        {cart.method === 'cash' && cart.lines.length > 0 && (
          <div className="cash">
            <label className="input tagged"><span>התקבל</span><input
              inputMode="decimal" placeholder="סכום" aria-label="התקבל במזומן" value={cart.tendered}
              onChange={(e) => isAmount(e.target.value) && cart.set({ tendered: e.target.value })}
            /></label>
            {cashSuggestions(cart.totalCents).map((n) => (
              <button type="button" key={n} className="chip" onClick={() => cart.set({ tendered: String(n / 100) })}>₪{n / 100}</button>
            ))}
          </div>
        )}
        <dl>
          <div><dt>סכום ביניים</dt><dd>{money(cart.subtotalCents)}</dd></div>
          {cart.tipCents > 0 && <div><dt>טיפ{cart.tipPercent ? ` (${cart.tipPercent}%)` : ''}</dt><dd>{tooBig ? 'סכום גדול מדי' : money(cart.tipCents)}</dd></div>}
          {cart.method === 'cash' && tendered != null && cart.lines.length > 0 && (
            <div className={cashShort ? 'bad' : ''}><dt>{cashShort ? 'חסר לתשלום' : 'עודף'}</dt><dd>{money(Math.abs(tendered - cart.totalCents))}</dd></div>
          )}
          <div className="grand"><dt>סה״כ</dt><dd>{money(cart.totalCents)}</dd></div>
        </dl>
        <button type="button" className="btn primary big" disabled={blocked} onClick={onPlace}>
          <span>{busy ? 'מתבצע תשלום…' : 'ביצוע הזמנה'}</span><span>{money(cart.totalCents)}</span>
        </button>
      </footer>
    </aside>
  );
}
