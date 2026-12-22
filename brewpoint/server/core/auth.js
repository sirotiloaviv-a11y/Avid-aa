import { ApiError, badRequest, str } from './errors.js';

const ITERATIONS = 210_000;
const SESSION_HOURS = 12;
const MAX_FAILURES = 8;
const LOCK_MS = 5 * 60_000;

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (s) => Uint8Array.from(s.match(/../g), (h) => parseInt(h, 16));
export const randomHex = (bytes) => hex(crypto.getRandomValues(new Uint8Array(bytes)));

async function derive(password, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-512', salt, iterations }, key, 256));
}
export async function hashPassword(password) {
  const salt = randomHex(16);
  return `pbkdf2$${ITERATIONS}$${salt}$${await derive(password, unhex(salt), ITERATIONS)}`;
}
async function verifyPassword(password, stored) {
  const [, iterations, salt, expected] = stored.split('$');
  const actual = await derive(password, unhex(salt), Number(iterations));
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ actual.charCodeAt(i);
  return diff === 0;
}
const tokenHash = async (token) => hex(await crypto.subtle.digest('SHA-256', enc.encode(token)));
const publicUser = (u) => ({ id: u.id, name: u.name, username: u.username, role: u.role });

export function createAuth({ db, now }) {
  const failures = new Map(); // username -> { count, until }
  const dummyHash = hashPassword(randomHex(8)); // same work for unknown usernames

  return {
    async login(body) {
      const username = str(body.username, 'Username', { max: 60 }).toLowerCase();
      if (typeof body.password !== 'string' || !body.password) throw badRequest('Password is required', { field: 'password' });
      if (body.password.length > 200) throw badRequest('Password is too long', { field: 'password' });
      const t = now().getTime();
      const f = failures.get(username);
      if (f && f.until <= t) failures.delete(username);
      else if (f?.count >= MAX_FAILURES)
        throw new ApiError(429, 'TOO_MANY_ATTEMPTS', 'Too many failed sign-ins. Try again in a few minutes.');

      const user = db.get('SELECT * FROM users WHERE username = ? AND active = 1', [username]);
      const ok = await verifyPassword(body.password, user?.password_hash ?? (await dummyHash));
      if (!user || !ok) {
        if (failures.size > 5000) failures.clear();
        failures.set(username, { count: (failures.get(username)?.count ?? 0) + 1, until: t + LOCK_MS });
        throw new ApiError(401, 'INVALID_CREDENTIALS', 'That username and password do not match.');
      }
      failures.delete(username);
      const token = randomHex(32);
      const hash = await tokenHash(token);
      db.run('DELETE FROM sessions WHERE expires_at < ?', [now().toISOString()]);
      db.run('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?,?,?)', [
        hash, user.id, new Date(t + SESSION_HOURS * 3600_000).toISOString(),
      ]);
      return { token, user: publicUser(user) };
    },
    async userFor(token) {
      if (!token) return null;
      const u = db.get(
        `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ? AND s.expires_at > ? AND u.active = 1`,
        [await tokenHash(token), now().toISOString()],
      );
      return u ? publicUser(u) : null;
    },
    async logout(token) {
      if (token) db.run('DELETE FROM sessions WHERE token_hash = ?', [await tokenHash(token)]);
    },
    async changePassword(user, token, body) {
      if (typeof body.newPassword !== 'string' || body.newPassword.length < 8 || body.newPassword.length > 200)
        throw badRequest('New password must be at least 8 characters', { field: 'newPassword' });
      const row = db.get('SELECT password_hash FROM users WHERE id = ?', [user.id]);
      if (!(await verifyPassword(String(body.currentPassword ?? ''), row.password_hash)))
        throw badRequest('Current password is not correct', { field: 'currentPassword' });
      const hash = await hashPassword(body.newPassword);
      const keep = await tokenHash(token);
      db.tx(() => {
        db.run('UPDATE users SET password_hash = ?, demo_password = NULL WHERE id = ?', [hash, user.id]);
        db.run('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?', [user.id, keep]);
      });
    },
    demoAccounts: () =>
      db.all('SELECT name, username, role, demo_password AS password FROM users WHERE demo_password IS NOT NULL AND active = 1 ORDER BY id'),
  };
}
