import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { can } from "@/lib/rbac";
import { getCurrentUser } from "@/lib/session";
import { Logo } from "@/components/logo";
import { LeadForm } from "@/components/site/lead-form";

export const dynamic = "force-dynamic";

type P = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> };

async function load(slug: string, preview: boolean) {
  const page = await db.landingPage.findUnique({ where: { slug } });
  if (!page) return null;
  if (page.isPublished) return page;
  // Drafts are visible only to signed-in marketing staff in preview mode.
  if (!preview) return null;
  const user = await getCurrentUser();
  return user && can(user, "marketing.read") ? page : null;
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { slug } = await params;
  const page = await db.landingPage.findUnique({ where: { slug } });
  if (!page?.isPublished) return { title: "דף לא נמצא", robots: { index: false } };
  return { title: page.title, description: page.subheadline ?? page.headline };
}

export default async function LandingPage({ params, searchParams }: P) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const page = await load(slug, sp.preview === "1");
  if (!page) notFound();
  const clip = (v?: string) => (v ? v.slice(0, 80) : undefined);
  const utm = { source: clip(sp.utm_source), medium: clip(sp.utm_medium), campaign: clip(sp.utm_campaign) };
  return (
    <main id="main" className="min-h-dvh bg-background">
      {!page.isPublished && <div className="bg-warning/20 py-2 text-center text-sm">תצוגה מקדימה — טיוטה שטרם אושרה לפרסום</div>}
      <div className="mx-auto grid max-w-5xl gap-10 px-4 py-10 md:grid-cols-2 md:py-16">
        <div className="space-y-5">
          <Logo />
          <h1 className="font-display text-4xl font-extrabold leading-tight md:text-5xl">{page.headline}</h1>
          {page.subheadline && <p className="text-lg text-muted-foreground">{page.subheadline}</p>}
          <ul className="space-y-2 text-sm">
            {["ליווי כלכלי אישי עם מלווה קבוע", "ניהול תקציב, חיסכון ויעדים באפליקציה", "מסלולי למידה של מיומנויות דיגיטליות", "ביטול בכל עת, בלי התחייבות"].map((b) => <li key={b} className="flex gap-2"><span className="text-success" aria-hidden>✓</span>{b}</li>)}
          </ul>
          <p className="text-xs text-muted-foreground">התכנים הם חינוכיים ואינם מהווים ייעוץ השקעות או הבטחה לרווח.</p>
        </div>
        <div className="rounded-2xl border bg-card p-5 shadow-sm"><h2 className="mb-3 text-lg font-semibold">בדיקת התאמה בחינם</h2><LeadForm utm={utm} /></div>
      </div>
    </main>
  );
}
