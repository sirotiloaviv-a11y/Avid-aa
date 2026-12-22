import { Flame, Trash2, TrendingDown, TrendingUp } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { WEEK_GOAL } from '../data.js';
import { addDays, addWeight, iso, parse, shortDate, streak, today, weekCount, weekStart } from '../lib.js';
import { Bar, Num, Segments, signed, Title, useApp } from '../ui.jsx';

const METRICS = { kg: { name: 'משקל', unit: 'ק"ג' }, waist: { name: 'היקף מותן', unit: 'ס"מ' } };

function Chart({ rows, metric, target }) {
  const box = useRef(null);
  const [W, setW] = useState(360);
  const [hot, setHot] = useState(null);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  useEffect(() => setHot(null), [metric, rows]);

  const H = 230, L = 34, R = 26, T = 26, B = 30;
  const vals = rows.map((r) => r[metric]);
  const lo0 = Math.min(...vals, target ?? Infinity), hi0 = Math.max(...vals, target ?? -Infinity);
  const step = [1, 2, 5, 10, 20, 50].find((n) => (hi0 - lo0) / n <= 4) ?? 100;
  const lo = Math.floor((lo0 - step * 0.2) / step) * step, hi = Math.ceil((hi0 + step * 0.2) / step) * step;
  const ticks = []; for (let v = lo; v <= hi; v += step) ticks.push(v);
  const t0 = parse(rows[0].d).getTime(), span = parse(rows.at(-1).d).getTime() - t0 || 1;
  const x = (r) => (rows.length === 1 ? (L + W - R) / 2 : L + ((parse(r.d) - t0) / span) * (W - L - R));
  const y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const line = 'M' + rows.map((r) => `${x(r).toFixed(1)} ${y(r[metric]).toFixed(1)}`).join('L');
  const i = hot ?? rows.length - 1, on = rows[i], unit = METRICS[metric].unit;
  const near = (e) => {
    const px = e.clientX - box.current.getBoundingClientRect().left;
    setHot(rows.reduce((b, r, k) => (Math.abs(x(r) - px) < Math.abs(x(rows[b]) - px) ? k : b), 0));
  };
  const key = (e) => {
    const n = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (n) { e.preventDefault(); setHot(Math.max(0, Math.min(rows.length - 1, i + n))); }
  };
  // תוויות תאריך: לא מציגים תווית שתיגע באחרונה
  const showDate = (r, k) => k === rows.length - 1 || (x(rows.at(-1)) - x(r) > 38 && (W > 330 || k % 2 === 0));

  return (
    <div ref={box} dir="ltr" className="relative touch-pan-y" tabIndex={0} role="group" onKeyDown={key} onPointerMove={near} onPointerDown={near} onPointerLeave={() => setHot(null)}
      aria-label={`גרף ${METRICS[metric].name}, מ-${vals[0]} ל-${vals.at(-1)} ${unit}. חצים למעבר בין מדידות`}>
      <svg width={W} height={H} className="block" aria-hidden="true">
        {ticks.map((v) => <g key={v}><path d={`M${L} ${y(v)}H${W - R}`} stroke="var(--color-raised)" /><text x={L - 8} y={y(v) + 4} textAnchor="end" fontSize="13" fill="var(--color-soft)">{v}</text></g>)}
        {target != null && <><path d={`M${L} ${y(target)}H${W - R}`} stroke="var(--color-soft)" strokeWidth="1.5" strokeDasharray="4 5" /><text x={L + 4} y={y(target) + (y(target) > H - B - 20 ? -7 : 17)} fontSize="13" fill="var(--color-ink)" direction="rtl" textAnchor="end">{`יעד ${target}`}</text></>}
        <path d={`${line}L${x(rows.at(-1))} ${H - B}L${x(rows[0])} ${H - B}Z`} fill="var(--color-gold)" opacity=".1" />
        {hot != null && <path d={`M${x(on)} ${T}V${H - B}`} stroke="var(--color-line)" />}
        <path d={line} fill="none" stroke="var(--color-gold)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {rows.map((r, k) => <circle key={r.d} cx={x(r)} cy={y(r[metric])} r={k === i ? 6.5 : 4} fill="var(--color-gold)" stroke="var(--color-card)" strokeWidth="2" />)}
        {rows.map((r, k) => showDate(r, k) && <text key={r.d} x={x(r)} y={H - 8} textAnchor="middle" fontSize="13" fill="var(--color-soft)">{shortDate(r.d)}</text>)}
      </svg>
      <div aria-live="polite" dir="rtl" className="pointer-events-none absolute rounded-lg bg-ink px-2 py-0.5 text-sm font-bold whitespace-nowrap text-bg"
        style={{ left: Math.max(44, Math.min(W - 48, x(on))), top: y(on[metric]) - 38, transform: 'translateX(-50%)' }}>{on[metric]} {unit}</div>
    </div>
  );
}

