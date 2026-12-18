"use client";
import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Avatar } from "../ui/misc";
import { cn } from "@/lib/utils";

type N = { id: string; managerId: string | null; name: string; title: string; dept: string; avatar: string | null; first: string; last: string };

function Node({ n, kids, depth }: { n: N; kids: Map<string | null, N[]>; depth: number }) {
  const children = kids.get(n.id) ?? [];
  const [open, setOpen] = useState(depth < 2);
  return (
    <li className="flex flex-col items-center">
      <div className="relative flex flex-col items-center">
        <button onClick={() => children.length && setOpen(!open)} aria-expanded={children.length ? open : undefined} className={cn("flex w-44 flex-col items-center gap-1 rounded-2xl border bg-card p-3 text-center shadow-sm transition hover:-translate-y-0.5 hover:shadow-md", depth === 0 && "border-olive-500 bg-olive-500/5")}>
          <Avatar src={n.avatar} first={n.first} last={n.last} className="size-11" />
          <span className="text-sm font-semibold leading-tight">{n.name}</span>
          <span className="text-[11px] text-muted-foreground">{n.title}</span>
          <span className="rounded-full bg-secondary px-2 text-[10px]">{n.dept}</span>
          {children.length > 0 && <span className="flex items-center text-[10px] text-muted-foreground">{children.length} כפופים<ChevronDown className={cn("size-3 transition", open && "rotate-180")} /></span>}
        </button>
      </div>
      <AnimatePresence>
        {open && children.length > 0 && (
          <motion.ul initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="relative mt-6 flex gap-4 before:absolute before:-top-3 before:right-1/2 before:h-3 before:w-px before:bg-border">
            {children.map((c) => (
              <div key={c.id} className="relative pt-3 before:absolute before:right-1/2 before:top-0 before:h-3 before:w-px before:bg-border">
                <Node n={c} kids={kids} depth={depth + 1} />
              </div>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </li>
  );
}

export function OrgChart({ nodes }: { nodes: N[] }) {
  const kids = useMemo(() => { const m = new Map<string | null, N[]>(); const ids = new Set(nodes.map((n) => n.id)); for (const n of nodes) { const k = n.managerId && ids.has(n.managerId) ? n.managerId : null; m.set(k, [...(m.get(k) ?? []), n]); } return m; }, [nodes]);
  const roots = kids.get(null) ?? [];
  return (
    <div className="overflow-x-auto rounded-2xl border bg-card p-6" role="tree" aria-label="מבנה ארגוני">
      <ul className="flex min-w-max justify-center gap-8">{roots.map((r) => <Node key={r.id} n={r} kids={kids} depth={0} />)}</ul>
    </div>
  );
}
