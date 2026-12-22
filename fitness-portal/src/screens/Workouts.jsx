import { Check, Clock, Gauge, Play } from 'lucide-react';
import { CATEGORIES, WORKOUTS } from '../data.js';
import { doneThisWeek, minutes } from '../lib.js';
import Figure from '../Figure.jsx';
import { cx, Segments, Title, useApp } from '../ui.jsx';

export default function Workouts() {
  const { s, go, toggleWorkout, ui, setUi } = useApp();
  const filter = ui.filter ?? 'all';
  const list = WORKOUTS.filter((w) => filter === 'all' || w.cat === filter);
  const done = WORKOUTS.filter((w) => doneThisWeek(s.log, w.id)).length;

  return (
    <>
      <Title sub={done ? `${done === 1 ? 'אימון אחד הושלם' : `${done} אימונים הושלמו`} השבוע` : 'בחר אימון וצא לדרך. הסימונים מתאפסים כל יום ראשון'}>אימונים</Title>
      <Segments scroll label="סינון לפי מסלול" options={CATEGORIES} value={filter} onChange={(f) => setUi({ filter: f })} />
      <ul className="mt-4 grid gap-4">
        {list.map((w) => {
          const on = doneThisWeek(s.log, w.id);
          return (
            <li key={w.id} className="card overflow-hidden">
              <button className="group relative block w-full text-start" onClick={() => go(`workout-${w.id}`)} aria-label={`פתיחת האימון ${w.name}`}>
                <Figure move={w.moves[0]} cat={w.cat} className="block h-44 w-full" />
                <span className="absolute end-3 bottom-3 grid size-12 place-items-center rounded-full bg-gold text-ongold transition-transform group-hover:scale-105"><Play size={20} fill="currentColor" /></span>
                {on && <span className="absolute start-3 top-3 rounded-full bg-done px-3 py-1 font-bold text-bg">הושלם</span>}
              </button>
              <div className="flex items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <h2 className="text-xl leading-tight font-extrabold">{w.name}</h2>
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-3 text-soft">
                    <span className="flex items-center gap-1"><Clock size={15} />{minutes(w)} דקות</span>
                    <span className="flex items-center gap-1"><Gauge size={15} />{w.level}</span>
                    <span>{w.gear}</span>
                  </p>
                </div>
                <button aria-pressed={on} onClick={() => toggleWorkout(w.id)} aria-label={`סימון ${w.name} כהושלם`}
                  className={cx('icon-btn border-2 transition-colors', on ? 'border-done bg-done text-bg' : 'border-line text-soft')}><Check size={22} strokeWidth={3} /></button>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
