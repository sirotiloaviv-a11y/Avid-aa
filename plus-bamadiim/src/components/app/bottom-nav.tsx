"use client";
import Link from "next/link";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { BookOpen, Home, MessageCircleHeart, User, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/app", label: "בית", icon: Home },
  { href: "/app/money", label: "הכסף שלי", icon: Wallet },
  { href: "/app/learn", label: "הלימודים שלי", icon: BookOpen },
  { href: "/app/coach", label: "המלווה שלי", icon: MessageCircleHeart },
  { href: "/app/profile", label: "פרופיל", icon: User },
];

export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="ניווט אפליקציה" className="glass fixed inset-x-0 bottom-0 z-40 border-t pb-safe">
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {ITEMS.map(({ href, label, icon: Icon }) => {
          const active = href === "/app" ? pathname === "/app" : pathname.startsWith(href);
          return (
            <li key={href}>
              <Link href={href} aria-current={active ? "page" : undefined} className={cn("flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-muted-foreground transition-colors", active && "text-primary dark:text-success")}>
                <span className={cn("flex h-7 w-12 items-center justify-center rounded-full transition-colors", active && "bg-olive-100 dark:bg-olive-700")}><Icon className="size-5" aria-hidden /></span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function RegisterSW() {
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
