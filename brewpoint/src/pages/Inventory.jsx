import { History, PackagePlus, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Dialog, Empty, Field, LoadError, Pill, STATUS, Skeleton, useToast } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { dateTime, quantity, unitLabel } from '../lib/format.js';
import { notifyChange, useQuery } from '../lib/hooks.js';

const TYPES = { opening: 'ספירת פתיחה', sale: 'מכירה', restock: 'חידוש מלאי', adjustment: 'תיקון', void: 'ביטול הזמנה' };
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
    (r) => { toast(item ? `הפריט ${r.name} עודכן` : `הפריט ${r.name} נוסף`); onClose(); },
  );
  const bind = (k) => ({ className: 'input', required: true, value: f[k], onChange: (e) => setF({ ...f, [k]: e.target.value }) });
  const err = (k) => error?.details?.field === k && error.message;
  const number = { type: 'number', min: 0, step: 'any', inputMode: 'decimal' };
  return (
    <Dialog title={item ? `עריכת ${item.name}` : 'הוספת פריט מלאי'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <Field label="שם הרכיב" error={err('name')}><input {...bind('name')} maxLength={60} autoFocus /></Field>
        <div className="row">
          <Field label="קטגוריה"><input {...bind('category')} list="inv-categories" maxLength={40} /></Field>
          <datalist id="inv-categories">{categories.map((c) => <option key={c}>{c}</option>)}</datalist>
          <Field label="יחידת מידה">
            <select {...bind('unit')}>{[...new Set(['g', 'ml', 'pcs', f.unit])].map((u) => <option key={u} value={u}>{unitLabel(u)}</option>)}</select>
          </Field>
        </div>
        <div className="row">
          <Field label={`מלאי נוכחי (${unitLabel(f.unit)})`}><input {...bind('stock')} {...number} /></Field>
          <Field label={`מלאי מינימום (${unitLabel(f.unit)})`} hint="מתחת לכמות הזו המלאי נמוך"><input {...bind('minStock')} {...number} /></Field>
          <Field label={`מלאי מלא (${unitLabel(f.unit)})`} hint="100% בסרגל המלאי" error={err('fullStock')}><input {...bind('fullStock')} {...number} /></Field>
        </div>
        {error && !['name', 'fullStock'].includes(error.details?.field) && <p className="bad" role="alert">{error.message}</p>}
        <footer className="dialog-foot"><button type="button" className="btn" onClick={onClose}>חזרה</button><button className="btn primary" disabled={busy}>{item ? 'שמירת שינויים' : 'הוספת פריט'}</button></footer>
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
    (r) => { toast(`המלאי של ${r.name} עודכן ל־${quantity(r.stock, r.unit)}`); onClose(); },
  );
  return (
    <Dialog title={`חידוש מלאי: ${item.name}`} description={`כעת במלאי: ${quantity(item.stock, item.unit)}`} onClose={onClose} className="narrow">
      <form className="form" onSubmit={submit}>
        <Field label={`כמות שהתקבלה (${unitLabel(item.unit)})`} hint={`מלאי חדש: ${quantity(item.stock + (Number(qty) || 0), item.unit)}${gap ? `. הושלם אוטומטית עד ${quantity(item.fullStock, item.unit)}` : ''}`}>
          <input className="input" type="number" min="0" step="any" inputMode="decimal" required autoFocus value={qty} onChange={(e) => setQty(e.target.value)} />
        </Field>
        <Field label="ספק או הערה (לא חובה)"><input className="input" maxLength={120} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        {error && <p className="bad" role="alert">{error.message}</p>}
        <footer className="dialog-foot"><button type="button" className="btn" onClick={onClose}>חזרה</button><button className="btn primary" disabled={busy}>הוספה למלאי</button></footer>
      </form>
    </Dialog>
  );
}

const usage = ({ products, addOns }) => [...products, ...addOns.map((a) => `תוספת ${a}`)];

function DeleteDialog({ item, onClose }) {
  const { data } = useQuery(`/inventory/${item.id}`);
  const toast = useToast();
  const { error, busy, submit } = useSubmit(
    () => api.del(`/inventory/${item.id}`, { detach: used.length ? 1 : '' }),
    () => { toast(`הפריט ${item.name} נמחק`); onClose(); },
  );
  const used = data ? usage(data.usedBy) : [];
  return (
    <Dialog title={`למחוק את ${item.name}?`} onClose={onClose} className="narrow">
      <div className="form">
        {!data ? <Skeleton rows={2} /> : used.length ? (
          <p>הפריט נמצא בשימוש: {used.slice(0, 6).join(', ')}{used.length > 6 && ` ועוד ${used.length - 6}`}. המוצרים יישארו למכירה בלי מעקב אחר הרכיב הזה{data.usedBy.addOns.length > 0 && ', והתוספות יוסרו מהתפריט'}.</p>
        ) : <p>אף מוצר לא משתמש בפריט. תנועות המלאי הקודמות יישמרו במסד הנתונים.</p>}
        {error && <p className="bad" role="alert">{error.message}</p>}
        <footer className="dialog-foot"><button type="button" className="btn" onClick={onClose}>השארת הפריט</button><button type="button" className="btn danger" disabled={busy || !data} onClick={submit}>מחיקת פריט</button></footer>
      </div>
    </Dialog>
  );
}

