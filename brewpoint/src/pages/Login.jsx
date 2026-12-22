import { useEffect, useState } from 'react';
import { Logo } from '../components/icons.jsx';
import { Field } from '../components/ui.jsx';
import { api } from '../lib/api.js';

export function Login({ onSignedIn }) {
  const [form, setForm] = useState({ username: '', password: '' });
  const [demo, setDemo] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.get('/config').then((c) => setDemo(c.demoAccounts), () => {}); }, []);

  const signIn = async (credentials) => {
    setBusy(true);
    setError('');
    try { onSignedIn(await api.post('/auth/login', credentials)); }
    catch (e) { setError(e.message); setBusy(false); }
  };
  const bind = (k) => ({ value: form[k], onChange: (e) => setForm({ ...form, [k]: e.target.value }) });

  return (
    <main className="login">
      <div className="login-brand"><Logo size={44} strokeWidth={1.5} /><h1>BrewPoint</h1></div>
      <form className="card form" onSubmit={(e) => { e.preventDefault(); signIn(form); }}>
        <h2>Sign in to your register</h2>
        <Field label="Username"><input className="input" name="username" autoComplete="username" autoCapitalize="none" required autoFocus {...bind('username')} /></Field>
        <Field label="Password"><input className="input" name="password" type="password" autoComplete="current-password" required {...bind('password')} /></Field>
        {error && <p className="bad" role="alert">{error}</p>}
        <button className="btn primary big center" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        {demo.length > 0 && (
          <div className="demo">
            <p>Demo accounts, shown until their password is changed</p>
            {demo.map((a) => (
              <button type="button" className="btn" key={a.username} disabled={busy} onClick={() => signIn({ username: a.username, password: a.password })}>
                {a.role === 'admin' ? 'Admin' : 'Cashier'}
              </button>
            ))}
          </div>
        )}
      </form>
    </main>
  );
}
