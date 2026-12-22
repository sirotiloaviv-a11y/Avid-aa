import { Boxes, ChevronsUpDown, CirclePlus, KeyRound, LayoutDashboard, LogOut, Moon, ReceiptText, RotateCcw, Sun } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { platform } from '../lib/platform.js';
import { Logo } from './icons.jsx';
import { Dialog, Field, useToast } from './ui.jsx';

export const NAV = [
  { id: 'dashboard', label: 'לוח בקרה', icon: LayoutDashboard },
  { id: 'new-order', label: 'הזמנה חדשה', short: 'קופה', icon: CirclePlus },
  { id: 'orders', label: 'היסטוריית הזמנות', short: 'הזמנות', icon: ReceiptText },
  { id: 'inventory', label: 'מלאי', icon: Boxes },
];

function PasswordDialog({ onClose }) {
  const [form, setForm] = useState({ currentPassword: '', newPassword: '' });
  const [error, setError] = useState(null);
  const toast = useToast();
  const submit = async (e) => {
    e.preventDefault();
    try {
      await api.post('/auth/password', form);
      toast('הסיסמה שונתה. שאר המכשירים נותקו.');
      onClose();
    } catch (err) { setError(err); }
  };
  const input = (key, label, autoComplete, hint) => (
    <Field label={label} hint={hint} error={error?.details?.field === key && error.message}>
      <input className="input" dir="ltr" type="password" required autoComplete={autoComplete} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </Field>
  );
  return (
    <Dialog title="שינוי סיסמה" onClose={onClose} className="narrow">
      <form onSubmit={submit} className="form">
        {input('currentPassword', 'סיסמה נוכחית', 'current-password')}
        {input('newPassword', 'סיסמה חדשה', 'new-password', 'לפחות 8 תווים')}
        {error && !error.details?.field && <p className="bad" role="alert">{error.message}</p>}
        <footer className="dialog-foot"><button type="button" className="btn" onClick={onClose}>חזרה</button><button className="btn primary">שינוי סיסמה</button></footer>
      </form>
    </Dialog>
  );
}

export function Shell({ page, user, dark, setDark, onSignOut, cartCount, children }) {
  const [menu, setMenu] = useState(false);
  const [password, setPassword] = useState(false);
  const profile = useRef(null);
  useEffect(() => {
    if (!menu) return;
    const close = (e) => { if (e.type === 'keydown' ? e.key === 'Escape' : !profile.current.contains(e.target)) setMenu(false); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close); };
  }, [menu]);
  const initials = user.name.split(' ').map((w) => w[0]).slice(0, 2).join('');

  return (
    <div className="shell">
      <aside className="sidebar">
        <a className="brand" href="#dashboard" aria-label="BrewPoint, לוח בקרה"><Logo size={30} strokeWidth={1.7} /><span>BrewPoint</span></a>
        <nav aria-label="ראשי">
          {NAV.map(({ id, label, short, icon: Icon }) => (
            <a key={id} href={`#${id}`} aria-current={page === id ? 'page' : undefined} title={label}>
              <Icon size={21} strokeWidth={1.7} /><span className="long">{label}</span><span className="short">{short ?? label}</span>
              {id === 'new-order' && cartCount > 0 && <em>{cartCount}</em>}
            </a>
          ))}
        </nav>
        <button type="button" className="mode" role="switch" aria-checked={dark} aria-label="מצב כהה" onClick={() => setDark(!dark)} title="מצב כהה">
          {dark ? <Sun size={20} strokeWidth={1.7} /> : <Moon size={20} strokeWidth={1.7} />}<span>מצב כהה</span><i />
        </button>
        <div className="profile" ref={profile}>
          {menu && (
            <div className="menu">
              <button type="button" onClick={() => { setMenu(false); setPassword(true); }}><KeyRound size={17} /> שינוי סיסמה</button>
              {platform.reset && <button type="button" onClick={platform.reset}><RotateCcw size={17} /> איפוס נתוני ההדגמה</button>}
              <button type="button" onClick={onSignOut}><LogOut size={17} /> התנתקות</button>
            </div>
          )}
          <button type="button" className="profile-btn" aria-expanded={menu} onClick={() => setMenu(!menu)} aria-label={`${user.name}, תפריט משתמש`}>
            <b>{initials}</b>
            <span><strong>{user.name}</strong><small>{user.role === 'admin' ? 'ניהול' : 'קופה'}</small></span>
            <ChevronsUpDown size={16} />
          </button>
        </div>
      </aside>
      <main key={page} className={`page ${page}`}>{children}</main>
      {password && <PasswordDialog onClose={() => setPassword(false)} />}
    </div>
  );
}