function HistoryDialog({ item, onClose }) {
  const { data, error, reload } = useQuery(`/inventory/${item.id}`, { topics: ['inventory'] });
  return (
    <Dialog title={item.name} description={data ? `במלאי: ${quantity(data.item.stock, item.unit)}` : ' '} onClose={onClose}>
      <div className="dialog-scroll">
        {error ? <LoadError error={error} onRetry={reload} /> : !data ? <Skeleton rows={5} /> : (
          <>
            <h3>היכן הפריט בשימוש</h3>
            <p className="muted">{usage(data.usedBy).join(', ') || 'אין עדיין מוצרים'}</p>
            <h3>תנועות מלאי</h3>
            <ul className="moves">
              {data.transactions.map((t) => (
                <li key={t.id}>
                  <div><strong>{TYPES[t.type]}</strong><small>{[t.note !== TYPES[t.type] && t.note, t.user, dateTime(t.createdAt)].filter(Boolean).join(', ')}</small></div>
                  <div className="n"><strong>{quantity(t.change, item.unit, true)}</strong><small>נותר {quantity(t.stockAfter, item.unit)}</small></div>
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
        <div><h1>מלאי</h1><p>{admin ? 'המלאי מתעדכן אוטומטית עם כל הזמנה' : 'הוספה וחידוש מלאי זמינים למנהלים'}</p></div>
        {admin && <button type="button" className="btn primary" onClick={() => setDialog(['edit'])}><Plus size={18} /> הוספת פריט</button>}
      </header>
      <div className="filters">
        <div className="search"><Search size={18} /><input className="input" type="search" placeholder="חיפוש רכיבים" aria-label="חיפוש רכיבים" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <div className="chips">
          {['all', 'ok', 'low', 'out'].map((s) => (
            <button type="button" key={s} className="chip" aria-pressed={status === s} onClick={() => setStatus(s)}>
              {s === 'all' ? 'הכול' : STATUS[s]} <span>{s === 'all' ? data.length : data.filter((i) => i.status === s).length}</span>
            </button>
          ))}
        </div>
        <select className="input" aria-label="קטגוריה" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">כל הקטגוריות</option>{categories.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      {!items.length && <Empty title="לא נמצאו פריטים"><button type="button" className="text-btn" onClick={() => { setSearch(''); setStatus('all'); setCategory(''); }}>ניקוי הסינון</button></Empty>}
      <div className="inventory-grid">
        {items.map((i) => (
          <article key={i.id} className="card stock" data-item={i.name}>
            <header><div><h2>{i.name}</h2><small>{i.category}</small></div><Pill status={i.status} /></header>
            <p className="level"><strong>{quantity(i.stock, i.unit)}</strong> <small>מתוך {quantity(i.fullStock, i.unit)}</small></p>
            <div className={`meter ${i.status}`} role="meter" aria-label={`מלאי ${i.name}`} aria-valuenow={i.stock} aria-valuemin={0} aria-valuemax={i.fullStock}>
              <i style={{ width: `${Math.min(100, (i.stock / i.fullStock) * 100)}%` }} />
              <u style={{ insetInlineStart: `${Math.min(100, (i.minStock / i.fullStock) * 100)}%` }} />
            </div>
            <small>מינימום {quantity(i.minStock, i.unit)}</small>
            <footer>
              {admin && <button type="button" className="btn" onClick={() => setDialog(['restock', i])}><PackagePlus size={17} /> חידוש מלאי</button>}
              <button type="button" className="icon-btn" aria-label={`תנועות של ${i.name}`} title="תנועות" onClick={() => setDialog(['history', i])}><History size={18} /></button>
              {admin && <button type="button" className="icon-btn" aria-label={`עריכת ${i.name}`} title="עריכה" onClick={() => setDialog(['edit', i])}><Pencil size={17} /></button>}
              {admin && <button type="button" className="icon-btn" aria-label={`מחיקת ${i.name}`} title="מחיקה" onClick={() => setDialog(['remove', i])}><Trash2 size={17} /></button>}
            </footer>
          </article>
        ))}
      </div>
      {Open && <Open item={dialog[1]} categories={categories} onClose={() => setDialog(null)} />}
    </>
  );
}
