import { useEffect, useRef, useState } from 'react';
import { count, dayLabel, money } from '../lib/format.js';

const HEIGHT = 250;
const PAD = { top: 26, right: 58, bottom: 28, left: 4 };

function niceTicks(max) {
  const raw = Math.max(max, 100) / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
  return Array.from({ length: Math.ceil(max / step) + 1 || 1 }, (_, i) => i * step);
}

export function WeekChart({ days }) {
  const box = useRef(null);
  const [width, setWidth] = useState(600);
  const [active, setActive] = useState(null);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  const max = Math.max(...days.map((d) => d.salesCents));
  const ticks = niceTicks(max / 100);
  const top = Math.max(ticks.at(-1), 1) * 100;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const band = (width - PAD.left - PAD.right) / days.length;
  const xOf = (i) => width - PAD.right - band * (i + 0.5); // time runs right to left
  const barW = Math.min(24, band * 0.6);
  const y = (cents) => PAD.top + plotH * (1 - cents / top);
  const best = max > 0 ? days.findIndex((d) => d.salesCents === max) : -1;
  const shown = active == null ? null : days[active];

  return (
    <div className="week-chart" ref={box} onPointerLeave={() => setActive(null)}>
      <svg width={width} height={HEIGHT} direction="ltr" role="group" aria-label="מכירות בכל אחד מ־7 הימים האחרונים">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={width - PAD.right} y1={y(t * 100)} y2={y(t * 100)} className={t ? 'grid' : 'axis'} />
            <text x={width - PAD.right + 10} y={y(t * 100) + 4} textAnchor="start">₪{t.toLocaleString('en-US')}</text>
          </g>
        ))}
        {days.map((d, i) => {
          const cx = xOf(i);
          const yTop = y(d.salesCents);
          const h = PAD.top + plotH - yTop;
          const r = Math.min(4, h);
          const isToday = i === days.length - 1;
          return (
            <g key={d.date} className={`bar ${active === i ? 'on' : ''}`} tabIndex={0} role="img"
              aria-label={`${dayLabel(d.date, { weekday: 'long', month: 'long', day: 'numeric' })}: ${money(d.salesCents)}, ${count(d.orders, 'הזמנה אחת', 'הזמנות')}`}
              onPointerEnter={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)}>
              <rect x={cx - band / 2} y={PAD.top} width={band} height={plotH + PAD.bottom} className="hit" />
              {h > 0 && <path d={`M${cx - barW / 2} ${yTop + h}v${-(h - r)}q0 ${-r} ${r} ${-r}h${barW - 2 * r}q${r} 0 ${r} ${r}v${h - r}z`} />}
              {i === best && active !== i && <text x={cx} y={yTop - 8} textAnchor="middle" className="cap">{money(d.salesCents)}</text>}
              <text x={cx} y={HEIGHT - 8} textAnchor="middle" className={isToday ? 'now' : ''}>{isToday ? 'היום' : dayLabel(d.date, { weekday: 'short' })}</text>
            </g>
          );
        })}
      </svg>
      {shown && (
        <div className="tip" style={{ left: Math.min(Math.max(xOf(active), 75), width - 75), top: Math.max(y(shown.salesCents) - 10, 62) }}>
          <b>{money(shown.salesCents)}</b>
          <span>{dayLabel(shown.date, { weekday: 'short', day: '2-digit', month: '2-digit' })}, {count(shown.orders, 'הזמנה אחת', 'הזמנות')}</span>
        </div>
      )}
    </div>
  );
}
