import { ChevronLeft, ChevronRight, Download, ReceiptText, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PAYMENT_METHODS, paymentLabel } from '../../shared/pos.js';
import { ReceiptDialog } from '../components/Receipt.jsx';
import { DateField, Empty, LoadError, Pill, Skeleton, useToast } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { addDays, count, dateTime, money, today } from '../lib/format.js';
import { useDebounced, useQuery } from '../lib/hooks.js';
import { platform } from '../lib/platform.js';

const NONE = { search: '', from: '', to: '', payment: '', status: '' };

export function Orders({ user }) {
  const [f, setF] = useState(NONE);
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(null);
  const [exporting, setExporting] = useState(false);
  const toast = useToast();
  const search = useDebounced(f.search);
  const filters = { ...f, search };
  const { data, error, loading, reload } = useQuery('/orders', { query: { ...filters, page }, topics: ['orders'] });
  const set = (patch) => { setF((x) => ({ ...x, ...patch })); setPage(1); };
  useEffect(() => { if (data && data.page !== page && !loading) setPage(data.page); }, [data, loading]); // eslint-disable-line

  const now = today();
  const ranges = [['כל הזמן', '', ''], ['היום', now, now], ['אתמול', addDays(now, -1), addDays(now, -1)], ['7 ימים אחרונים', addDays(now, -6), now]];
  const view = (id) => api.get(`/orders/${id}`).then(setOpen, (e) => toast(e.message, 'error'));
  const exportCsv = async () => {
    setExporting(true);
    try {
      const text = await api.get('/orders/export', filters);
      await platform.saveFile({ filename: `brewpoint-orders-${now}.csv`, text, type: 'text/csv;charset=utf-8' });
      toast(`יוצאו לקובץ: ${count(data.count, 'הזמנה אחת', 'הזמנות')}`);
    } catch (e) { toast(e.message || 'הקובץ לא נשמר', 'error'); }
    setExporting(false);
  };

  return (
    <>
      <header className="page-head">
        <div><h1>היסטוריית הזמנות</h1><p>{data ? `${count(data.count, 'הזמנה אחת', 'הזמנות')}, ${money(data.salesCents)} במכירות שהושלמו${data.tipsCents ? `, מתוכם ${money(data.tipsCents)} טיפים לעובדים` : ''}` : '\u00a0'}</p></div>
        <button type="button" className="btn" onClick={exportCsv} disabled={exporting || !data?.count}><Download size={17} /> ייצוא CSV</button>
      </header>
      <div className="filters">
        <div className="search">
          <Search size={18} />
          <input className="input" type="search" placeholder="מספר הזמנה, מוצר או קופאי/ת" aria-label="חיפוש הזמנות" value={f.search} onChange={(e) => set({ search: e.target.value })} />
        </div>
        <div className="chips">
          {ranges.map(([label, from, to]) => (
            <button type="button" key={label} className="chip" aria-pressed={f.from === from && f.to === to} onClick={() => set({ from, to })}>{label}</button>
          ))}
        </div>
        <div className="dates">
          <DateField label="מתאריך" value={f.from} max={f.to || undefined} onChange={(e) => set({ from: e.target.value })} />
          <span>עד</span>
          <DateField label="עד תאריך" value={f.to} min={f.from || undefined} onChange={(e) => set({ to: e.target.value })} />
        </div>
        <select className="input" aria-label="אמצעי תשלום" value={f.payment} onChange={(e) => set({ payment: e.target.value })}>
          <option value="">כל התשלומים</option>
          {PAYMENT_METHODS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
        </select>
        <select className="input" aria-label="סטטוס" value={f.status} onChange={(e) => set({ status: e.target.value })}>
          <option value="">כל הסטטוסים</option><option value="completed">הושלמה</option><option value="voided">בוטלה</option>
        </select>
      </div>

      <section className={`card flush ${loading && data ? 'refreshing' : ''}`}>
        {error ? <LoadError error={error} onRetry={reload} /> : !data ? <Skeleton rows={10} /> : !data.count ? (
          <Empty icon={ReceiptText} title="לא נמצאו הזמנות"><button type="button" className="text-btn" onClick={() => set(NONE)}>ניקוי הסינון</button></Empty>
        ) : (
          <>
            <table className="table stack">
              <thead><tr><th>מספר הזמנה</th><th>תאריך ושעה</th><th>מוצרים</th><th>תשלום</th><th>סטטוס</th><th className="n">סה״כ</th></tr></thead>
              <tbody>
                {data.orders.map((o) => (
                  <tr key={o.id} onClick={() => view(o.id)}>
                    <td className="id"><button type="button" className="link" aria-label={`צפייה בהזמנה ${o.orderNumber}`}>{o.orderNumber}</button></td>
                    <td className="when">{dateTime(o.createdAt)}</td>
                    <td className="what">{o.items}</td>
                    <td className="how">{paymentLabel(o.paymentMethod)}</td>
                    <td className="state"><Pill status={o.status} /></td>
                    <td className="n">{money(o.totalCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <footer className="pager">
              <span>{(data.page - 1) * data.pageSize + 1} עד {(data.page - 1) * data.pageSize + data.orders.length} מתוך {data.count.toLocaleString('he-IL')}</span>
              <button type="button" className="icon-btn" aria-label="העמוד הקודם" disabled={data.page <= 1} onClick={() => setPage(data.page - 1)}><ChevronRight size={20} /></button>
              <button type="button" className="icon-btn" aria-label="העמוד הבא" disabled={data.page >= data.pages} onClick={() => setPage(data.page + 1)}><ChevronLeft size={20} /></button>
            </footer>
          </>
        )}
      </section>
      {open && <ReceiptDialog order={open} canVoid={user.role === 'admin'} onClose={() => setOpen(null)} />}
    </>
  );
}
