"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ChevronsRight, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Logo, LogoMark } from "../logo";
import { ICONS } from "./icons";
import type { NavItem } from "./nav";

export function Sidebar({ items, mobileOpen, onClose }: { items: NavItem[]; mobileOpen: boolean; onClose: () => void }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => setCollapsed(localStorage.getItem("pb-sidebar") === "1"), []);
  const toggle = () => { setCollapsed((c) => { localStorage.setItem("pb-sidebar", c ? "0" : "1"); return !c; }); };
  const groups = [...new Set(items.map((i) => i.group))];
  const isActive = (href: string) => (href === "/dashboard" ? pathname === href : pathname.startsWith(href) && !(href === "/dashboard/finance" && pathname.startsWith("/dashboard/finance/expenses")));

  const content = (mini: boolean) => (
    <div className="flex h-full flex-col">
      <div className={cn("flex h-16 items-center border-b border-white/5 px-4", mini && "justify-center px-0")}>
        <Link href="/dashboard" className="text-white" aria-label="פלוס במדים — דף הבית">{mini ? <LogoMark /> : <Logo className="[&_.text-muted-foreground]:text-olive-300" />}</Link>
      </div>
      <nav aria-label="ניווט ראשי" className="flex-1 overflow-y-auto px-3 py-4 scrollbar-thin">
        {groups.map((g) => (
          <div key={g} className="mb-4">
            {!mini && <div className="mb-1.5 px-3 text-[11px] font-semibold tracking-wide text-olive-300/70">{g}</div>}
            <ul className="space-y-0.5">
              {items.filter((i) => i.group === g).map((item) => {
                const Icon = ICONS[item.icon];
                const active = isActive(item.href);
                return (
                  <li key={item.href}>
                    <Link href={item.href} onClick={onClose} aria-current={active ? "page" : undefined} title={mini ? item.label : undefined}
                      className={cn("group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-olive-100/80 transition-colors hover:bg-white/5 hover:text-white", active && "bg-white/10 text-white", mini && "justify-center px-0")}>
                      {active && <motion.span layoutId="nav-active" className="absolute inset-y-1.5 right-0 w-1 rounded-full bg-success" />}
                      {Icon && <Icon className="size-[18px] shrink-0" aria-hidden />}
                      {!mini && <span className="truncate">{item.label}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <button onClick={toggle} className="hidden items-center justify-center gap-2 border-t border-white/5 py-3 text-xs text-olive-300 hover:text-white lg:flex" aria-label={mini ? "הרחבת התפריט" : "כיווץ התפריט"}>
        <ChevronsRight className={cn("size-4 transition-transform", mini && "rotate-180")} />
        {!mini && "כיווץ תפריט"}
      </button>
    </div>
  );

  return (
    <>
      <aside className={cn("sticky top-0 hidden h-dvh shrink-0 bg-olive-950 transition-[width] duration-300 lg:block", collapsed ? "w-[72px]" : "w-64")}>{content(collapsed)}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="תפריט">
          <button className="absolute inset-0 bg-olive-950/60" onClick={onClose} aria-label="סגירת תפריט" />
          <motion.aside initial={{ x: 300 }} animate={{ x: 0 }} transition={{ type: "spring", damping: 28, stiffness: 300 }} className="absolute inset-y-0 right-0 w-72 bg-olive-950">
            <button onClick={onClose} className="absolute left-3 top-4 rounded-lg p-1.5 text-olive-300 hover:bg-white/10" aria-label="סגירה"><X className="size-5" /></button>
            {content(false)}
          </motion.aside>
        </div>
      )}
    </>
  );
}
