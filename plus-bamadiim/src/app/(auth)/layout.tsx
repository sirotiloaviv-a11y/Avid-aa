import Link from "next/link";
import { Logo } from "@/components/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Link href="/" aria-label="לדף הבית"><Logo /></Link>
        <main id="main" className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">{children}</main>
      </div>
      <div className="relative hidden overflow-hidden bg-olive-950 lg:block">
        <div className="absolute inset-0 bg-grid opacity-40" />
        <div className="absolute -left-24 top-1/4 size-96 rounded-full bg-olive-500/30 blur-3xl" />
        <div className="absolute bottom-0 right-0 size-80 rounded-full bg-success/10 blur-3xl" />
        <div className="relative flex h-full flex-col justify-end p-14 text-white">
          <p className="font-display text-4xl font-extrabold leading-tight">מתגייסים עם חלומות.<br /><span className="text-success">משתחררים עם פלוס.</span></p>
          <p className="mt-4 max-w-md text-olive-100/70">ליווי כלכלי אישי, ניהול תקציב וחיסכון ופיתוח מיומנויות דיגיטליות — כבר במהלך השירות.</p>
        </div>
      </div>
    </div>
  );
}
