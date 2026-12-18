"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { Search, User, BookOpen, ArrowLeft } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "../ui/dialog";
import { ICONS } from "./icons";
import type { NavItem } from "./nav";

interface Result { type: "lead" | "customer" | "course"; id: string; title: string; subtitle?: string; href: string }

export function CommandPalette({ items }: { items: NavItem[] }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const router = useRouter();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("pb:open-command", onOpen);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("pb:open-command", onOpen); };
  }, []);
  useEffect(() => {
    if (q.trim().length < 2) { setResults([]); return; }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      const r = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal }).catch(() => null);
      if (r?.ok) setResults((await r.json()).results);
    }, 200);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [q]);
  const go = (href: string) => { setOpen(false); setQ(""); router.push(href); };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="top-[20%] max-w-xl translate-y-0 overflow-hidden p-0">
        <DialogTitle className="sr-only">חיפוש גלובלי</DialogTitle>
        <Command shouldFilter={true} label="חיפוש גלובלי" className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-muted-foreground">
          <div className="flex items-center gap-2 border-b px-4">
            <Search className="size-4 text-muted-foreground" />
            <Command.Input value={q} onValueChange={setQ} placeholder="חיפוש לידים, לקוחות, קורסים ומסכים…" className="h-14 flex-1 bg-transparent text-sm outline-none" />
            <kbd className="rounded border px-1.5 text-[10px] text-muted-foreground">ESC</kbd>
          </div>
          <Command.List className="max-h-96 overflow-y-auto p-2 scrollbar-thin">
            <Command.Empty className="p-6 text-center text-sm text-muted-foreground">לא נמצאו תוצאות</Command.Empty>
            {results.length > 0 && (
              <Command.Group heading="תוצאות">
                {results.map((r) => (
                  <Command.Item key={`${r.type}-${r.id}`} value={`${r.title} ${r.subtitle ?? ""} ${r.id}`} onSelect={() => go(r.href)} className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm data-[selected=true]:bg-accent">
                    {r.type === "course" ? <BookOpen className="size-4" /> : <User className="size-4" />}
                    <span className="flex-1">{r.title}{r.subtitle && <span className="mr-2 text-xs text-muted-foreground">{r.subtitle}</span>}</span>
                    <ArrowLeft className="size-3.5 text-muted-foreground" />
                  </Command.Item>
                ))}
              </Command.Group>
            )}
            <Command.Group heading="מסכים">
              {items.map((i) => {
                const Icon = ICONS[i.icon];
                return (
                  <Command.Item key={i.href} value={`${i.label} ${i.group}`} onSelect={() => go(i.href)} className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm data-[selected=true]:bg-accent">
                    {Icon && <Icon className="size-4" />} {i.label}
                  </Command.Item>
                );
              })}
            </Command.Group>
          </Command.List>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
