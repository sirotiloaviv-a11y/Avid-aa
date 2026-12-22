import { listInventory } from './inventory.js';
import { recentOrders } from './orders.js';
import { addDays, businessDate, businessTime } from './time.js';

// Sales figures include tips. The tip part is also reported, as it goes to the staff.
export function getDashboard({ db, now, tz }) {
  const instant = now();
  const today = businessDate(instant, tz);
  const weekStart = addDays(today, -6);
  const totals = (extra, args) => {
    const r = db.get(
      `SELECT COUNT(*) AS orders, COALESCE(SUM(total_cents), 0) AS sales, COALESCE(SUM(tip_cents), 0) AS tips FROM orders WHERE status = 'completed' AND ${extra}`, args);
    return { orders: r.orders, salesCents: r.sales, tipsCents: r.tips, averageCents: r.orders ? Math.round(r.sales / r.orders) : 0 };
  };
  const byDay = new Map(
    db.all(`SELECT business_date AS day, SUM(total_cents) AS sales, COUNT(*) AS orders FROM orders
            WHERE status = 'completed' AND business_date BETWEEN ? AND ? GROUP BY business_date`, [weekStart, today])
      .map((r) => [r.day, r]),
  );
  return {
    date: today,
    today: totals('business_date = ?', [today]),
    // Same point in the day yesterday, so a morning is not compared to a full day.
    yesterdaySoFar: totals('business_date = ? AND business_time <= ?', [addDays(today, -1), businessTime(instant, tz)]),
    week: Array.from({ length: 7 }, (_, i) => {
      const day = addDays(weekStart, i);
      return { date: day, salesCents: byDay.get(day)?.sales ?? 0, orders: byDay.get(day)?.orders ?? 0 };
    }),
    previousWeekSalesCents: totals('business_date BETWEEN ? AND ?', [addDays(today, -13), addDays(today, -7)]).salesCents,
    topProducts: db.all(
      `SELECT oi.product_id AS productId, oi.product_name AS name, p.icon, SUM(oi.quantity) AS quantity, SUM(oi.line_total_cents) AS salesCents
       FROM order_items oi JOIN orders o ON o.id = oi.order_id JOIN products p ON p.id = oi.product_id
       WHERE o.status = 'completed' AND o.business_date BETWEEN ? AND ?
       GROUP BY oi.product_id ORDER BY quantity DESC, salesCents DESC LIMIT 5`, [weekStart, today]),
    recentOrders: recentOrders(db, 6),
    lowStock: listInventory(db).filter((i) => i.status !== 'ok').sort((a, b) => a.stock / (a.minStock || 1) - b.stock / (b.minStock || 1)),
  };
}
