import Link from "next/link";
import { SiteHeader } from "@/components/site/site-header";
import { Logo } from "@/components/logo";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main id="main" className="flex-1">{children}</main>
      <footer className="border-t bg-olive-950 text-olive-100/80">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 md:grid-cols-4">
          <div className="space-y-3 md:col-span-2">
            <span className="text-white [&_.text-muted-foreground]:text-olive-100/70"><Logo /></span>
            <p className="max-w-sm text-sm">מתגייסים עם חלומות. משתחררים עם פלוס.</p>
            <p className="max-w-md text-xs text-olive-100/60">פלוס במדים היא חברה פרטית ואינה קשורה לצה״ל או למשרד הביטחון. התכנים חינוכיים ואינם מהווים ייעוץ השקעות, ייעוץ מס או הבטחה לרווח.</p>
          </div>
          <nav aria-label="קישורים" className="grid gap-2 text-sm">
            <Link href="/plans" className="hover:text-white">מסלולים</Link><Link href="/about" className="hover:text-white">אודות</Link><Link href="/faq" className="hover:text-white">שאלות נפוצות</Link><Link href="/contact" className="hover:text-white">צור קשר</Link><Link href="/quiz" className="hover:text-white">בדיקת התאמה</Link>
          </nav>
          <nav aria-label="מידע משפטי" className="grid gap-2 text-sm">
            <Link href="/privacy" className="hover:text-white">מדיניות פרטיות</Link><Link href="/terms" className="hover:text-white">תנאי שימוש</Link><Link href="/cancellation" className="hover:text-white">מדיניות ביטול</Link><Link href="/accessibility" className="hover:text-white">הצהרת נגישות</Link>
          </nav>
        </div>
        <div className="border-t border-white/10 py-4 text-center text-xs text-olive-100/50">© {new Date().getFullYear()} פלוס במדים. כל הזכויות שמורות.</div>
      </footer>
    </div>
  );
}
