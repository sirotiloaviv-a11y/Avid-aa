import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

/** Small wrapper over SQLite: all, get, run, exec, tx. Parameters are arrays. */
export function openDatabase(file) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const raw = new DatabaseSync(file);
  raw.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  const cache = new Map();
  const prepare = (sql) => cache.get(sql) ?? cache.set(sql, raw.prepare(sql)).get(sql);
  return {
    all: (sql, args = []) => prepare(sql).all(...args),
    get: (sql, args = []) => prepare(sql).get(...args),
    run(sql, args = []) {
      const r = prepare(sql).run(...args);
      return { id: Number(r.lastInsertRowid), changes: Number(r.changes) };
    },
    exec: (sql) => raw.exec(sql),
    tx(fn) {
      raw.exec('BEGIN IMMEDIATE');
      try {
        const out = fn();
        raw.exec('COMMIT');
        return out;
      } catch (err) {
        raw.exec('ROLLBACK');
        throw err;
      }
    },
    close: () => raw.close(),
  };
}
