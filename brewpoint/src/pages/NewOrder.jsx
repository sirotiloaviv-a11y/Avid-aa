import { Coffee, Search, X } from 'lucide-react';
import { useState } from 'react';
import { CartPanel } from '../components/CartPanel.jsx';
import { ProductIcon } from '../components/icons.jsx';
import { ProductDialog, firstAvailable } from '../components/ProductDialog.jsx';
import { ReceiptDialog } from '../components/Receipt.jsx';
import { Empty, LoadError, Skeleton, useToast } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { count, money } from '../lib/format.js';
import { notifyChange } from '../lib/hooks.js';

export function NewOrder({ catalog, cart }) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [editing, setEditing] = useState(null); // { product, line? }
  const [cartOpen, setCartOpen] = useState(false);
  const [placed, setPlaced] = useState(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const { data, error, reload } = catalog;
  if (!data) return error ? <LoadError error={error} onRetry={reload} /> : <Skeleton rows={9} className="grid-skeleton" />;

  const q = search.trim().toLowerCase();
  const products = data.products.filter((p) => (category === 'all' || p.category === category) && (!q || `${p.name} ${p.description}`.toLowerCase().includes(q)));
  const left = cart.remaining();

  const place = async () => {
    setBusy(true);
    try {
      const order = await api.post('/orders', cart.payload());
      cart.clear();
      setCartOpen(false);
      setPlaced(order);
      toast(`Order ${order.orderNumber} completed`);
      notifyChange(['orders', 'inventory']);
    } catch (e) {
      toast(e.message, 'error');
      if (e.status === 409 || e.status === 400) reload();
    }
    setBusy(false);
  };

  return (
    <>
      <section className="menu-side">
        <header className="page-head">
          <h1>New Order</h1>
          <div className="search">
            <Search size={18} />
            <input className="input" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search products" aria-label="Search products" />
            {search && <button type="button" className="icon-btn" onClick={() => setSearch('')} aria-label="Clear search"><X size={17} /></button>}
          </div>
        </header>
        <div className="chips" role="group" aria-label="Categories">
          {[{ slug: 'all', name: 'All Items' }, ...data.categories].map((c) => (
            <button type="button" key={c.slug} className="chip" aria-pressed={category === c.slug} onClick={() => setCategory(c.slug)}>{c.name}</button>
          ))}
        </div>
        <div className="products">
          {products.map((p) => {
            const soldOut = !firstAvailable(p, cart.index.options, left);
            return (
              <button type="button" key={p.id} className="product" disabled={soldOut} onClick={() => setEditing({ product: p })}>
                <span className="tile"><ProductIcon name={p.icon} /></span>
                <strong>{p.name}</strong>
                <small>{p.description}</small>
                <b>{money(p.priceCents)}{soldOut && <em>Sold out</em>}</b>
              </button>
            );
          })}
        </div>
        {!products.length && (
          <Empty icon={Coffee} title="No products match">
            <button type="button" className="text-btn" onClick={() => { setSearch(''); setCategory('all'); }}>Show all items</button>
          </Empty>
        )}
      </section>

      {cartOpen && <div className="scrim" onClick={() => setCartOpen(false)} />}
      <CartPanel cart={cart} open={cartOpen} onClose={() => setCartOpen(false)} busy={busy} onPlace={place} onEdit={(line) => setEditing({ product: line.product, line })} />
      {cart.count > 0 && !cartOpen && (
        <button type="button" className="btn primary big cart-bar" onClick={() => setCartOpen(true)}><span>View order, {count(cart.count, 'item')}</span><span>{money(cart.totalCents)}</span></button>
      )}
      {editing && <ProductDialog {...editing} cart={cart} onClose={() => setEditing(null)} />}
      {placed && <ReceiptDialog order={placed} justPlaced onClose={() => setPlaced(null)} />}
    </>
  );
}
