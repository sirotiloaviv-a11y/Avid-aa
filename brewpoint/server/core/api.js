import { createAuth } from './auth.js';
import { loadCatalog } from './catalog.js';
import { getDashboard } from './dashboard.js';
import { ApiError, badRequest, notFound } from './errors.js';
import {
  createInventoryItem, deleteInventoryItem, getInventoryItem, listInventory, restockInventoryItem, updateInventoryItem,
} from './inventory.js';
import { createOrder, exportCsv, getOrder, listOrders, voidOrder } from './orders.js';
import { simulatedProvider } from './payments.js';
import { businessDate } from './time.js';

/**
 * The whole HTTP API, independent of the HTTP server. `handle` takes
 * { method, path, query, body, token } and resolves to
 * { status, json } or { status, text, headers }, plus setToken / clearToken.
 */
export function createApi({ db, tz, now = () => new Date(), provider = simulatedProvider, onError = console.error }) {
  const ctx = { db, tz, now, provider };
  const auth = createAuth(ctx);
  const listeners = new Set();
  const changed = (...topics) => { for (const fn of listeners) fn(topics); };

  const routes = [];
  // access: 'public', 'user' (any signed-in user) or 'admin'
  const route = (method, pattern, access, fn) =>
    routes.push({ method, access, fn, re: new RegExp(`^${pattern.replace(':id', '(\\d+)')}$`) });

  route('GET', '/api/health', 'public', () => ({ ok: db.get('SELECT 1 AS ok').ok === 1 }));
  route('GET', '/api/config', 'public', () => ({ demoAccounts: auth.demoAccounts() }));
  route('POST', '/api/auth/login', 'public', async ({ body }) => {
    const { token, user } = await auth.login(body);
    return { $setToken: token, data: { user, timeZone: tz } };
  });
  route('POST', '/api/auth/logout', 'public', async ({ token }) => {
    await auth.logout(token);
    return { $clearToken: true, data: { ok: true } };
  });
  route('GET', '/api/auth/me', 'user', ({ user }) => ({ user, timeZone: tz }));
  route('POST', '/api/auth/password', 'user', async ({ user, token, body }) => {
    await auth.changePassword(user, token, body);
    return { ok: true };
  });

  route('GET', '/api/catalog', 'user', () => loadCatalog(db));
  route('GET', '/api/dashboard', 'user', () => getDashboard(ctx));

  route('GET', '/api/orders', 'user', ({ query }) => listOrders(db, query));
  route('GET', '/api/orders/export', 'user', ({ query }) => ({
    $text: exportCsv(db, query),
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="brewpoint-orders-${businessDate(now(), tz)}.csv"`,
    },
  }));
  route('GET', '/api/orders/:id', 'user', ({ id }) => getOrder(db, id));
  route('POST', '/api/orders', 'user', ({ user, body }) => {
    const order = createOrder(ctx, user, body);
    changed('orders', 'inventory');
    return { $status: 201, data: order };
  });
  route('POST', '/api/orders/:id/void', 'admin', ({ user, id }) => {
    const order = voidOrder(ctx, user, id);
    changed('orders', 'inventory');
    return order;
  });

  route('GET', '/api/inventory', 'user', () => listInventory(db));
  route('GET', '/api/inventory/:id', 'user', ({ id }) => getInventoryItem(db, id));
  const edit = (method, path, fn, status) =>
    route(method, path, 'admin', (req) => {
      const data = fn(req);
      changed('inventory');
      return { $status: status ?? 200, data };
    });
  edit('POST', '/api/inventory', ({ user, body }) => createInventoryItem(ctx, user, body), 201);
  edit('PUT', '/api/inventory/:id', ({ user, id, body }) => updateInventoryItem(ctx, user, id, body));
  edit('POST', '/api/inventory/:id/restock', ({ user, id, body }) => restockInventoryItem(ctx, user, id, body));
  edit('DELETE', '/api/inventory/:id', ({ id, query }) => deleteInventoryItem(ctx, id, { detach: query.detach === '1' }));

  async function handle({ method, path, query = {}, body, token }) {
    try {
      const matches = routes.filter((r) => r.re.test(path));
      if (!matches.length) throw notFound('Endpoint');
      const r = matches.find((m) => m.method === method);
      if (!r) throw new ApiError(405, 'METHOD_NOT_ALLOWED', `${method} is not supported here`);
      const user = r.access === 'public' ? null : await auth.userFor(token);
      if (r.access !== 'public' && !user) throw new ApiError(401, 'UNAUTHENTICATED', 'Please sign in');
      if (r.access === 'admin' && user.role !== 'admin') throw new ApiError(403, 'FORBIDDEN', 'Only an admin can do this');
      if (method !== 'GET' && (body == null || typeof body !== 'object' || Array.isArray(body)))
        throw badRequest('Request body must be a JSON object');
      const id = Number(r.re.exec(path)[1]);
      const out = await r.fn({ user, token, query, body, id });
      if (out.$text != null) return { status: 200, text: out.$text, headers: out.headers };
      const wrapped = '$status' in out || '$setToken' in out || '$clearToken' in out;
      return {
        status: out.$status ?? 200, json: { data: wrapped ? out.data : out },
        setToken: out.$setToken, clearToken: out.$clearToken,
      };
    } catch (err) {
      if (err instanceof ApiError)
        return { status: err.status, json: { error: { code: err.code, message: err.message, details: err.details } } };
      onError(err);
      return { status: 500, json: { error: { code: 'INTERNAL_ERROR', message: 'Something went wrong. Nothing was saved.' } } };
    }
  }
  return {
    handle,
    userFor: auth.userFor,
    subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
  };
}
