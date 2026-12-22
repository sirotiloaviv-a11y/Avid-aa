import { ArrowLeft, ReceiptText, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { paymentLabel } from '../../shared/pos.js';
import { ProductIcon } from '../components/icons.jsx';
import { ReceiptDialog } from '../components/Receipt.jsx';
import { Empty, LoadError, Pill, Skeleton, useToast } from '../components/ui.jsx';
import { WeekChart } from '../components/WeekChart.jsx';
import { api } from '../lib/api.js';
import { count, dayLabel, money, percent, shopHour, time } from '../lib/format.js';
import { useQuery } from '../lib/hooks.js';

function Delta({ now, before }) {
  if (!before) return <small>אתמול עד השעה הזו לא היו מכירות</small>;
  const pct = Math.round(((now - before) / before) * 100);
  return <small><b className={pct < 0 ? 'down' : 'up'}>{percent(pct)}</b> לעומת אתמול בשעה זו</small>;
}

export function Dashboard({ user }) {
  const { data: d, error, reload } = useQuery('/dashboard', { topics: ['orders', 'inventory'], every: 60_000 });
  const [open, setOpen] = useState(null);
  const toast = useToast();
  if (!d) return error ? <LoadError error={error} onRetry={reload} /> : <Skeleton rows={7} />;

  const hour = shopHour();
  const greeting = hour < 12 ? 'בוקר טוב' : hour < 18 ? 'צהריים טובים' : 'ערב טוב';
  const week = d.week.reduce((n, x) => n + x.salesCents, 0);
  const weekPct = d.previousWeekSalesCents ? Math.round((week / d.previousWeekSalesCents - 1) * 100) : null;
  const out = d.lowStock.filter((i) => i.status === 'out');
  const top = d.topProducts[0]?.quantity ?? 1;
  const view = (id) => api.get(`/orders/${id}`).then(setOpen, (e) => toast(e.message, 'error'));

  return (
    <>
      <header className="page-head">
        <div><h1>{greeting}, {user.name.split(' ')[0]}</h1><p>{dayLabel(d.date, { weekday: 'long', month: 'long', day: 'numeric' })}</p></div>
        <a className="btn primary" href="#new-order">הזמנה חדשה</a>
      </header>

      {d.lowStock.length > 0 && (
        <a className={`banner ${out.length ? 'out' : ''}`} href="#inventory">
          <TriangleAlert size={20} strokeWidth={1.8} />
          <p>
            <strong>{count(d.lowStock.length, 'פריט אחד דורש', 'פריטים דורשים')} חידוש מלאי.</strong>{' '}
            {d.lowStock.slice(0, 4).map((i) => `${i.name}${i.status === 'out' ? ' (אזל)' : ''}`).join(', ')}{d.lowStock.length > 4 && ` ועוד ${d.lowStock.length - 4}`}
          </p>
          <span>למלאי <ArrowLeft size={16} /></span>
        </a>
      )}

      <section className="stats card" aria-label="היום">
        <div className="lead"><span>מכירות היום</span><strong>{money(d.today.salesCents)}</strong><Delta now={d.today.salesCents} before={d.yesterdaySoFar.salesCents} />{d.today.tipsCents > 0 && <small>מתוכם {money(d.today.tipsCents)} טיפים לעובדים</small>}</div>
        <div><span>הזמנות היום</span><strong>{d.today.orders}</strong><Delta now={d.today.orders} before={d.yesterdaySoFar.orders} /></div>
        <div><span>ממוצע להזמנה</span><strong>{money(d.today.averageCents)}</strong><Delta now={d.today.averageCents} before={d.yesterdaySoFar.averageCents} /></div>
        <div><span>פריטים במלאי נמוך</span><strong>{d.lowStock.length}</strong><small>{out.length ? count(out.length, 'פריט אחד אזל', 'פריטים אזלו') : 'אין פריטים שאזלו'}</small></div>
      </section>

      <div className="split">
        <section className="card">
          <header className="card-head">
            <h2>מכירות שבועיות</h2>
            <p>{money(week)} ב־7 הימים האחרונים{weekPct != null && `, ${weekPct >= 0 ? 'עלייה' : 'ירידה'} של ${Math.abs(weekPct)}% לעומת השבוע שקדם`}</p>
          </header>
          <WeekChart days={d.week} />
        </section>
        <section className="card">
          <header className="card-head"><h2>5 המוצרים הנמכרים</h2><p>יחידות ב־7 הימים האחרונים</p></header>
          <ol className="top">
            {d.topProducts.map((p) => (
              <li key={p.productId} title={`${p.name}: ${p.quantity} יחידות, ${money(p.salesCents)}`}>
                <span className="tile"><ProductIcon name={p.icon} size={19} /></span>
                <div><span>{p.name}</span><i><u style={{ width: `${(p.quantity / top) * 100}%` }} /></i></div>
                <b>{p.quantity}</b>
              </li>
            ))}
          </ol>
          {!d.topProducts.length && <Empty title="אין מכירות השבוע">המוצרים הנמכרים יופיעו אחרי ההזמנה הראשונה.</Empty>}
        </section>
      </div>

      <section className="card flush">
        <header className="card-head"><h2>הזמנות אחרונות</h2><a className="text-btn" href="#orders">לכל ההזמנות</a></header>
        {d.recentOrders.length ? (
          <table className="table stack">
            <thead><tr><th>מספר הזמנה</th><th>שעה</th><th>פריטים</th><th>תשלום</th><th>סטטוס</th><th className="n">סה״כ</th></tr></thead>
            <tbody>
              {d.recentOrders.map((o) => (
                <tr key={o.id} onClick={() => view(o.id)}>
                  <td className="id"><button type="button" className="link">{o.orderNumber}</button></td>
                  <td className="when">{o.businessDate === d.date ? time(o.createdAt) : `${dayLabel(o.businessDate, { day: '2-digit', month: '2-digit' })}, ${time(o.createdAt)}`}</td>
                  <td className="what">{o.items}</td><td className="how">{paymentLabel(o.paymentMethod)}</td><td className="state"><Pill status={o.status} /></td><td className="n">{money(o.totalCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <Empty icon={ReceiptText} title="אין עדיין הזמנות">הזמנות שהושלמו יופיעו כאן מיד.</Empty>}
      </section>
      {open && <ReceiptDialog order={open} canVoid={user.role === 'admin'} onClose={() => setOpen(null)} />}
    </>
  );
}
