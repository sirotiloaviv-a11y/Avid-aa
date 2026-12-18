"use client";
import { useEffect, useRef } from "react";

/** Subscribe to the server-sent event stream (/api/events). Reconnects automatically. */
export function useEvents(onEvent: (e: { type: string; [k: string]: unknown }) => void) {
  const ref = useRef(onEvent);
  useEffect(() => { ref.current = onEvent; });
  useEffect(() => {
    let es: EventSource | null = null;
    let retry: ReturnType<typeof setTimeout>;
    const connect = () => {
      es = new EventSource("/api/events");
      es.onmessage = (m) => { try { ref.current(JSON.parse(m.data)); } catch { /* ignore */ } };
      es.onerror = () => { es?.close(); retry = setTimeout(connect, 5000); };
    };
    connect();
    return () => { es?.close(); clearTimeout(retry); };
  }, []);
}
