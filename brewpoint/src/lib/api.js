import { platform } from './platform.js';

export class RequestError extends Error {
  constructor(status, { code, message, details } = {}) {
    super(message ?? 'Something went wrong');
    Object.assign(this, { status, code, details });
  }
}
let onSignedOut = () => {};
export const setSignedOutHandler = (fn) => { onSignedOut = fn; };

async function request(method, path, { query = {}, body } = {}) {
  const clean = Object.fromEntries(Object.entries(query).filter(([, v]) => v !== '' && v != null));
  let res;
  try {
    res = await platform.request({ method, path: `/api${path}`, query: clean, body });
  } catch {
    throw new RequestError(0, { code: 'OFFLINE', message: 'Cannot reach the BrewPoint server. Check the connection and try again.' });
  }
  if (res.status >= 400) {
    if (res.status === 401 && path !== '/auth/login' && path !== '/auth/me') onSignedOut();
    throw new RequestError(res.status, res.json?.error);
  }
  return res.text ?? res.json.data;
}
export const api = {
  get: (path, query) => request('GET', path, { query }),
  post: (path, body) => request('POST', path, { body }),
  put: (path, body) => request('PUT', path, { body }),
  del: (path, query) => request('DELETE', path, { query }),
};
