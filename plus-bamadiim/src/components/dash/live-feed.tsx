"use client";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Activity } from "lucide-react";
import { cn, relativeTime } from "@/lib/utils";
import { useEvents } from "../shell/use-events";

interface Ev { id: string; message: string; severity: string; at: string }
const dot: Record<string, string> = { INFO: "bg-olive-400", SUCCESS: "bg-success", WARNING: "bg-warning", CRITICAL: "bg-danger" };

/** Real-time company activity. Shows only real events from the DB + SSE stream (no simulated activity). */
export function LiveFeed({ initial }: { initial: Ev[] }) {
  const [items, setItems] = useState(initial);
  const [live, setLive] = useState(false);
  useEvents((e) => {
    setLive(true);
    if (e.type === "activity") setItems((prev) => [{ id: String(e.id), message: String(e.message), severity: String(e.severity), at: String(e.at) }, ...prev].slice(0, 30));
  });
  return (
    <div>
      <div className="mb-3 flex items-center gap-2 text-xs text-muted-foreground">
        <span className={cn("size-2 rounded-full", live ? "bg-success animate-pulse" : "bg-muted")} aria-hidden />
        {live ? "מחובר לעדכונים בזמן אמת" : "מתחבר…"}
      </div>
      <ul className="max-h-[420px] space-y-1 overflow-y-auto scrollbar-thin" aria-live="polite">
        {items.length === 0 && <li className="py-8 text-center text-sm text-muted-foreground"><Activity className="mx-auto mb-2 size-6" />אין פעילות עדיין</li>}
        <AnimatePresence initial={false}>
          {items.map((i) => (
            <motion.li key={i.id} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="flex gap-3 rounded-xl px-2 py-2 hover:bg-accent/50">
              <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", dot[i.severity])} aria-hidden />
              <span className="flex-1 text-sm">{i.message}</span>
              <span className="shrink-0 text-[11px] text-muted-foreground">{relativeTime(i.at)}</span>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </div>
  );
}