export default function Progress() {
  const { s, patch, toast } = useApp();
  const [metric, setMetric] = useState('kg');
  const last = s.weights.at(-1);
  const [kg, setKg] = useState(''), [waist, setWaist] = useState(''), [err, setErr] = useState('');
  const from = iso(addDays(new Date(), -42));
  const recent = s.weights.filter((r) => r.d >= from);
  const rows = recent.length ? recent : [last];
  const change = rows.at(-1).kg - rows[0].kg;
  const { goal, target } = s.profile;
  const toGo = Math.round(Math.abs(last.kg - target) * 10) / 10;
  const reached = goal === 'mass' ? last.kg >= target : last.kg <= target;
  const now = new Date(), weeks = streak(s.log), thisWeek = weekCount(s.log, weekStart(now));
  const Trend = change > 0 ? TrendingUp : TrendingDown;

  const submit = (e) => {
    e.preventDefault();
    const k = Math.round(parseFloat(kg) * 10) / 10, c = waist === '' ? last.waist : Math.round(parseFloat(waist) * 10) / 10;
    if (!(k >= 35 && k <= 250)) return setErr('צריך משקל בין 35 ל-250 ק"ג');
    if (!(c >= 40 && c <= 200)) return setErr('צריך היקף בין 40 ל-200 ס"מ');
    const before = s.weights;
    patch({ weights: addWeight(before, { d: today(), kg: k, waist: c }) });
    setKg(''); setWaist(''); setErr('');
    toast('השקילה נוספה לגרף', { label: 'ביטול', run: () => patch({ weights: before }) });
  };
  const remove = (d) => {
    const before = s.weights;
    patch({ weights: before.filter((x) => x.d !== d) });
    toast('השקילה נמחקה', { label: 'ביטול', run: () => patch({ weights: before }) });
  };

  return (
    <>
      <Title>מעקב</Title>
      <section className="card p-4">
        <div className="flex items-end justify-between gap-3">
          <div><p className="text-soft">המשקל שלך עכשיו</p><p className="leading-none"><Num className="text-[56px] font-black">{last.kg}</Num> <span className="text-xl font-bold">ק"ג</span></p></div>
          <p className="flex items-center gap-1.5 pb-1.5 text-end"><Trend size={20} className="shrink-0 text-gold" /><span><Num className="font-bold">{signed(change)}</Num> ק"ג<br />ב-6 שבועות</span></p>
        </div>
        <p className="mt-2 text-soft">{reached ? 'הגעת ליעד' : `עוד ${toGo} ק"ג ליעד של ${target} ק"ג`}</p>
        <div className="mt-4 mb-2 [&>div]:bg-bg"><Segments label="מה להציג בגרף" options={{ kg: 'משקל', waist: 'היקף מותן' }} value={metric} onChange={setMetric} /></div>
        <Chart rows={rows} metric={metric} target={metric === 'kg' ? target : null} />
      </section>

      <form className="card mt-4 p-4" onSubmit={submit} noValidate>
        <h2 className="text-xl font-extrabold">שקילה חדשה</h2>
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <label htmlFor="pr-kg"><span className="mb-1.5 block text-soft">משקל (ק"ג)</span><input id="pr-kg" className="field" type="number" inputMode="decimal" step="0.1" placeholder={String(last.kg)} value={kg} onChange={(e) => { setKg(e.target.value); setErr(''); }} /></label>
          <label htmlFor="pr-waist"><span className="mb-1.5 block text-soft">היקף מותן (ס"מ)</span><input id="pr-waist" className="field" type="number" inputMode="decimal" step="0.5" placeholder={String(last.waist)} value={waist} onChange={(e) => { setWaist(e.target.value); setErr(''); }} /></label>
        </div>
        <p role="alert" className="text-bad">{err && <span className="mt-2 block">{err}</span>}</p>
        <button className="btn-gold mt-3 w-full">הוספה לגרף</button>
      </form>

      <section className="mt-4 rounded-3xl bg-gold p-4 text-ongold">
        <div className="flex items-center gap-4">
          <Flame size={52} fill="currentColor" strokeWidth={1.5} className="shrink-0" />
          <div><h2 className="text-[28px] leading-tight font-black">{weeks === 0 ? 'מתחילים רצף חדש' : weeks === 1 ? 'שבוע ראשון ברצף' : `${weeks} שבועות ברצף`}</h2><p>{thisWeek >= WEEK_GOAL ? 'היעד השבועי הושלם' : `השבוע: ${thisWeek} מתוך ${WEEK_GOAL} אימונים`}</p></div>
        </div>
        <Bar value={thisWeek / WEEK_GOAL} label="אימונים השבוע" className="mt-4 h-3 bg-ongold/15! [&>div]:bg-ongold" />
      </section>

      <details className="card mt-4 px-4">
        <summary className="min-h-13 cursor-pointer py-3.5 font-bold">כל השקילות ({s.weights.length})</summary>
        <table className="mb-3 w-full text-start">
          <thead className="text-soft"><tr><th className="text-start font-medium">תאריך</th><th className="text-start font-medium">משקל</th><th className="text-start font-medium">מותן</th><th><span className="sr-only">מחיקה</span></th></tr></thead>
          <tbody>{[...s.weights].reverse().map((r) => (
            <tr key={r.d} className="border-t border-line"><td>{shortDate(r.d)}</td><td className="font-bold">{r.kg}</td><td>{r.waist}</td>
              <td className="w-11"><button className="icon-btn text-soft disabled:opacity-30" disabled={s.weights.length === 1} onClick={() => remove(r.d)} aria-label={`מחיקת השקילה מ-${shortDate(r.d)}`}><Trash2 size={18} /></button></td></tr>
          ))}</tbody>
        </table>
      </details>
      <p className="mt-3 text-center text-sm text-soft">השקילות והאימונים הקודמים הם נתונים לדוגמה</p>
    </>
  );
}
