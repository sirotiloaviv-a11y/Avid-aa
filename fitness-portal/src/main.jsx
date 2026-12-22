import { ChartLine, Dumbbell, House, ShoppingCart, Utensils } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { WORKOUTS } from './data.js';
import { cartFromPlan, cartTotals, createState, currentDay, doneThisWeek, iso, load, planSig, save, toggleDone } from './lib.js';
import Cart from './screens/Cart.jsx';
import Home from './screens/Home.jsx';
import Meals from './screens/Meals.jsx';
import Onboarding from './screens/Onboarding.jsx';
import Player from './screens/Player.jsx';
import Progress from './screens/Progress.jsx';
import Workouts from './screens/Workouts.jsx';
import { Ctx, cx } from './ui.jsx';

const TABS = {
  home: ['ראשי', House, Home],
  workouts: ['אימונים', Dumbbell, Workouts],
  meals: ['תפריט', Utensils, Meals],
  cart: ['סל קניות', ShoppingCart, Cart],
  progress: ['מעקב', ChartLine, Progress],
};
const route = () => {
  const h = location.hash.slice(1);
  return TABS[h] || WORKOUTS.some((w) => h === `workout-${w.id}`) ? h : 'home';
};

function App() {
  const [s, setS] = useState(load);
  const [page, setPage] = useState(route);
  const [note, setNote] = useState(null);
  const [ui, setUiState] = useState({});
  const lastTab = useRef('workouts');

  useEffect(() => save(s), [s]);
  useEffect(() => {
    const on = () => setPage(route());
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  useEffect(() => { if (TABS[page]) lastTab.current = page; scrollTo(0, 0); }, [page]);
  // חזרה לאפליקציה אחרי חצות מתחילה יום חדש
  const [, refresh] = useState(0);
  useEffect(() => {
    const on = () => document.visibilityState === 'visible' && refresh((n) => n + 1);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), note.action ? 5000 : 2600);
    return () => clearTimeout(t);
  }, [note]);

  const go = (h) => { location.hash = h; setPage(h); };
  const patch = useCallback((p) => setS((c) => ({ ...c, ...(typeof p === 'function' ? p(c) : p) })), []);
  const toast = useCallback((text, action) => setNote({ text, action, id: Date.now() }), []);

  if (!s) return <Onboarding onDone={(p) => { setS(createState(p)); go('home'); scrollTo(0, 0); }} />;

  const rebuilt = (c, goal) => ({ ...c.cart, items: cartFromPlan(c.plan, goal), sig: planSig(c.plan, goal) });
  const app = {
    s, patch, toast, go, ui,
    day: currentDay(s.day),
    setUi: (p) => setUiState((c) => ({ ...c, ...p })),
    back: () => go(lastTab.current),
    setDay: (p) => patch((c) => ({ day: { ...currentDay(c.day), ...p } })),
    patchCart: (f) => patch((c) => ({ cart: { ...c.cart, ...f(c.cart) } })),
    sendToCart: () => { patch((c) => ({ cart: rebuilt(c, c.profile.goal) })); go('cart'); toast('המרכיבים לכל השבוע נמצאים בסל'); },
    setGoal: (goal) => { patch((c) => ({ profile: { ...c.profile, goal }, cart: rebuilt(c, goal) })); setUiState({}); toast('המסלול עודכן'); },
    toggleWorkout: (id) => patch((c) => ({ log: toggleDone(c.log, id) })),
    completeWorkout: (id) => patch((c) => (doneThisWeek(c.log, id) && c.log.some((l) => l.id === id && l.d === iso(new Date())) ? {} : { log: [...c.log, { id, d: iso(new Date()) }] })),
    reset: () => { setUiState({}); setS(null); go('home'); },
  };
  const Screen = TABS[page]?.[2];
  const count = cartTotals(s.cart).count;

  return (
    <Ctx.Provider value={app}>
      {Screen ? (
        <main className="mx-auto max-w-[480px] px-4 pt-[env(safe-area-inset-top)] pb-[calc(6.5rem+env(safe-area-inset-bottom))]"><Screen /></main>
      ) : <Player key={page} id={page.slice(8)} />}

      {Screen && (
        <nav aria-label="ניווט ראשי" className="fixed inset-x-0 bottom-0 z-20 border-t border-raised bg-card pb-[env(safe-area-inset-bottom)]">
          <div className="mx-auto grid max-w-[480px] grid-cols-5">
            {Object.entries(TABS).map(([k, [name, Icon]]) => (
              <button key={k} onClick={() => go(k)} aria-current={k === page ? 'page' : undefined}
                className={cx('flex h-18 flex-col items-center justify-center gap-1 text-sm', k === page ? 'font-bold text-gold' : 'text-soft')}>
                <span className="relative"><Icon size={24} strokeWidth={k === page ? 2.5 : 2} />{k === 'cart' && count > 0 && <span className="absolute -top-2 -right-3.5 min-w-5 rounded-full bg-gold px-1 text-center text-[13px] leading-5 font-bold text-ongold">{count}</span>}</span>
                {name}
              </button>
            ))}
          </div>
        </nav>
      )}
      <div role="status" className="pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-30 mx-auto max-w-[480px] px-4">
        {note && (
          <div key={note.id} className="toast pointer-events-auto flex min-h-13 items-center justify-between gap-3 rounded-2xl bg-ink px-4 py-1.5 font-medium text-bg shadow-xl">
            <span>{note.text}</span>
            {note.action && <button className="min-h-11 shrink-0 px-2 font-extrabold underline underline-offset-4" onClick={() => { note.action.run(); setNote(null); }}>{note.action.label}</button>}
          </div>
        )}
      </div>
    </Ctx.Provider>
  );
}

createRoot(document.getElementById('root')).render(<App />);

if (import.meta.env.MODE === 'production' && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
