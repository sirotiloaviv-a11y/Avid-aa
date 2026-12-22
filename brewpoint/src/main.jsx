import '@fontsource-variable/hanken-grotesk/wght.css';
import '@fontsource-variable/literata/wght.css';
import './styles.css';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Logo } from './components/icons.jsx';
import { NAV, Shell } from './components/Shell.jsx';
import { LoadError, ToastProvider } from './components/ui.jsx';
import { api, setSignedOutHandler } from './lib/api.js';
import { useCart } from './lib/cart.js';
import { setTimeZone } from './lib/format.js';
import { useHash, useLiveConnection, useQuery, useStored } from './lib/hooks.js';
import { Dashboard } from './pages/Dashboard.jsx';
import { Inventory } from './pages/Inventory.jsx';
import { Login } from './pages/Login.jsx';
import { NewOrder } from './pages/NewOrder.jsx';
import { Orders } from './pages/Orders.jsx';

function Workspace({ user, dark, setDark, onSignOut }) {
  const hash = useHash();
  const page = NAV.some((n) => n.id === hash) ? hash : 'dashboard';
  useLiveConnection();
  const catalog = useQuery('/catalog', { topics: ['inventory'] });
  const cart = useCart(catalog.data, user.id);
  useEffect(() => { document.title = `${NAV.find((n) => n.id === page).label} · BrewPoint`; }, [page]);
  return (
    <Shell page={page} user={user} dark={dark} setDark={setDark} onSignOut={onSignOut} cartCount={cart.count}>
      {page === 'dashboard' && <Dashboard user={user} />}
      {page === 'new-order' && <NewOrder catalog={catalog} cart={cart} />}
      {page === 'orders' && <Orders user={user} />}
      {page === 'inventory' && <Inventory user={user} />}
    </Shell>
  );
}

function App() {
  const [session, setSession] = useState(undefined); // undefined: checking, null: signed out
  const [error, setError] = useState(null);
  const [dark, setDark] = useStored('brewpoint-dark', matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(() => { document.documentElement.dataset.mode = dark ? 'dark' : 'light'; }, [dark]);

  const start = (s) => { setTimeZone(s.timeZone); setSession(s); };
  const check = () => {
    setError(null);
    api.get('/auth/me').then(start, (e) => (e.status === 401 ? setSession(null) : setError(e)));
  };
  useEffect(() => { setSignedOutHandler(() => setSession(null)); check(); }, []);
  const signOut = async () => { try { await api.post('/auth/logout'); } finally { setSession(null); } };

  if (error) return <LoadError error={error} onRetry={check} />;
  if (session === undefined) return <div className="splash"><Logo size={48} strokeWidth={1.4} /><p>Warming up the register</p></div>;
  if (!session) return <Login onSignedIn={start} />;
  return <Workspace key={session.user.id} user={session.user} dark={dark} setDark={setDark} onSignOut={signOut} />;
}

createRoot(document.getElementById('root')).render(<StrictMode><ToastProvider><App /></ToastProvider></StrictMode>);
