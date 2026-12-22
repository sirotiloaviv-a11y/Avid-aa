import { ArrowLeftRight, ChefHat, Coffee, Moon, Nut, ShoppingCart, Sun } from 'lucide-react';
import { MEALS, SLOTS } from '../data.js';
import { addDays, DAY_LETTERS, DAYS, mealInfo, planSig, weekStart } from '../lib.js';
import { CheckBox, cx, Num, Segments, signed, Title, useApp } from '../ui.jsx';

const ICONS = { breakfast: Coffee, lunch: Sun, dinner: Moon, snack: Nut };
const COLORS = { breakfast: '#c65a3d', lunch: '#34857f', dinner: '#51619a', snack: '#8d774f' };

export default function Meals() {
  const { s, day, setDay, patch, toast, sendToCart, ui, setUi } = useApp();
  const now = new Date();
  const d = ui.mealDay ?? now.getDay(), slot = ui.slot ?? 'breakfast';
  const goal = s.profile.goal, plan = s.plan[d];
  const idx = plan[slot], meal = MEALS[slot][idx], info = mealInfo(meal, goal);
  const sum = Object.keys(SLOTS).map((k) => mealInfo(MEALS[k][plan[k]], goal)).reduce((a, x) => ({ kcal: a.kcal + x.kcal, protein: a.protein + x.protein }), { kcal: 0, protein: 0 });
  const Icon = ICONS[slot];
  const isToday = d === now.getDay();
  const inSync = s.cart.sig === planSig(s.plan, goal);

  const setMeal = (i) => patch((c) => ({ plan: c.plan.map((x, n) => (n === d ? { ...x, [slot]: i } : x)) }));
  const swap = () => {
    const i = (idx + 1) % MEALS[slot].length;
    setMeal(i);
    const diff = mealInfo(MEALS[slot][i], goal).kcal - info.kcal;
    toast(<>הוחלף ל{MEALS[slot][i].name} (<Num>{signed(diff)}</Num> קק"ל)</>, { label: 'ביטול', run: () => setMeal(idx) });
  };

  return (
    <>
      <Title sub={<>יום {DAYS[d]}: {sum.kcal.toLocaleString('he-IL')} קק"ל, {sum.protein} גרם חלבון</>}>התפריט השבועי</Title>
      <div className="mb-3 grid grid-cols-7 gap-1.5" role="group" aria-label="בחירת יום">
        {DAY_LETTERS.map((l, i) => (
          <button key={l} aria-pressed={i === d} aria-label={`יום ${DAYS[i]}`} onClick={() => setUi({ mealDay: i })}
            className={cx('rounded-xl py-2 leading-tight', i === d ? 'bg-ink text-bg' : 'bg-card')}>
            <b className="block">{l}׳</b><span className={cx('text-sm', i === d ? '' : i === now.getDay() ? 'text-gold' : 'text-soft')}>{addDays(weekStart(now), i).getDate()}</span>
          </button>
        ))}
      </div>
      <Segments label="בחירת ארוחה" options={SLOTS} value={slot} onChange={(v) => setUi({ slot: v })} />

      <article className="card mt-4 overflow-hidden" aria-live="polite">
        <div className="p-4 text-white" style={{ background: COLORS[slot] }}>
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-[28px] leading-[1.1] font-black text-balance">{meal.name}</h2>
            <Icon size={34} className="mt-1 shrink-0" />
          </div>
          <p className="mt-2 flex items-center gap-1.5"><ChefHat size={17} />{meal.steps}</p>
          <dl className="mt-5 flex gap-8">
            <div><dd className="text-[40px] leading-none font-black tabular-nums">{info.kcal}</dd><dt className="mt-1">קלוריות</dt></div>
            <div><dd className="text-[40px] leading-none font-black tabular-nums">{info.protein}</dd><dt className="mt-1">גרם חלבון</dt></div>
          </dl>
        </div>
        <div className="p-4">
          <h3 className="text-lg font-extrabold">מרכיבים</h3>
          <ul className="mt-1">
            {info.items.map((it) => <li key={it.pid} className="flex justify-between gap-3 border-b border-line py-2 last:border-0"><span>{it.name}</span><span className="text-soft">{it.q} {it.unit}</span></li>)}
          </ul>
          <button className="btn-dark mt-3 w-full" onClick={swap}><ArrowLeftRight size={19} />החלף מנה</button>
          {isToday && (
            <button role="checkbox" aria-checked={!!day.meals[slot]} onClick={() => setDay({ meals: { ...day.meals, [slot]: !day.meals[slot] } })} className="mt-2 flex min-h-12 w-full items-center gap-3 font-bold"><CheckBox on={day.meals[slot]} />אכלתי את הארוחה הזאת</button>
          )}
        </div>
      </article>

      <button className="btn-gold mt-4 min-h-15 w-full text-lg" onClick={sendToCart}><ShoppingCart size={21} />שלח את כל המרכיבים לסל הקניות</button>
      <p className="mt-2 text-center text-soft">{inSync ? 'הסל כבר מתאים לתפריט של כל השבוע' : 'שינית את התפריט. שליחה תעדכן את הסל לכל השבוע'}</p>
    </>
  );
}
