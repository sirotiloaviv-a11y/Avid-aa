import { History, PackagePlus, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Dialog, Empty, Field, LoadError, Pill, STATUS, Skeleton, useToast } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { dateTime, quantity } from '../lib/format.js';
import { notifyChange, useQuery } from '../lib/hooks.js';

const TYPES = { opening: 'Opening count', sale: 'Sale', restock: 'Restock', adjustment: 'Correction', void: 'Void' };
const toNumber = (v) => (v === '' ? null : Number(v));

function useSubmit(action, done) {
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try { const r = await action(); notifyChange(['inventory']); done(r); }
    catch (err) { setError(err); setBusy(false); }
  };
  return { error, busy, submit };
}

function ItemDialog({ item, categories, onClose }) {
  const [f, setF] = useState(() => item ?? { name: '', category: '', unit: 'g', stock: '', minStock: '', fullStock: '' });
  const toast = useToast();
  const { error, busy, submit } = useSubmit(
    () => {
      const body = { name: f.name, category: f.category, unit: f.unit, minStock: toNumber(f.minStock), fullStock: toNumber(f.fullStock) };
      // Only send the count when it was edited, so sales made meanwhile are kept.
      if (!item || String(f.stock) !== String(item.stock)) body.stock = toNumber(f.stock);
      return item ? api.put(`/inventory/${item.id}`, body) : api.post('/inventory', body);
    },
    (r) => { toast(item ? `${r.name} updated` : `${r.name} added`); onClose(); },
  );
  const bind = (k) => ({ className: 'input', required: true, value: f[k], onChange: (e) => setF({ ...f, [k]: e.target.value }) });
  const err = (k) => error?.details?.field === k && error.message;
  const number = { type: 'number', min: 0, step: 'any', inputMode: 'decimal' };
  return (
    <Dialog title={item ? `Edit ${item.name}` : 'Add inventory item'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <Field label="Ingredient name" error={err('name')}><input {...bind('name')} maxLength={60} autoFocus /></Field>
        <div className="row">
          <Field label="Category"><input {...bind('category')} list="inv-categories" maxLength={40} /></Field>
          <datalist id="inv-categories">{categories.map((c) => <option key={c}>{c}</option>)}</datalist>
          <Field label="Measurement unit">
            <select {...bind('unit')}>{[...new Set(['g', 'ml', 'pcs', f.unit])].map((u) => <option key={u}>{u}</option>)}</select>
          </Field>
        </div>
        <div className="row">
          <Field label={`Current stock (${f.unit})`}><input {...bind('stock')} {...number} /></Field>
          <Field label={`Minimum stock (${f.unit})`} hint="Low stock at or below this"><input {...bind('minStock')} {...number} /></Field>
          <Field label={`Full stock (${f.unit})`} hint="Fills the bar" error={err('fullStock')}><input {...bind('fullStock')} {...number} /></Field>
        </div>
        {error && !['name', 'fullStock'].includes(error.details?.field) && <p className="bad" role="alert">{error.message}</p>}
        <footer className="dialog-foot"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy}>{item ? 'Save changes' : 'Add item'}</button></footer>
      </form>
    </Dialog>
  );
}

function RestockDialog({ item, onClose }) {
  const gap = Math.max(0, Math.round((item.fullStock - item.stock) * 1000) / 1000);
  const [qty, setQty] = useState(gap ? String(gap) : '');
  const [note, setNote] = useState('');
  const toast = useToast();
  const { error, busy, submit } = useSubmit(
    () => api.post(`/inventory/${item.id}/restock`, { quantity: toNumber(qty), note }),
    (r) => { toast(`${r.name} restocked to ${quantity(r.stock, r.unit)}`); onClose(); },
  );
  return (
    <Dialog title={`Restock ${item.name}`} description={`${quantity(item.stock, item.unit)} in stock now`} onClose={onClose} className="narrow">
      <form className="form" onSubmit={submit}>
        <Field label={`Quantity received (${item.unit})`} hint={`New stock: ${quantity(item.stock + (Number(qty) || 0), item.unit)}${gap ? `. Filled in to reach ${quantity(item.fullStock, item.unit)}` : ''}`}>
          <input className="input" type="number" min="0" step="any" inputMode="decimal" required autoFocus value={qty} onChange={(e) => setQty(e.target.value)} />
        </Field>
        <Field label="Supplier or note (optional)"><input className="input" maxLength={120} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        {error && <p className="bad" role="alert">{error.message}</p>}
        <footer className="dialog-foot"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy}>Add stock</button></footer>
      </form>
    </Dialog>
  );
}

const usage = ({ products, addOns }) => [...products, ...addOns.map((a) => `${a} add-on`)];

function DeleteDialog({ item, onClose }) {
  const { data } = useQuery(`/inventory/${item.id}`);
  const toast = useToast();
  const { error, busy, submit } = useSubmit(
    () => api.del(`/inventory/${item.id}`, { detach: used.length ? 1 : '' }),
    () => { toast(`${item.name} deleted`); onClose(); },
  );
  const used = data ? usage(data.usedBy) : [];
  return (
    <Dialog title={`Delete ${item.name}?`} onClose={onClose} className="narrow">
      <div className="form">
        {!data ? <Skeleton rows={2} /> : used.length ? (
          <p>It is used by {used.slice(0, 6).join(', ')}{used.length > 6 && ` and ${used.length - 6} more`}. Those products stay on sale but stop tracking this ingredient{data.usedBy.addOns.length > 0 && ', and the add-ons come off the menu'}.</p>
        ) : <p>No product uses it. Past stock movements are kept in the database.</p>}
        {error && <p className="bad" role="alert">{error.message}</p>}
        <footer className="dialog-foot"><button type="button" className="btn" onClick={onClose}>Keep item</button><button type="button" className="btn danger" disabled={busy || !data} onClick={submit}>Delete item</button></footer>
      </div>
    </Dialog>
  );
}

