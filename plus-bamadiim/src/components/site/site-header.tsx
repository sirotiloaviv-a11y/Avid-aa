"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { Logo } from "../logo";
import { Button } from "../ui/button";
import { ThemeToggle } from "../theme-toggle";
import { cn } from "@/lib/utils";

const NAV = [["/plans", "מסלולים"], ["/#how", "איך זה עובד"], ["/about", "אודות"], ["/faq", "שאלות נפוצות"], ["/contact", "צור קשר"]] as const;

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  return (
    <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
        <Link href="/" aria-label="פלוס במדים — דף הבית"><Logo /></Link>
        <nav aria-label="ניווט ראשי" className="hidden items-center gap-1 md:flex">
          {NAV.map(([href, label]) => <Link key={href} href={href} aria-current={path === href ? "page" : undefined} className={cn("rounded-lg px-3 py-2 text-sm hover:bg-accent", path === href && "font-semibold")}>{label}</Link>)}
        </nav>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex"><Link href="/login">כניסה</Link></Button>
          <Button asChild size="sm" className="hidden sm:inline-flex"><Link href="/quiz">בדיקת התאמה</Link></Button>
          <Button variant="ghost" size="icon" className="md:hidden" aria-label={open ? "סגירת תפריט" : "פתיחת תפריט"} aria-expanded={open} aria-controls="mobile-nav" onClick={() => setOpen(!open)}>{open ? <X className="size-5" /> : <Menu className="size-5" />}</Button>
        </div>
      </div>
      {open && (
        <nav id="mobile-nav" aria-label="ניווט נייד" className="border-t bg-background px-4 pb-4 md:hidden">
          {NAV.map(([href, label]) => <Link key={href} href={href} onClick={() => setOpen(false)} className="block border-b py-3 text-base">{label}</Link>)}
          <div className="mt-3 grid grid-cols-2 gap-2"><Button asChild variant="outline"><Link href="/login">כניסה</Link></Button><Button asChild><Link href="/quiz">בדיקת התאמה</Link></Button></div>
        </nav>
      )}
    </header>
  );
}
