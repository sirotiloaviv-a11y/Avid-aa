import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { api } from './api.js';
import { platform } from './platform.js';

// ---- Live updates: one connection, shared by every mounted query ----
const watchers = new Set();
export const notifyChange = (topics) => { for (const w of watchers) w(topics); };
export function useLiveConnection() {
  useEffect(() => {
    const off = platform.subscribe(notifyChange);
    const visible = () => document.visibilityState === 'visible' && notifyChange(['orders', 'inventory']);
    document.addEventListener('visibilitychange', visible);
    return () => { off(); document.removeEventListener('visibilitychange', visible); };
  }, []);
}

/** Loads a path and reloads it when one of `topics` changes on the server. */
export function useQuery(path, { query, topics = [], every } = {}) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const latest = useRef(0);
  const key = JSON.stringify(query ?? {});
  const topicKey = topics.join();
  const load = useCallback(async () => {
    const run = ++latest.current;
    setState((s) => ({ ...s, loading: true }));
    try {
      const data = await api.get(path, JSON.parse(key));
      if (run === latest.current) setState({ data, error: null, loading: false });
    } catch (error) {
      if (run === latest.current) setState((s) => ({ ...s, error, loading: false }));
    }
  }, [path, key]);
  useEffect(() => {
    load();
    return () => { latest.current++; };
  }, [load]);
  useEffect(() => {
    const w = (changed) => { if (changed.some((t) => topicKey.split(',').includes(t))) load(); };
    watchers.add(w);
    const timer = every && setInterval(load, every);
    return () => { watchers.delete(w); clearInterval(timer); };
  }, [load, topicKey, every]);
  return { ...state, reload: load };
}

export function useStored(key, initial) {
  const read = () => {
    try { const v = localStorage.getItem(key); return v == null ? initial : JSON.parse(v); } catch { return initial; }
  };
  const [value, setValue] = useState(read);
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage is optional */ }
  }, [key, value]);
  return [value, setValue];
}

export function useDebounced(value, ms = 200) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

const onHash = (fn) => { window.addEventListener('hashchange', fn); return () => window.removeEventListener('hashchange', fn); };
export const useHash = () => useSyncExternalStore(onHash, () => location.hash.slice(1));
