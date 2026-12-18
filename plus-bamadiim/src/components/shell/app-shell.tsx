"use client";
import { useState } from "react";
import Link from "next/link";
import { LogOut, Menu, Search, Shield, User } from "lucide-react";
import { Sidebar } from "./sidebar";
import { CommandPalette } from "./command-palette";
import { NotificationCenter } from "./notification-center";
import { ThemeToggle } from "../theme-toggle";
import { Button } from "../ui/button";
import { Avatar } from "../ui/misc";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "../ui/dropdown";
import type { NavItem } from "./nav";

export interface ShellUser { id: string; firstName: string; lastName: string; email: string; avatarUrl: string | null; roleLabel: string }

export function AppShell({ user, items, logout, children }: { user: ShellUser; items: NavItem[]; logout: () => Promise<void>; children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  return (
    <div className="flex min-h-dvh">
      <Sidebar items={items} mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="glass sticky top-0 z-40 flex h-16 items-center gap-2 border-b px-3 sm:px-6">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label="פתיחת תפריט"><Menu /></Button>
          <button onClick={() => window.dispatchEvent(new Event("pb:open-command"))} className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-xl border bg-card px-3 text-sm text-muted-foreground hover:bg-accent sm:max-w-md" aria-label="פתיחת חיפוש גלובלי">
            <Search className="size-4 shrink-0" />
            <span className="truncate">חיפוש לידים, לקוחות ומסכים…</span>
            <kbd className="mr-auto hidden rounded border px-1.5 text-[10px] sm:inline">Ctrl K</kbd>
          </button>
          <div className="mr-auto flex items-center gap-1">
            <ThemeToggle />
            <NotificationCenter userId={user.id} />
            <DropdownMenu>
              <DropdownMenuTrigger className="flex items-center gap-2 rounded-xl p-1 hover:bg-accent" aria-label="תפריט משתמש">
                <Avatar src={user.avatarUrl} first={user.firstName} last={user.lastName} />
                <span className="hidden text-start leading-tight md:block">
                  <span className="block text-sm font-medium">{user.firstName} {user.lastName}</span>
                  <span className="block text-[11px] text-muted-foreground">{user.roleLabel}</span>
                </span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>{user.email}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild><Link href="/security"><Shield /> אבטחה ומכשירים</Link></DropdownMenuItem>
                <DropdownMenuItem asChild><Link href="/dashboard/tasks"><User /> המשימות שלי</Link></DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => logout()} className="text-danger"><LogOut /> התנתקות</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <main id="main" className="flex-1 px-3 py-5 sm:px-6 lg:px-8">{children}</main>
      </div>
      <CommandPalette items={items} />
    </div>
  );
}
