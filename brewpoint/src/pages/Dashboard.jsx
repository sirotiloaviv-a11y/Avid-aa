import { ArrowRight, ReceiptText, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { paymentLabel } from '../../shared/pos.js';
import { ProductIcon } from '../components/icons.jsx';
import { ReceiptDialog } from '../components/Receipt.jsx';
import { Empty, LoadError, Pill, Skeleton, useToast } from '../components/ui.jsx';
import { WeekChart } from '../components/WeekChart.jsx';
import { api } from '../lib/api.js';
import { count, dayLabel, money, shopHour, time } from '../lib/format.js';
import { useQuery } from '../lib/hooks.js';

function Delta({ now, before }) {
  if (!before) return <small>No sales by this time yesterday</small>;
  const pct = Math.round(((now - before) / before) * 100);
  return <small><b className={pct < 0 ? 'down' : 'up'}>{pct > 0 ? '+' : ''}{pct}%</b> vs this time yesterday</small>;
}

export function Dashboard({ user }) {
  const { data: d, error, reload } = useQuery('/dashboard', { topics: ['orders', 'inventory'], every: 60_000 });
  const [open, setOpen] = useState(null);
  const toast = useToast();
  if (!d) return error ? <LoadError error={error} onRetry={reload} /> : <Skeleton rows={7} />;

  const hour = shopHour();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const week = d.week.reduce((n, x) => n + x.salesCents, 0);
  const weekPct = d.previousWeekSalesCents ? Math.round((week / d.previousWeekSalesCents - 1) * 100) : null;
  const out = d.lowStock.filter((i) => i.status === 'out');
  const top = d.topProducts[0]?.quantity ?? 1;
  const view = (id) => api.get(`/orders/${id}`).then(setOpen, (e) => toast(e.message, 'error'));

  return (
    <>
      <header className="page-head">
        <div><h1>{greeting}, {user.name.split(' ')[0]}</h1><p>{dayLabel(d.date, { weekday: 'long', month: 'long', day: 'numeric' })}</p></div>
        <a className="btn primary" href="#new-order">New order</a>
      </header>

      {d.lowStock.length > 0 && (
        <a className={`banner ${out.length ? 'out' : ''}`} href="#inventory">
          <TriangleAlert size={20} strokeWidth={1.8} />
          <p>
            <strong>{count(d.lowStock.length, 'item needs', 'items need')} restocking.</strong>{' '}
            {d.lowStock.slice(0, 4).map((i) => `${i.name}${i.status === 'out' ? ' (out)' : ''}`).join(', ')}{d.lowStock.length > 4 && ` and ${d.lowStock.length - 4} more`}
          </p>
          <span>View inventory <ArrowRight size={16} /></span>
        </a>
      )}

      <section className="stats card" aria-label="Today">
        <div className="lead"><span>Today's sales</span><strong>{money(d.today.salesCents)}</strong><Delta now={d.today.salesCents} before={d.yesterdaySoFar.salesCents} /></div>
        <div><span>Orders today</span><strong>{d.today.orders}</strong><Delta now={d.today.orders} before={d.yesterdaySoFar.orders} /></div>
        <div><span>Average order value</span><strong>{money(d.today.averageCents)}</strong><Delta now={d.today.averageCents} before={d.yesterdaySoFar.averageCents} /></div>
        <div><span>Low stock items</span><strong>{d.lowStock.length}</strong><small>{out.length ? `${out.length} out of stock` : 'None out of stock'}</small></div>
      </section>

      <div className="split">
        <section className="card">
          <header className="card-head">
            <h2>Weekly sales</h2>
            <p>{money(week)} in the last 7 days{weekPct != null && `, ${weekPct >= 0 ? 'up' : 'down'} ${Math.abs(weekPct)}% on the 7 before`}</p>
          </header>
          <WeekChart days={d.week} />
        </section>
        <section className="card">
          <header className="card-head"><h2>Top 5 best sellers</h2><p>Units sold in the last 7 days</p></header>
          <ol className="top">
            {d.topProducts.map((p) => (
              <li key={p.productId} title={`${p.name}: ${p.quantity} sold, ${money(p.salesCents)}`}>
                <span className="tile"><ProductIcon name={p.icon} size={19} /></span>
                <div><span>{p.name}</span><i><u style={{ width: `${(p.quantity / top) * 100}%` }} /></i></div>
                <b>{p.quantity}</b>
              </li>
            ))}
          </ol>
          {!d.topProducts.length && <Empty title="No sales this week">Best sellers appear after the first order.</Empty>}
        </section>
      </div>

      <section className="card flush">
        <header className="card-head"><h2>Recent orders</h2><a className="text-btn" href="#orders">See all orders</a></header>
        {d.recentOrders.length ? (
          <table className="table stack">
            <thead><tr><th>Order ID</th><th>Time</th><th>Items</th><th>Payment</th><th>Status</th><th className="n">Total</th></tr></thead>
            <tbody>
              {d.recentOrders.map((o) => (
                <tr key={o.id} onClick={() => view(o.id)}>
                  <td className="id"><button type="button" className="link">{o.orderNumber}</button></td>
                  <td className="when">{o.businessDate === d.date ? time(o.createdAt) : `${dayLabel(o.businessDate, { month: 'short', day: 'numeric' })}, ${time(o.createdAt)}`}</td>
                  <td className="what">{o.items}</td><td className="how">{paymentLabel(o.paymentMethod)}</td><td className="state"><Pill status={o.status} /></td><td className="n">{money(o.totalCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <Empty icon={ReceiptText} title="No orders yet">Completed orders show up here right away.</Empty>}
      </section>
      {open && <ReceiptDialog order={open} canVoid={user.role === 'admin'} onClose={() => setOpen(null)} />}
    </>
  );
}
