import { ArrowLeft, Dumbbell, Flame, Zap } from 'lucide-react';
import { useState } from 'react';
import { APP_NAME, GOALS } from '../data.js';
import { checkProfile } from '../lib.js';
import Figure from '../Figure.jsx';
import { cx } from '../ui.jsx';

export const GOAL_ICONS = { loss: Flame, tone: Zap, mass: Dumbbell };
const GOAL_MOVE = { loss: 'jack', tone: 'lunge', mass: 'pushup' };
// יעד סביר כברירת מחדל, מתעדכן כשמחליפים מסלול עד שהמשתמש מקליד יעד משלו
const GOAL_DELTA = { loss: -6.4, tone: -2, mass: 4 };

export function GoalPicker({ value, onChange }) {
  return (
    <div className="grid gap-2.5" role="group" aria-label="בחירת מסלול">
      {Object.entries(GOALS).map(([id, g]) => {
        const Icon = GOAL_ICONS[id], on = id === value;
        return (
          <button key={id} type="button" aria-pressed={on} onClick={() => onChange(id)}
            className={cx('flex min-h-19 items-center gap-4 rounded-3xl px-4 py-3 text-start transition-colors', on ? 'bg-gold text-ongold' : 'bg-raised')}>
            <Icon size={30} className="shrink-0" />
            <span><b className="block text-xl leading-tight font-extrabold">{g.name}</b><span className={cx('text-[15px]', on ? '' : 'text-soft')}>{g.text}</span></span>
          </button>
        );
      })}
    </div>
  );
}

export default function Onboarding({ onDone }) {
  const [goal, setGoal] = useState('loss');
  const [f, setF] = useState({ name: 'אביב', weight: '78.4', target: '72', height: '176' });
  const [ownTarget, setOwnTarget] = useState(false);
  const [errors, setErrors] = useState({});

  const suggest = (g, weight) => String(Math.round((parseFloat(weight) + GOAL_DELTA[g]) * 10) / 10);
  const pick = (g) => {
    setGoal(g); setErrors({});
    if (!ownTarget && parseFloat(f.weight)) setF({ ...f, target: suggest(g, f.weight) });
  };
  const set = (k, v) => {
    const next = { ...f, [k]: v };
    if (k === 'target') setOwnTarget(true);
    if (k === 'weight' && !ownTarget && parseFloat(v)) next.target = suggest(goal, v);
    setF(next); setErrors({ ...errors, [k]: null });
  };
  const submit = (e) => {
    e.preventDefault();
    const p = { goal, name: f.name.trim(), weight: parseFloat(f.weight), target: parseFloat(f.target), height: parseFloat(f.height) };
    const err = checkProfile(p);
    setErrors(err);
    const first = ['weight', 'target', 'height'].find((k) => err[k]);
    if (first) document.getElementById(`ob-${first}`).focus();
    else onDone(p);
  };

  const field = (k, label, unit) => (
    <label className="block" htmlFor={`ob-${k}`}>
      <span className="mb-1.5 block text-[15px] font-medium text-soft">{label}</span>
      <input id={`ob-${k}`} className={cx('field text-center', errors[k] && 'border-bad')} type="number" inputMode="decimal" step="0.1" value={f[k]}
        onChange={(e) => set(k, e.target.value)} aria-invalid={!!errors[k]} aria-describedby={errors[k] ? 'ob-err' : undefined} />
      <span className="mt-1 block text-center text-sm text-soft">{unit}</span>
    </label>
  );
  const messages = Object.values(errors).filter(Boolean);

  return (
    <main className="mx-auto max-w-[480px] pb-[max(2rem,env(safe-area-inset-bottom))]">
      <div className="relative">
        <Figure move={GOAL_MOVE[goal]} cat={goal} playing className="block h-[300px] w-full" />
        <div className="absolute inset-x-0 bottom-0 h-20 bg-linear-to-t from-bg to-transparent" />
        <p className="absolute start-4 top-[max(1rem,env(safe-area-inset-top))] rounded-full bg-bg px-4 py-1.5 font-black">{APP_NAME}</p>
      </div>
      <form className="relative -mt-3 px-4" onSubmit={submit} noValidate>
        <h1 className="text-[36px] leading-[1.05] font-black text-balance">הדרך שלך משגרה לתוצאות — בלי לצאת מהבית</h1>
        <h2 className="mt-6 mb-3 text-lg font-bold">מה המטרה שלך?</h2>
        <GoalPicker value={goal} onChange={pick} />
        <label className="mt-6 block" htmlFor="ob-name">
          <span className="mb-1.5 block text-[15px] font-medium text-soft">איך לקרוא לך?</span>
          <input id="ob-name" className="field" value={f.name} maxLength={20} autoComplete="given-name" onChange={(e) => set('name', e.target.value)} />
        </label>
        <div className="mt-4 grid grid-cols-3 gap-2.5">
          {field('weight', 'משקל נוכחי', 'ק"ג')}{field('target', 'משקל יעד', 'ק"ג')}{field('height', 'גובה', 'ס"מ')}
        </div>
        <div id="ob-err" role="alert" className="text-bad">{messages.map((m) => <p key={m} className="mt-2">{m}</p>)}</div>
        <button className="btn-gold mt-5 min-h-15 w-full text-xl">כנס לפורטל <ArrowLeft size={22} /></button>
        <p className="mt-3 text-center text-sm text-soft">דמו עם נתונים לדוגמה. הכל נשמר רק במכשיר שלך.</p>
      </form>
    </main>
  );
}
