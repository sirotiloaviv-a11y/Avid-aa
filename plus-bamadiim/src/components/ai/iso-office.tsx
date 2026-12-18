"use client";
import { motion } from "framer-motion";
import { ROOMS } from "@/lib/ai/agents";

export interface OfficeAgent { id: string; key: string; name: string; avatar: string; room: string; status: string; currentTask: string | null }

const STATUS_COLOR: Record<string, string> = { ACTIVE: "#22C55E", IDLE: "#94A3B8", WORKING: "#3B82F6", AWAITING_APPROVAL: "#F59E0B", ERROR: "#EF4444", DISCONNECTED: "#64748B", DISABLED: "#475569" };
export const STATUS_HE: Record<string, string> = { ACTIVE: "פעיל", IDLE: "ממתין", WORKING: "מבצע משימה", AWAITING_APPROVAL: "ממתין לאישור", ERROR: "תקלה", DISCONNECTED: "לא מחובר", DISABLED: "מושבת" };

// Isometric projection helpers
const TW = 64, TH = 32;
const iso = (x: number, y: number, z = 0) => ({ x: (x - y) * TW, y: (x + y) * TH - z });
const poly = (pts: { x: number; y: number }[]) => pts.map((p) => `${p.x},${p.y}`).join(" ");

function RoomShell({ r }: { r: (typeof ROOMS)[number] }) {
  const a = iso(r.x, r.y), b = iso(r.x + r.w, r.y), c = iso(r.x + r.w, r.y + r.h), d = iso(r.x, r.y + r.h);
  const wallH = 28;
  const lift = (p: { x: number; y: number }) => ({ x: p.x, y: p.y - wallH });
  return (
    <g>
      <polygon points={poly([a, b, c, d])} fill={r.color} stroke="#101410" strokeOpacity=".5" />
      <polygon points={poly([a, b, c, d])} fill="url(#floor)" opacity=".35" />
      {/* back walls */}
      <polygon points={poly([a, b, lift(b), lift(a)])} fill="#1b241d" stroke="#101410" strokeOpacity=".6" />
      <polygon points={poly([a, d, lift(d), lift(a)])} fill="#222e24" stroke="#101410" strokeOpacity=".6" />
      {/* window strip */}
      <polygon points={poly([iso(r.x + 0.3, r.y, 30), iso(r.x + r.w - 0.3, r.y, 30), iso(r.x + r.w - 0.3, r.y, 14), iso(r.x + 0.3, r.y, 14)])} fill="#7A8C63" opacity=".35" />
      {/* desk + monitor */}
      {[0.55, 1.45].map((ox, i) => {
        const p = iso(r.x + ox, r.y + 0.9);
        return (
          <g key={i}>
            <polygon points={poly([{ x: p.x, y: p.y - 14 }, { x: p.x + 26, y: p.y - 1 }, { x: p.x, y: p.y + 12 }, { x: p.x - 26, y: p.y - 1 }])} fill="#3a2f22" />
            <rect x={p.x - 9} y={p.y - 32} width="18" height="13" rx="2" fill="#0b0f0c" stroke="#596B45" />
            <rect x={p.x - 7} y={p.y - 30} width="14" height="9" rx="1" fill={i === 0 ? "#22C55E" : "#3B82F6"} opacity=".55" />
          </g>
        );
      })}
    </g>
  );
}

function RoomLabel({ r }: { r: (typeof ROOMS)[number] }) {
  const p = iso(r.x + r.w / 2, r.y + r.h - 0.35);
  const w = r.name.length * 7.2 + 18;
  return (
    <g pointerEvents="none">
      <rect x={p.x - w / 2} y={p.y - 11} width={w} height={20} rx={10} fill="#101410" opacity=".78" />
      <text x={p.x} y={p.y + 4} textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#E6EBDF" style={{ fontFamily: "inherit" }}>{r.name}</text>
    </g>
  );
}

function Agents({ r, onSelect, agents }: { r: (typeof ROOMS)[number]; onSelect: (id: string) => void; agents: OfficeAgent[] }) {
  return (
    <g>
      {agents.map((ag, i) => {
        const p = iso(r.x + 0.6 + i * 0.85, r.y + 1.05);
        const color = STATUS_COLOR[ag.status] ?? "#94A3B8";
        return (
          <g key={ag.id} role="button" tabIndex={0} aria-label={`${ag.name} — ${STATUS_HE[ag.status]}`} onClick={() => onSelect(ag.id)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onSelect(ag.id)} className="cursor-pointer outline-none [&:focus-visible>circle]:stroke-white">
            <ellipse cx={p.x} cy={p.y + 6} rx="14" ry="6" fill="#000" opacity=".3" />
            {ag.status === "WORKING" && <motion.circle cx={p.x} cy={p.y - 12} r="20" fill="none" stroke={color} strokeWidth="2" initial={{ opacity: 0.8, scale: 0.8 }} animate={{ opacity: 0, scale: 1.4 }} transition={{ repeat: Infinity, duration: 1.4 }} style={{ transformOrigin: `${p.x}px ${p.y - 12}px` }} />}
            <circle cx={p.x} cy={p.y - 12} r="16" fill="#161e18" stroke={color} strokeWidth="3" />
            <text x={p.x} y={p.y - 6} textAnchor="middle" fontSize="17">{ag.avatar}</text>
            <circle cx={p.x + 12} cy={p.y - 24} r="4.5" fill={color} stroke="#161e18" strokeWidth="1.5" />
            {ag.status === "AWAITING_APPROVAL" && <text x={p.x + 12} y={p.y - 32} textAnchor="middle" fontSize="11">⏳</text>}
          </g>
        );
      })}
    </g>
  );
}

export function IsoOffice({ agents, roomOf, onSelect }: { agents: OfficeAgent[]; roomOf: Record<string, string>; onSelect: (id: string) => void }) {
  const ordered = [...ROOMS].sort((p, q) => p.x + p.y - (q.x + q.y));
  return (
    <div className="relative overflow-hidden rounded-2xl border bg-olive-950">
      <div className="absolute inset-0 bg-grid opacity-20" aria-hidden />
      <svg viewBox="-420 -70 840 520" className="relative w-full" role="group" aria-label="משרד סוכני AI — תצוגה איזומטרית">
        <defs>
          <pattern id="floor" width="16" height="16" patternUnits="userSpaceOnUse"><path d="M0 8h16M8 0v16" stroke="#fff" strokeOpacity=".08" /></pattern>
        </defs>
        {ordered.map((r) => <RoomShell key={r.key} r={r} />)}
        {ordered.map((r) => <RoomLabel key={r.key} r={r} />)}
        {ordered.map((r) => <Agents key={r.key} r={r} onSelect={onSelect} agents={agents.filter((a) => (roomOf[a.key] ?? a.room) === r.key)} />)}
      </svg>
      <div className="absolute bottom-3 right-3 flex flex-wrap gap-3 rounded-xl bg-black/40 px-3 py-2 text-[11px] text-white backdrop-blur">
        {Object.entries(STATUS_HE).map(([k, v]) => <span key={k} className="flex items-center gap-1"><span className="size-2 rounded-full" style={{ background: STATUS_COLOR[k] }} />{v}</span>)}
      </div>
    </div>
  );
}
