// Runs the real server modules (server/core) on SQLite compiled to WebAssembly.
// Data stays in this browser, in IndexedDB.
import initSqlJs from 'sql.js/dist/sql-wasm-browser.js';
import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url&inline';
import { SHOP_TIME_ZONE } from '../../shared/pos.js';
import { createApi } from '../../server/core/api.js';
import { initDatabase } from '../../server/core/seed.js';
import { RECEIPT_CSS } from './receiptCss.js';

const KEY = 'brewpoint-il-v2';
const TOKEN = 'brewpoint-il-token';
const storage = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private mode */ } },
};

const idb = (mode, fn) =>
  new Promise((resolve) => {
    try {
      const open = indexedDB.open('brewpoint', 1);
      open.onupgradeneeded = () => open.result.createObjectStore('files');
      open.onerror = () => resolve(null);
      open.onsuccess = () => {
        const tx = open.result.transaction('files', mode);
        const req = fn(tx.objectStore('files'));
        tx.oncomplete = () => { resolve(req.result ?? null); open.result.close(); };
        tx.onerror = tx.onabort = () => resolve(null);
      };
    } catch { resolve(null); }
  });

function adapter(raw) {
  let cache = new Map();
  const prepare = (sql) => cache.get(sql) ?? cache.set(sql, raw.prepare(sql)).get(sql);
  const rows = (sql, args, limit) => {
    const st = prepare(sql);
    const out = [];
    st.bind(args);
    while (out.length < limit && st.step()) out.push(st.getAsObject());
    st.reset();
    return out;
  };
  raw.run('PRAGMA foreign_keys = ON');
  const db = {
    all: (sql, args = []) => rows(sql, args, Infinity),
    get: (sql, args = []) => rows(sql, args, 1)[0],
    run(sql, args = []) {
      prepare(sql).run(args);
      const changes = raw.getRowsModified();
      return { changes, id: db.get('SELECT last_insert_rowid() AS id').id };
    },
    exec: (sql) => raw.exec(sql),
    tx(fn) {
      raw.run('BEGIN IMMEDIATE');
      try { const out = fn(); raw.run('COMMIT'); return out; } catch (err) { raw.run('ROLLBACK'); throw err; }
    },
    save() {
      const bytes = raw.export(); // also closes statements and resets pragmas
      cache = new Map();
      raw.run('PRAGMA foreign_keys = ON');
      return idb('readwrite', (s) => s.put(bytes, KEY));
    },
  };
  return db;
}

const boot = (async () => {
  const wasmBinary = Uint8Array.from(atob(wasmUrl.slice(wasmUrl.indexOf(',') + 1)), (c) => c.charCodeAt(0));
  const SQL = await initSqlJs({ wasmBinary });
  const saved = await idb('readonly', (s) => s.get(KEY));
  const tz = SHOP_TIME_ZONE;
  let db = adapter(saved ? new SQL.Database(saved) : new SQL.Database());
  if (await initDatabase(db, { tz })) await db.save() /* created or upgraded */;
  return { db, api: createApi({ db, tz }) };
})();

let queue = Promise.resolve();

export const platform = {
  preview: true,
  printLabel: 'שמירת קבלה',

  request({ method, path, query, body }) {
    const run = async () => {
      const { db, api } = await boot;
      // The JSON round trip matches what a network request would do.
      const out = await api.handle({
        method, path, query: Object.fromEntries(new URLSearchParams(query)),
        body: method === 'GET' ? undefined : JSON.parse(JSON.stringify(body ?? {})), token: storage.get(TOKEN),
      });
      if (out.setToken) storage.set(TOKEN, out.setToken);
      if (out.clearToken) storage.set(TOKEN, null);
      if (method !== 'GET' && out.status < 300) await db.save();
      return out.json ? { status: out.status, json: JSON.parse(JSON.stringify(out.json)) } : out;
    };
    const result = queue.then(run);
    queue = result.catch(() => {});
    return result;
  },

  subscribe(fn) {
    let off = () => {};
    let live = true;
    boot.then(({ api }) => { if (live) off = api.subscribe((t) => setTimeout(() => fn(t))); });
    return () => { live = false; off(); };
  },

  async saveFile({ filename, text }) {
    const downloads = await window.claude?.use?.('downloads');
    if (!downloads) throw new Error('אי אפשר לשמור קבצים בתצוגה הזו');
    await downloads.save({ filename, data: text });
  },

  // The preview frame blocks printing, so the receipt is saved as a page that
  // opens the print dialog.
  async printReceipt(orderNumber) {
    const html = document.getElementById('print-root').innerHTML;
    await platform.saveFile({
      filename: `receipt-${orderNumber}.html`,
      text: `<!DOCTYPE html><html lang="he" dir="rtl"><meta charset="utf-8"><title>קבלה ${orderNumber}</title><style>body{margin:24px}${RECEIPT_CSS}</style>${html}<script>print()</` + 'script>',
    });
  },

  async reset() {
    await queue;
    await idb('readwrite', (s) => s.delete(KEY));
    storage.set(TOKEN, null);
    location.reload();
  },
};
