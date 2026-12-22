import { ChevronLeft, ChevronRight, Download, ReceiptText, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PAYMENT_METHODS, paymentLabel } from '../../shared/pos.js';
import { ReceiptDialog } from '../components/Receipt.jsx';
import { Empty, LoadError, Pill, Skeleton, useToast } from '../components/ui.jsx';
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
  const ranges = [['All time', '', ''], ['Today', now, now], ['Yesterday', addDays(now, -1), addDays(now, -1)], ['Last 7 days', addDays(now, -6), now]];
  const view = (id) => api.get(`/orders/${id}`).then(setOpen, (e) => toast(e.message, 'error'));
  const exportCsv = async () => {
    setExporting(true);
    try {
      const text = await api.get('/orders/export', filters);
      await platform.saveFile({ filename: `brewpoint-orders-${now}.csv`, text, type: 'text/csv;charset=utf-8' });
      toast(`Exported ${count(data.count, 'order')}`);
    } catch (e) { toast(e.message || 'The file was not saved', 'error'); }
    setExporting(false);
  };

  return (
    <>
      <header className="page-head">
        <div><h1>Order History</h1><p>{data ? `${count(data.count, 'order')}, ${money(data.salesCents)} in completed sales` : '\u00a0'}</p></div>
        <button type="button" className="btn" onClick={exportCsv} disabled={exporting || !data?.count}><Download size={17} /> Export CSV</button>
      </header>
      <div className="filters">
        <div className="search">
          <Search size={18} />
          <input className="input" type="search" placeholder="Order ID, product or cashier" aria-label="Search orders" value={f.search} onChange={(e) => set({ search: e.target.value })} />
        </div>
        <div className="chips">
          {ranges.map(([label, from, to]) => (
            <button type="button" key={label} className="chip" aria-pressed={f.from === from && f.to === to} onClick={() => set({ from, to })}>{label}</button>
          ))}
        </div>
        <div className="dates">
          <input className="input" type="date" aria-label="From date" value={f.from} max={f.to || undefined} onChange={(e) => set({ from: e.target.value })} />
          <span>to</span>
          <input className="input" type="date" aria-label="To date" value={f.to} min={f.from || undefined} onChange={(e) => set({ to: e.target.value })} />
        </div>
        <select className="input" aria-label="Payment method" value={f.payment} onChange={(e) => set({ payment: e.target.value })}>
          <option value="">All payments</option>
          {PAYMENT_METHODS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
        </select>
        <select className="input" aria-label="Status" value={f.status} onChange={(e) => set({ status: e.target.value })}>
          <option value="">All statuses</option><option value="completed">Completed</option><option value="voided">Voided</option>
        </select>
      </div>

      <section className={`card flush ${loading && data ? 'refreshing' : ''}`}>
        {error ? <LoadError error={error} onRetry={reload} /> : !data ? <Skeleton rows={10} /> : !data.count ? (
          <Empty icon={ReceiptText} title="No orders match"><button type="button" className="text-btn" onClick={() => set(NONE)}>Clear filters</button></Empty>
        ) : (
          <>
            <table className="table stack">
              <thead><tr><th>Order ID</th><th>Date and time</th><th>Products</th><th>Payment</th><th>Status</th><th className="n">Total</th></tr></thead>
              <tbody>
                {data.orders.map((o) => (
                  <tr key={o.id} onClick={() => view(o.id)}>
                    <td className="id"><button type="button" className="link" aria-label={`View order ${o.orderNumber}`}>{o.orderNumber}</button></td>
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
              <span>{(data.page - 1) * data.pageSize + 1} to {(data.page - 1) * data.pageSize + data.orders.length} of {data.count.toLocaleString('en-US')}</span>
              <button type="button" className="icon-btn" aria-label="Previous page" disabled={data.page <= 1} onClick={() => setPage(data.page - 1)}><ChevronLeft size={20} /></button>
              <button type="button" className="icon-btn" aria-label="Next page" disabled={data.page >= data.pages} onClick={() => setPage(data.page + 1)}><ChevronRight size={20} /></button>
            </footer>
          </>
        )}
      </section>
      {open && <ReceiptDialog order={open} canVoid={user.role === 'admin'} onClose={() => setOpen(null)} />}
    </>
  );
}
