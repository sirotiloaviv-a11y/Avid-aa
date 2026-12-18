"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { toast } from "sonner";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "../ui/dropdown";
import { Button } from "../ui/button";
import { cn, relativeTime } from "@/lib/utils";
import { useEvents } from "./use-events";

interface N { id: string; title: string; body: string | null; severity: string; href: string | null; readAt: string | null; createdAt: string }
const sevColor: Record<string, string> = { INFO: "bg-olive-400", SUCCESS: "bg-success", WARNING: "bg-warning", CRITICAL: "bg-danger" };

export function NotificationCenter({ userId }: { userId: string }) {
  const [items, setItems] = useState<N[]>([]);
  const load = useCallback(async () => {
    const r = await fetch("/api/notifications");
    if (r.ok) setItems((await r.json()).items);
  }, []);
  useEffect(() => { load(); }, [load]);
  useEvents((e) => {
    if (e.type === "notification" && e.userId === userId) {
      toast(String(e.title));
      load();
    }
  });
  const unread = items.filter((i) => !i.readAt).length;
  const markAll = async () => { await fetch("/api/notifications", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ all: true }) }); load(); };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={`התראות${unread ? `, ${unread} שלא נקראו` : ""}`}>
          <Bell />
          {unread > 0 && <span className="absolute right-1.5 top-1.5 flex size-4 items-center justify-center rounded-full bg-danger text-[10px] font-bold text-white">{unread > 9 ? "9+" : unread}</span>}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[min(92vw,380px)] p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <span className="font-semibold">מרכז התראות</span>
          <Button variant="ghost" size="sm" onClick={markAll}><CheckCheck /> סימון הכל כנקרא</Button>
        </div>
        <ul className="max-h-96 overflow-y-auto scrollbar-thin">
          {items.length === 0 && <li className="p-6 text-center text-sm text-muted-foreground">אין התראות חדשות</li>}
          {items.map((n) => (
            <li key={n.id} className={cn("border-b last:border-0", !n.readAt && "bg-accent/40")}>
              <Link href={n.href ?? "#"} className="flex gap-3 px-4 py-3 hover:bg-accent">
                <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", sevColor[n.severity])} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{n.title}</span>
                  {n.body && <span className="block truncate text-xs text-muted-foreground">{n.body}</span>}
                  <span className="text-[11px] text-muted-foreground">{relativeTime(n.createdAt)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
