import { createServer } from 'node:http';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';

const COOKIE = 'brewpoint_session';
const MAX_BODY = 200_000;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json', '.png': 'image/png',
};
const SECURITY = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'same-origin',
  'content-security-policy':
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};

/** The built front end is small, so it is held in memory, already compressed. */
function loadStatic(dir) {
  const files = new Map();
  if (!existsSync(dir)) return files;
  for (const f of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!f.isFile()) continue;
    const full = join(f.parentPath, f.name);
    const body = readFileSync(full);
    const type = TYPES[extname(f.name)] ?? 'application/octet-stream';
    files.set(`/${relative(dir, full).replaceAll('\\', '/')}`, { body, type, gzip: /text|json|svg/.test(type) ? gzipSync(body) : null });
  }
  return files;
}

const readBody = (req) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) reject(Object.assign(new Error('Request is too large'), { status: 413, code: 'TOO_LARGE' }));
      else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });

export function createHttpServer(api, { staticDir, secureCookies = false }) {
  const files = loadStatic(staticDir);
  const cookie = (value, maxAge) =>
    `${COOKIE}=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secureCookies ? '; Secure' : ''}`;

  return createServer(async (req, res) => {
    const send = (status, body, headers = {}) => {
      res.writeHead(status, { ...SECURITY, ...headers });
      res.end(body);
    };
    const json = (status, value, headers) =>
      send(status, JSON.stringify(value), { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers });
    try {
      const url = new URL(req.url, 'http://localhost');
      if (!url.pathname.startsWith('/api/')) {
        if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, 'Method not allowed');
        const file = files.get(url.pathname) ?? (extname(url.pathname) ? null : files.get('/index.html'));
        if (!file) return send(404, files.size ? 'Not found' : 'Front end is not built. Run: npm run build', { 'content-type': 'text/plain' });
        const gzip = file.gzip && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
        return send(200, req.method === 'HEAD' ? undefined : gzip ? file.gzip : file.body, {
          'content-type': file.type,
          'cache-control': url.pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
          vary: 'accept-encoding',
          ...(gzip && { 'content-encoding': 'gzip' }),
        });
      }

      const token = new RegExp(`(?:^|;\\s*)${COOKIE}=([0-9a-f]{64})`).exec(req.headers.cookie ?? '')?.[1];

      if (url.pathname === '/api/events' && req.method === 'GET') {
        if (!(await api.userFor(token))) return json(401, { error: { code: 'UNAUTHENTICATED', message: 'Please sign in' } });
        res.writeHead(200, { ...SECURITY, 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
        res.write('retry: 3000\n\n');
        const off = api.subscribe((topics) => res.write(`data: ${JSON.stringify(topics)}\n\n`));
        const beat = setInterval(() => res.write(': ping\n\n'), 25_000);
        req.on('close', () => { off(); clearInterval(beat); });
        return;
      }

      let body;
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        // Requiring JSON also stops cross-site form posts.
        if (!/^application\/json\b/.test(req.headers['content-type'] ?? ''))
          return json(415, { error: { code: 'UNSUPPORTED_MEDIA_TYPE', message: 'Send JSON' } });
        try {
          body = JSON.parse((await readBody(req)) || '{}');
        } catch (err) {
          if (err.status) throw err;
          return json(400, { error: { code: 'INVALID_JSON', message: 'Request body is not valid JSON' } });
        }
      }
      const out = await api.handle({
        method: req.method, path: url.pathname, query: Object.fromEntries(url.searchParams), body, token,
      });
      if (out.text != null) return send(out.status, out.text, { 'cache-control': 'no-store', ...out.headers });
      const setCookie = out.setToken ? cookie(out.setToken, 12 * 3600) : out.clearToken ? cookie('', 0) : null;
      json(out.status, out.json, setCookie ? { 'set-cookie': setCookie } : {});
    } catch (err) {
      if (!err.status) console.error(err);
      if (!res.headersSent)
        json(err.status ?? 500, { error: { code: err.code ?? 'INTERNAL_ERROR', message: err.status ? err.message : 'Something went wrong' } }, { connection: 'close' });
      else res.end();
    }
  });
}
