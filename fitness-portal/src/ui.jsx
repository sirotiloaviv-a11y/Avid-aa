import { Check, X } from 'lucide-react';
import { createContext, useContext, useEffect, useRef } from 'react';

export const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export const cx = (...a) => a.filter(Boolean).join(' ');

/** מספר שנשאר משמאל לימין גם בתוך משפט בעברית (מינוס, נקודה עשרונית). */
export const Num = ({ children, className }) => <span dir="ltr" className={cx('inline-block tabular-nums', className)}>{children}</span>;

export const signed = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(Math.round(n * 10) / 10)}`;

export const Title = ({ children, sub }) => (
  <header className="pt-6 pb-4">
    <h1 className="text-[34px] leading-[1.05] font-black">{children}</h1>
    {sub && <p className="mt-2 text-soft">{sub}</p>}
  </header>
);

export function Segments({ options, value, onChange, label, scroll }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current, on = el?.querySelector('[aria-pressed=true]');
    if (scroll && on) el.scrollLeft += on.getBoundingClientRect().left - el.getBoundingClientRect().left - (el.clientWidth - on.clientWidth) / 2;
  }, [value, scroll]);
  return (
    <div ref={ref} role="group" aria-label={label} className={cx('flex gap-2', scroll ? 'no-bar -mx-4 overflow-x-auto px-4 py-1' : 'rounded-2xl bg-card p-1')}>
      {Object.entries(options).map(([k, name]) => (
        <button key={k} aria-pressed={k === value} onClick={() => onChange(k)}
          className={cx('min-h-11 rounded-xl font-bold whitespace-nowrap transition-colors', scroll ? 'shrink-0 px-4' : 'min-w-0 flex-1 px-1', k === value ? 'bg-gold text-ongold' : scroll ? 'bg-card text-soft' : 'text-soft')}>
          {name}
        </button>
      ))}
    </div>
  );
}

export const CheckBox = ({ on }) => (
  <span className={cx('grid size-7 shrink-0 place-items-center rounded-lg border-2 transition-colors', on ? 'border-done bg-done text-bg' : 'border-line')}>
    {on && <Check size={18} strokeWidth={3.5} />}
  </span>
);

export const Bar = ({ value, label, className }) => (
  <div role="progressbar" aria-label={label} aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100} className={cx('h-2 overflow-hidden rounded-full bg-raised', className)}>
    <div className="h-full rounded-full bg-gold transition-[width] duration-300" style={{ width: `${Math.min(1, value) * 100}%` }} />
  </div>
);

export function Sheet({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => e.target === ref.current && onClose()}
      className="fixed inset-0 m-0 h-full w-full bg-transparent p-0 text-ink open:flex">
      <div className="mx-auto mt-auto flex max-h-[90%] w-full max-w-[480px] flex-col rounded-t-3xl bg-card px-4 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-2xl font-black">{title}</h2>
          <button className="icon-btn bg-raised" onClick={onClose} aria-label="סגירה"><X size={20} /></button>
        </div>
        <div className="min-h-0 overflow-y-auto">{children}</div>
      </div>
    </dialog>
  );
}
