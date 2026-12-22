import { CalendarDays, CircleCheck, Minus, Plus, TriangleAlert, X } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { numericDate } from '../lib/format.js';

// ---- Toasts. A popover, so they stay above open dialogs. ----
const ToastContext = createContext(() => {});
export const useToast = () => useContext(ToastContext);
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const box = useRef(null);
  const next = useRef(0);
  const push = useCallback((message, kind = 'success') => {
    const id = ++next.current;
    setToasts((t) => [...t.slice(-2), { id, message, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 6000 : 3800);
  }, []);
  useEffect(() => {
    const el = box.current;
    if (!el?.showPopover) return;
    if (el.matches(':popover-open')) el.hidePopover();
    if (toasts.length) el.showPopover();
  }, [toasts]);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div ref={box} popover="manual" className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`}>
            {t.kind === 'error' ? <TriangleAlert size={18} /> : <CircleCheck size={18} />}
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function Dialog({ title, description, onClose, className = '', children }) {
  const ref = useRef(null);
  const id = useId();
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref} className={`dialog ${className}`} aria-labelledby={id}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onMouseDown={(e) => e.target === ref.current && onClose()}
    >
      <div className="dialog-body">
        <header className="dialog-head">
          <div>
            <h2 id={id}>{title}</h2>
            {description && <p>{description}</p>}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="סגירה"><X size={20} /></button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

export function Stepper({ value, onChange, min = 1, max = 99, canAdd = true, label, small }) {
  return (
    <div className={`stepper ${small ? 'small' : ''}`} role="group" aria-label={label}>
      <button type="button" onClick={() => onChange(value - 1)} disabled={value <= min} aria-label="הפחתת כמות"><Minus size={16} /></button>
      <output>{value}</output>
      <button type="button" onClick={() => onChange(value + 1)} disabled={value >= max || !canAdd} aria-label="הוספת כמות"><Plus size={16} /></button>
    </div>
  );
}

export const STATUS = { ok: 'במלאי', low: 'מלאי נמוך', out: 'אזל מהמלאי', completed: 'הושלמה', voided: 'בוטלה' };
export const Pill = ({ status }) => <span className={`pill ${status}`}>{STATUS[status]}</span>;

export const Field = ({ label, hint, error, children }) => (
  <label className="field">
    <span>{label}</span>
    {children}
    {(error || hint) && <small className={error ? 'bad' : ''}>{error || hint}</small>}
  </label>
);

/** A native date picker that always shows the date the Israeli way. */
export function DateField({ label, value, ...props }) {
  return (
    <span className={`input date-field ${value ? '' : 'blank'}`}>
      <span aria-hidden="true">{value ? numericDate(value) : label}</span><CalendarDays size={17} strokeWidth={1.7} />
      <input
        type="date" aria-label={label} value={value} {...props}
        onClick={(e) => { try { e.currentTarget.showPicker(); } catch { /* typing still works */ } }}
      />
    </span>
  );
}

export const Empty = ({ icon: Icon, title, children }) => (
  <div className="empty">
    {Icon && <Icon size={30} strokeWidth={1.4} />}
    <strong>{title}</strong>
    <p>{children}</p>
  </div>
);
export const LoadError = ({ error, onRetry }) => (
  <div className="empty" role="alert">
    <TriangleAlert size={30} strokeWidth={1.4} />
    <strong>הטעינה נכשלה</strong>
    <p>{error.message}</p>
    <button type="button" className="btn" onClick={onRetry}>ניסיון נוסף</button>
  </div>
);
export const Skeleton = ({ rows = 6, className = '' }) => (
  <div className={`skeleton ${className}`} aria-label="בטעינה">{Array.from({ length: rows }, (_, i) => <i key={i} />)}</div>
);
