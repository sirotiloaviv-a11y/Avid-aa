import { ArrowRight, CircleCheck, Pause, Play, RotateCcw, SkipBack, SkipForward, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MOVES, WORKOUTS } from '../data.js';
import { buildSteps, doneThisWeek, minutes, SHORT_MINUTES } from '../lib.js';
import Figure from '../Figure.jsx';
import { cx, Num, Segments, useApp } from '../ui.jsx';

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const KIND = { prep: 'מתכוננים', work: 'עבודה', rest: 'מנוחה' };

export default function Player({ id }) {
  const { s, patch, go, back, completeWorkout, toggleWorkout } = useApp();
  const w = WORKOUTS.find((x) => x.id === id);
  const steps = useMemo(() => buildSteps(w, s.short), [w, s.short]);
  const total = steps.reduce((a, x) => a + x.sec, 0);
  const [t, setT] = useState({ step: 0, left: steps[0].sec, on: false, done: false });
  const [sound, setSound] = useState(true);
  const audio = useRef(null);
  const step = steps[Math.min(t.step, steps.length - 1)];

  // לפי שעון אמת, כך שהטיימר מדויק גם אם הדפדפן מאט אותו ברקע
  useEffect(() => {
    if (!t.on) return;
    let last = performance.now();
    const iv = setInterval(() => {
      const now = performance.now(), dt = (now - last) / 1000;
      last = now;
      setT((c) => {
        if (!c.on) return c;
        let { step: i, left } = c;
        left -= dt;
        while (left <= 0) {
          if (++i >= steps.length) return { step: steps.length, left: 0, on: false, done: true };
          left += steps[i].sec;
        }
        return { ...c, step: i, left };
      });
    }, 200);
    return () => clearInterval(iv);
  }, [t.on, steps]);

  const secondsLeft = Math.ceil(t.left);
  useEffect(() => {
    if (!t.on || !sound || !audio.current) return;
    const start = secondsLeft === step.sec;
    if (secondsLeft > 3 && !start) return;
    try {
      const a = audio.current, o = a.createOscillator(), g = a.createGain();
      o.frequency.value = start ? 880 : 520;
      g.gain.setValueAtTime(0.12, a.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + (start ? 0.35 : 0.12));
      o.connect(g).connect(a.destination);
      o.start(); o.stop(a.currentTime + 0.36);
    } catch { /* אין שמע במכשיר */ }
  }, [secondsLeft, t.step, t.on]);

  useEffect(() => { if (t.done) completeWorkout(w.id); }, [t.done]);
  useEffect(() => () => { audio.current?.close(); }, []);

  // המסך לא נכבה באמצע אימון, במכשירים שתומכים בכך
  useEffect(() => {
    if (!t.on) return;
    let lock, off = false;
    navigator.wakeLock?.request('screen').then((l) => { off ? l.release() : (lock = l); }).catch(() => {});
    return () => { off = true; lock?.release().catch(() => {}); };
  }, [t.on]);

  const toggle = () => {
    if (!audio.current) { try { audio.current = new AudioContext(); } catch { /* אין שמע */ } }
    audio.current?.resume?.();
    setT((c) => (c.done ? { step: 0, left: steps[0].sec, on: true, done: false } : { ...c, on: !c.on }));
  };
  const jump = (i) => setT((c) => ({ ...c, step: Math.max(0, i), left: steps[Math.max(0, i)].sec, done: false }));
  const next = () => (t.step + 1 >= steps.length ? null : jump(t.step + 1));
  const prev = () => jump(step.sec - t.left > 2 || !t.step ? t.step : t.step - 1);
  const restart = (st = steps) => setT({ step: 0, left: st[0].sec, on: false, done: false });
  const setShort = (v) => { const short = v === 'short'; patch({ short }); restart(buildSteps(w, short)); };

  const elapsed = t.done ? total : steps.slice(0, t.step).reduce((a, x) => a + x.sec, 0) + step.sec - t.left;
  const intervals = (steps.length - 1) / 2;
  const started = t.on || elapsed > 0;
  const done = doneThisWeek(s.log, w.id);
  const label = step.last ? 'מסיימים, נושמים' : MOVES[step.move][0];
  const work = step.kind === 'work';

  return (
    <main className="mx-auto max-w-[480px] pb-10">
      <div className="sticky top-0 z-10 bg-bg">
        <div className="relative overflow-hidden">
          <Figure move={step.move} cat={w.cat} playing={t.on && !step.last} tempo={step.kind === 'work' ? 2 : 3.2} className="block h-[clamp(200px,34vh,290px)] w-full" />
          <button className="icon-btn absolute start-3 top-[max(.75rem,env(safe-area-inset-top))] bg-bg" onClick={back} aria-label="חזרה"><ArrowRight size={21} /></button>
          <button className="icon-btn absolute end-3 top-[max(.75rem,env(safe-area-inset-top))] bg-bg" onClick={() => setSound(!sound)} aria-pressed={sound} aria-label="צלילים">{sound ? <Volume2 size={20} /> : <VolumeX size={20} />}</button>
          {!t.on && (
            <button onClick={toggle} className="absolute inset-0 m-auto grid size-18 place-items-center rounded-full bg-gold text-ongold" aria-label="ניגון הסרטון"><Play size={32} fill="currentColor" /></button>
          )}
          <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/75 to-transparent px-4 pt-8 pb-2.5" dir="ltr">
            <div className="flex items-center gap-3 text-sm font-medium tabular-nums">
              <span>{clock(elapsed)}</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/35"><div className="h-full rounded-full bg-gold" style={{ width: `${(elapsed / total) * 100}%` }} /></div>
              <span>{clock(total)}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="px-4">
        {t.done ? (
          <section className="mt-4 rounded-3xl bg-done p-5 text-center text-bg" role="status">
            <CircleCheck size={44} className="mx-auto" />
            <h1 className="mt-2 text-3xl font-black">סיימת את האימון</h1>
            <p className="mt-1">{s.short ? SHORT_MINUTES : minutes(w)} דקות, {intervals} תרגילים. האימון סומן כהושלם.</p>
            <div className="mt-4 grid grid-cols-2 gap-2.5"><button className="btn bg-bg text-ink" onClick={() => go('home')}>למסך הראשי</button><button className="btn border-2 border-bg" onClick={() => restart()}>עוד פעם</button></div>
          </section>
        ) : (
          <section className={cx('mt-4 rounded-3xl p-4 transition-colors', started && work ? 'bg-gold text-ongold' : 'bg-card')} aria-label="טיימר">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-bold">{started ? KIND[step.kind] : 'מוכנים?'}</p>
                <p className="text-2xl leading-tight font-black">{!started ? w.name : step.kind === 'rest' && !step.last ? <>הבא: {label}</> : label}</p>
                <p className="mt-1">{started ? `תרגיל ${step.i + 1} מתוך ${intervals}` : `${w.work} שניות עבודה, ${w.rest} מנוחה`}</p>
              </div>
              <Num className="text-[64px] leading-none font-black">{secondsLeft}</Num>
            </div>
            <div className="mt-4 flex items-center gap-2" >
              <button className={cx('icon-btn', started && work ? 'bg-ongold/12' : 'bg-raised')} onClick={prev} aria-label="התרגיל הקודם"><SkipForward size={20} fill="currentColor" /></button>
              <button onClick={toggle} className={cx('btn min-h-13 min-w-0 flex-1 px-2 text-lg whitespace-nowrap max-[359px]:text-base', started && work ? 'bg-ongold text-gold' : 'bg-gold text-ongold')}>
                {t.on ? <><Pause size={20} fill="currentColor" />השהיה</> : <><Play size={20} fill="currentColor" />{started ? 'המשך' : 'הפעלת טיימר'}</>}
              </button>
              <button className={cx('icon-btn', started && work ? 'bg-ongold/12' : 'bg-raised')} onClick={next} disabled={t.step + 1 >= steps.length} aria-label="התרגיל הבא"><SkipBack size={20} fill="currentColor" /></button>
              <button className={cx('icon-btn', !started && 'hidden', started && work ? 'bg-ongold/12' : 'bg-raised')} onClick={() => restart()} aria-label="איפוס הטיימר"><RotateCcw size={19} /></button>
            </div>
          </section>
        )}

        {started && !t.done && <h1 className="mt-5 text-2xl font-black">{w.name}</h1>}
        <div className="mt-4"><Segments label="אורך האימון" options={{ full: `מלא, ${minutes(w)} דקות`, short: `קיצור, ${SHORT_MINUTES} דקות` }} value={s.short ? 'short' : 'full'} onChange={setShort} /></div>

        <h2 className="mt-6 text-xl font-extrabold">התרגילים</h2>
        <p className="text-soft">{s.short ? `${intervals} תרגילים ברצף` : `${w.rounds} סטים של כל הסבב`}. {w.level}, {w.gear}</p>
        <ol className="mt-3 grid gap-2">
          {w.moves.map((m, i) => {
            const now = started && !t.done && !step.last && step.i % w.moves.length === (step.kind === 'rest' ? (i - 1 + w.moves.length) % w.moves.length : i);
            const sets = Math.floor(intervals / w.moves.length) + (i < intervals % w.moves.length ? 1 : 0);
            return (
              <li key={i} aria-current={now || undefined} className={cx('flex items-center gap-3 rounded-2xl p-2', now ? 'bg-raised outline-2 outline-gold' : 'bg-card')}>
                <Figure move={m} cat={w.cat} className="h-16 w-20 shrink-0 rounded-xl" />
                <div className="min-w-0 flex-1"><b className="leading-tight">{MOVES[m][0]}</b><p className="text-[15px] leading-snug text-soft">{MOVES[m][1]}</p></div>
                <div className="shrink-0 pe-2 text-end text-[15px]"><b className="block">{sets === 1 ? 'סט אחד' : `${sets} סטים`}</b><span className="text-soft">{w.work} שנ׳</span></div>
              </li>
            );
          })}
        </ol>
        {!t.done && <button className={cx('btn mt-5 w-full', done ? 'bg-done text-bg' : 'bg-raised')} aria-pressed={done} onClick={() => toggleWorkout(w.id)}><CircleCheck size={20} />{done ? 'הושלם' : 'סימון כהושלם'}</button>}
      </div>
    </main>
  );
}