function HistoryDialog({ item, onClose }) {
  const { data, error, reload } = useQuery(`/inventory/${item.id}`, { topics: ['inventory'] });
  return (
    <Dialog title={item.name} description={data ? `${quantity(data.item.stock, item.unit)} in stock` : ' '} onClose={onClose}>
      <div className="dialog-scroll">
        {error ? <LoadError error={error} onRetry={reload} /> : !data ? <Skeleton rows={5} /> : (
          <>
            <h3>Used in</h3>
            <p className="muted">{usage(data.usedBy).join(', ') || 'No products yet'}</p>
            <h3>Stock movements</h3>
            <ul className="moves">
              {data.transactions.map((t) => (
                <li key={t.id}>
                  <div><strong>{TYPES[t.type]}</strong><small>{[t.note !== TYPES[t.type] && t.note, t.user, dateTime(t.createdAt)].filter(Boolean).join(', ')}</small></div>
                  <div className="n"><strong>{t.change > 0 ? '+' : ''}{quantity(t.change, item.unit)}</strong><small>{quantity(t.stockAfter, item.unit)} left</small></div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Dialog>
  );
}

const DIALOGS = { edit: ItemDialog, restock: RestockDialog, remove: DeleteDialog, history: HistoryDialog };

export function Inventory({ user }) {
  const { data, error, reload } = useQuery('/inventory', { topics: ['inventory'] });
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [category, setCategory] = useState('');
  const [dialog, setDialog] = useState(null); // [type, item?]
  if (!data) return error ? <LoadError error={error} onRetry={reload} /> : <Skeleton rows={9} className="grid-skeleton" />;

  const admin = user.role === 'admin';
  const categories = [...new Set(data.map((i) => i.category))];
  const order = { out: 0, low: 1, ok: 2 };
  const items = data
    .filter((i) => (status === 'all' || i.status === status) && (!category || i.category === category) && i.name.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => order[a.status] - order[b.status]);
  const Open = dialog && DIALOGS[dialog[0]];

  return (
    <>
      <header className="page-head">
        <div><h1>Inventory</h1><p>{admin ? 'Stock goes down by itself as orders are completed' : 'Ask an admin to add or restock items'}</p></div>
        {admin && <button type="button" className="btn primary" onClick={() => setDialog(['edit'])}><Plus size={18} /> Add item</button>}
      </header>
      <div className="filters">
        <div className="search"><Search size={18} /><input className="input" type="search" placeholder="Search ingredients" aria-label="Search ingredients" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <div className="chips">
          {['all', 'ok', 'low', 'out'].map((s) => (
            <button type="button" key={s} className="chip" aria-pressed={status === s} onClick={() => setStatus(s)}>
              {s === 'all' ? 'All' : STATUS[s]} <span>{s === 'all' ? data.length : data.filter((i) => i.status === s).length}</span>
            </button>
          ))}
        </div>
        <select className="input" aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>{categories.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      {!items.length && <Empty title="No items match"><button type="button" className="text-btn" onClick={() => { setSearch(''); setStatus('all'); setCategory(''); }}>Clear filters</button></Empty>}
      <div className="inventory-grid">
        {items.map((i) => (
          <article key={i.id} className="card stock" data-item={i.name}>
            <header><div><h2>{i.name}</h2><small>{i.category}</small></div><Pill status={i.status} /></header>
            <p className="level"><strong>{quantity(i.stock, i.unit)}</strong> <small>of {quantity(i.fullStock, i.unit)}</small></p>
            <div className={`meter ${i.status}`} role="meter" aria-label={`${i.name} stock`} aria-valuenow={i.stock} aria-valuemin={0} aria-valuemax={i.fullStock}>
              <i style={{ width: `${Math.min(100, (i.stock / i.fullStock) * 100)}%` }} />
              <u style={{ left: `${Math.min(100, (i.minStock / i.fullStock) * 100)}%` }} />
            </div>
            <small>Minimum {quantity(i.minStock, i.unit)}</small>
            <footer>
              {admin && <button type="button" className="btn" onClick={() => setDialog(['restock', i])}><PackagePlus size={17} /> Restock</button>}
              <button type="button" className="icon-btn" aria-label={`History of ${i.name}`} title="History" onClick={() => setDialog(['history', i])}><History size={18} /></button>
              {admin && <button type="button" className="icon-btn" aria-label={`Edit ${i.name}`} title="Edit" onClick={() => setDialog(['edit', i])}><Pencil size={17} /></button>}
              {admin && <button type="button" className="icon-btn" aria-label={`Delete ${i.name}`} title="Delete" onClick={() => setDialog(['remove', i])}><Trash2 size={17} /></button>}
            </footer>
          </article>
        ))}
      </div>
      {Open && <Open item={dialog[1]} categories={categories} onClose={() => setDialog(null)} />}
    </>
  );
}
