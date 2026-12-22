import { ArrowLeft, Bell, BellRing, CircleCheck, Clock, Crown, Droplets, Dumbbell, Minus, Play, Plus, Settings2, ShoppingCart, Utensils } from 'lucide-react';
import { useState } from 'react';
import { LIVE, SLOTS, WATER_GOAL } from '../data.js';
import { cartTotals, DAYS, doneThisWeek, ils, minutes, nextLive, SHORT_MINUTES, today, todaysWorkout } from '../lib.js';
import Figure from '../Figure.jsx';
import { Bar, cx, Num, Sheet, useApp } from '../ui.jsx';
import { GoalPicker } from './Onboarding.jsx';

export default function Home() {
  const { s, day, patch, setDay, go, toast, setGoal, reset } = useApp();
  const [sheet, setSheet] = useState(null);
  const w = todaysWorkout(s.profile.goal);
  const workoutDone = s.log.some((l) => l.d === today());
  const meals = Object.values(day.meals).filter(Boolean).length;
  const slots = Object.keys(SLOTS).length;
  const total = (Number(workoutDone) + meals / slots + day.water / WATER_GOAL) / 3;
  const cart = cartTotals(s.cart);
  const live = nextLive(LIVE);
  const setWater = (n) => setDay({ water: Math.max(0, Math.min(WATER_GOAL, n)) });

  return (
    <>
      <header className="flex items-start justify-between gap-3 pt-6 pb-4">
        <div>
          <h1 className="text-[34px] leading-[1.05] font-black">מה קורה{s.profile.name && `, ${s.profile.name}`}</h1>
          <p className="mt-2 text-soft">יום {DAYS[new Date().getDay()]}. {total >= 1 ? 'השלמת הכל להיום' : <>השלמת <Num>{Math.round(total * 100)}%</Num> מהיום</>}</p>
        </div>
        <button className="icon-btn bg-card" onClick={() => setSheet('settings')} aria-label="הגדרות ומסלול"><Settings2 size={21} /></button>
      </header>

      <Bar value={total} label="התקדמות יומית" className="h-3" />
      <div className="mt-3 grid grid-cols-3 gap-2">
        <button onClick={() => go('workouts')} className="rounded-2xl bg-card p-3 text-start">
          <Dumbbell size={20} className={workoutDone ? 'text-done' : 'text-soft'} />
          <b className="mt-1.5 block leading-tight">אימון</b>
          <span className="text-sm text-soft">{workoutDone ? 'בוצע' : 'עוד לא'}</span>
        </button>
        <button onClick={() => go('meals')} className="rounded-2xl bg-card p-3 text-start">
          <Utensils size={20} className={meals === slots ? 'text-done' : 'text-soft'} />
          <b className="mt-1.5 block leading-tight">ארוחות</b>
          <span className="text-sm text-soft">{meals} מתוך {slots}</span>
        </button>
        <div className="rounded-2xl bg-card p-3">
          <div className="flex items-start justify-between">
            <Droplets size={20} className={day.water === WATER_GOAL ? 'text-done' : 'text-soft'} />
            <div className="-mt-3 -me-3 flex">
              <button className="grid h-11 w-8 place-items-center disabled:opacity-35" disabled={!day.water} onClick={() => setWater(day.water - 1)} aria-label="הורדת כוס מים"><Minus size={17} /></button>
              <button className="grid h-11 w-9 place-items-center text-gold disabled:opacity-35" disabled={day.water === WATER_GOAL} onClick={() => setWater(day.water + 1)} aria-label="הוספת כוס מים"><Plus size={21} strokeWidth={3} /></button>
            </div>
          </div>
          <b className="-mt-1.5 block leading-tight">מים</b>
          <span className="text-sm text-soft" aria-live="polite">{day.water} מתוך {WATER_GOAL}</span>
        </div>
      </div>

      <section className="card mt-4 overflow-hidden" aria-labelledby="today-h">
        <div className="relative">
          <Figure move={w.moves[0]} cat={w.cat} at={1} className="block h-52 w-full" />
          <p className="absolute start-3 bottom-3 flex items-center gap-1.5 rounded-full bg-bg px-3 py-1 font-bold"><Clock size={16} />{s.short ? SHORT_MINUTES : minutes(w)} דקות</p>
          {doneThisWeek(s.log, w.id) && <p className="absolute end-3 bottom-3 flex items-center gap-1.5 rounded-full bg-done px-3 py-1 font-bold text-bg"><CircleCheck size={16} />הושלם</p>}
        </div>
        <div className="p-4">
          <h2 id="today-h" className="text-soft">האימון של היום</h2>
          <p className="text-2xl leading-tight font-extrabold">{w.name}</p>
          <p className="mt-1 text-soft">{w.level}, {w.gear}</p>
          <button role="switch" aria-checked={s.short} onClick={() => patch({ short: !s.short })} className="mt-3 flex min-h-12 w-full items-center justify-between gap-3 text-start">
            <span><b>יש לי רק 10 דקות</b> <span className="text-soft">(גרסת קיצור)</span></span>
            <span className={cx('flex h-8 w-13 shrink-0 rounded-full p-1 transition-colors', s.short ? 'justify-end bg-gold' : 'bg-line')}><span className={cx('size-6 rounded-full', s.short ? 'bg-ongold' : 'bg-ink')} /></span>
          </button>
          <button className="btn-gold mt-3 min-h-14 w-full text-lg" onClick={() => go(`workout-${w.id}`)}><Play size={20} fill="currentColor" />התחל עכשיו</button>
        </div>
      </section>

      <section className="card mt-4 p-4">
        <div className="flex items-start gap-3">
          <ShoppingCart size={26} className="mt-0.5 shrink-0 text-gold" />
          <div>
            <h2 className="text-xl leading-tight font-extrabold">סל הקניות השבועי שלך מוכן</h2>
            <p className="mt-1 text-soft">{cart.count} מוצרים, בערך <Num>{ils(Math.round(cart.price))}</Num></p>
          </div>
        </div>
        <button className="btn-dark mt-4 w-full" onClick={() => go('cart')}>לעגלה המוכנה <ArrowLeft size={19} /></button>
      </section>

      <section className="mt-4 rounded-3xl bg-gold p-4 text-ongold">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg leading-tight font-extrabold">הלייב השבועי: {LIVE.title}</h2>
            <p className="mt-0.5">יום {DAYS[live.getDay()]}, {live.getDate()}.{live.getMonth() + 1} בשעה {LIVE.time}</p>
          </div>
          <button className="icon-btn bg-ongold text-gold" aria-pressed={s.remind} aria-label="תזכורת ללייב"
            onClick={() => { patch({ remind: !s.remind }); toast(s.remind ? 'התזכורת בוטלה' : 'סימנו לך תזכורת ללייב (הדגמה)'); }}>
            {s.remind ? <BellRing size={20} fill="currentColor" /> : <Bell size={20} />}
          </button>
        </div>
        <button className="mt-2 inline-flex min-h-11 items-center gap-2 font-bold underline underline-offset-4" onClick={() => setSheet('vip')}><Crown size={19} />לקהילת ה-VIP</button>
      </section>

      {sheet === 'vip' && (
        <Sheet title="קהילת ה-VIP" onClose={() => setSheet(null)}>
          <p>כאן ייפתח הקישור לקבוצה של המנויים: שאלות למאמנים, הקלטות של הלייבים ואתגר שבועי.</p>
          <p className="mt-2 text-soft">זו הדגמה, ולכן עדיין אין קבוצה מאחורי הכפתור.</p>
          <button className="btn-gold mt-5 w-full" onClick={() => setSheet(null)}>הבנתי</button>
        </Sheet>
      )}
      {sheet === 'settings' && (
        <Sheet title="המסלול שלך" onClose={() => setSheet(null)}>
          <GoalPicker value={s.profile.goal} onChange={(g) => { setGoal(g); setSheet(null); }} />
          <p className="mt-3 text-soft">החלפת מסלול מעדכנת את האימון היומי, גודל המנות וסל הקניות.</p>
          <button className="btn-dark mt-4 w-full text-bad" onClick={() => setSheet('reset')}>התחלת הדמו מחדש</button>
        </Sheet>
      )}
      {sheet === 'reset' && (
        <Sheet title="להתחיל מחדש?" onClose={() => setSheet(null)}>
          <p>השקילות, האימונים והשינויים בתפריט ובסל יימחקו מהמכשיר.</p>
          <div className="mt-5 grid grid-cols-2 gap-2.5"><button className="btn-dark" onClick={() => setSheet(null)}>ביטול</button><button className="btn bg-bad text-bg" onClick={reset}>מחיקה והתחלה</button></div>
        </Sheet>
      )}
    </>
  );
}
