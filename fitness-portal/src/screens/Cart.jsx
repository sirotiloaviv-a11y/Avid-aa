import { Check, CircleCheck, Link2, LoaderCircle, Minus, Plus, ShoppingCart, Truck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { DEPTS, PRODUCTS } from '../data.js';
import { cartTotals, ils, planSig } from '../lib.js';
import { Bar, CheckBox, cx, Num, Sheet, Title, useApp } from '../ui.jsx';

function Transfer({ ids, items, price, onClose }) {
  const [n, setN] = useState(0);
  const list = useRef(null);
  const done = n >= ids.length;
  useEffect(() => {
    if (done) return;
    const t = setTimeout(() => setN(n + 1), 160);
    list.current?.children[n]?.scrollIntoView({ block: 'nearest' });
    return () => clearTimeout(t);
  }, [n, done]);

  return (
    <Sheet title={done ? 'הסל מוכן להזמנה' : 'מעבירים את הסל'} onClose={onClose}>
      <p className="text-soft">{done ? `${ids.length} מוצרים הועברו, סה"כ בערך ${ils(Math.round(price))}` : 'לכל מוצר יש קישור ישיר שמוסיף אותו לעגלה בסופר'}</p>
      <Bar value={ids.length ? n / ids.length : 1} label="התקדמות ההעברה" className="my-4" />
      <ul ref={list} className="max-h-[42vh] overflow-y-auto rounded-2xl bg-bg px-3">
        {ids.map((id, i) => (
          <li key={id} className={cx('flex items-center gap-3 border-b border-card py-2.5 last:border-0', i > n && 'opacity-45')}>
            {i < n ? <Check size={20} strokeWidth={3} className="shrink-0 text-done" /> : i === n ? <LoaderCircle size={20} className="shrink-0 animate-spin text-gold" /> : <Link2 size={20} className="shrink-0" />}
            <div className="min-w-0 flex-1"><b className="leading-tight">{PRODUCTS[id].name}</b><p dir="ltr" className="truncate text-end text-sm text-soft">super.example/add?item={id}&amp;qty={items[id]}</p></div>
            <span className="shrink-0 text-soft">×<Num>{items[id]}</Num></span>
          </li>
        ))}
      </ul>
      {done ? (
        <div role="status">
          <p className="mt-4 flex items-start gap-2"><CircleCheck size={22} className="shrink-0 text-done" />בגרסה המלאה תיפתח עכשיו העגלה באתר הסופר. בדמו לא נשלחה הזמנה ולא בוצע חיוב.</p>
          <button className="btn-gold mt-4 w-full" onClick={onClose}>סיום</button>
        </div>
      ) : <button className="btn-dark mt-4 w-full" onClick={() => setN(ids.length)}>דילוג לסוף</button>}
    </Sheet>
  );
}

export default function Cart() {
  const { s, patchCart, sendToCart, go } = useApp();
  const [open, setOpen] = useState(false);
  const { items, have } = s.cart;
  const t = cartTotals(s.cart);
  const all = Object.keys(items);
  const stale = s.cart.sig !== planSig(s.plan, s.profile.goal);
  const toggle = (id) => patchCart((c) => ({ have: { ...c.have, [id]: !c.have[id] } }));
  const qty = (id, n) => patchCart((c) => ({ items: { ...c.items, [id]: Math.max(1, Math.min(20, c.items[id] + n)) } }));

  return (
    <>
      <Title sub="לכל השבוע, לפי התפריט שלך. סמן מה כבר יש בבית">סל הקניות</Title>
      {stale && (
        <div className="mb-3 flex items-center justify-between gap-3 rounded-2xl bg-raised p-3">
          <p>התפריט השתנה מאז שהסל נבנה</p><button className="btn-gold min-h-11 shrink-0 px-4" onClick={sendToCart}>עדכון הסל</button>
        </div>
      )}
      {Object.entries(DEPTS).map(([dept, name]) => {
        const ids = all.filter((id) => PRODUCTS[id].dept === dept);
        if (!ids.length) return null;
        const left = ids.filter((id) => !have[id]).length;
        return (
          <section key={dept} className="card mb-4 px-4 py-3">
            <div className="flex items-baseline justify-between"><h2 className="text-xl font-extrabold">{name}</h2><span className="text-soft">{left ? `${left} לקנייה` : 'הכל בבית'}</span></div>
            <ul>
              {ids.map((id) => {
                const p = PRODUCTS[id], on = !!have[id];
                return (
                  <li key={id} className="flex items-center gap-2 max-[359px]:flex-wrap max-[359px]:pb-3 border-b border-line last:border-0">
                    <button role="checkbox" aria-checked={on} aria-label={`${p.name}, יש לי בבית`} onClick={() => toggle(id)} className="flex min-h-17 min-w-0 flex-1 max-[359px]:basis-full items-center gap-3 py-2 text-start">
                      <CheckBox on={on} />
                      <span className="min-w-0"><b className={cx('block leading-tight', on && 'text-soft line-through')}>{p.name}</b><span className="text-[15px] text-soft">{on ? 'יש לי בבית' : p.packName}</span></span>
                    </button>
                    {!on && (
                      <>
                        <div className="flex items-center rounded-xl bg-raised">
                          <button className="grid h-11 w-9 place-items-center disabled:opacity-35" disabled={items[id] <= 1} onClick={() => qty(id, -1)} aria-label={`פחות ${p.name}`}><Minus size={16} /></button>
                          <b className="min-w-5 text-center tabular-nums">{items[id]}</b>
                          <button className="grid h-11 w-9 place-items-center" onClick={() => qty(id, 1)} aria-label={`עוד ${p.name}`}><Plus size={16} /></button>
                        </div>
                        <Num className="w-16 text-start font-bold">{ils(items[id] * p.price)}</Num>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      <p className="text-center text-sm text-soft">המחירים משוערים, לצורך הדגמה</p>

      <div className="sticky bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-10 mt-3 rounded-3xl bg-raised p-3 shadow-[0_-4px_28px_rgb(0_0_0/.5)]">
        {t.count ? (
          <>
            <div className="mb-2 flex items-baseline justify-between px-1"><span>{t.count} מוצרים</span><span>בערך <Num className="text-2xl font-black">{ils(Math.round(t.price))}</Num></span></div>
            <button className="btn-gold min-h-14 w-full px-3 text-[17px]" onClick={() => setOpen(true)}><Truck size={21} />העבר את כל הסל להזמנה אונליין</button>
          </>
        ) : <button className="btn-dark w-full" onClick={() => go('meals')}><ShoppingCart size={20} />הכל כבר בבית. חזרה לתפריט</button>}
      </div>
      {open && <Transfer {...t} items={items} onClose={() => setOpen(false)} />}
    </>
  );
}
