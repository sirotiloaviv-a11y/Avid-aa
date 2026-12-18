import { cn } from "@/lib/utils";

export function Section({ id, eyebrow, title, muted, children, className }: { id?: string; eyebrow?: string; title: string; muted?: boolean; children: React.ReactNode; className?: string }) {
  return (
    <section id={id} aria-labelledby={id ? `${id}-h` : undefined} className={cn("scroll-mt-20 py-16 md:py-20", muted && "bg-secondary/50", className)}>
      <div className="mx-auto max-w-6xl px-4">
        {eyebrow && <p className="text-sm font-semibold text-primary">{eyebrow}</p>}
        <h2 id={id ? `${id}-h` : undefined} className="mb-8 mt-1 font-display text-3xl font-extrabold md:text-4xl">{title}</h2>
        {children}
      </div>
    </section>
  );
}

export function PageHero({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="border-b bg-olive-950 text-white">
      <div className="mx-auto max-w-6xl px-4 py-14"><h1 className="font-display text-4xl font-extrabold md:text-5xl">{title}</h1>{subtitle && <p className="mt-3 max-w-2xl text-olive-100/75">{subtitle}</p>}</div>
    </div>
  );
}

export function LegalDraft({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <>
      <PageHero title={title} subtitle={`עודכן לאחרונה: ${updated}`} />
      <div className="mx-auto max-w-3xl px-4 py-10">
        <div role="note" className="mb-8 rounded-xl border border-warning/50 bg-warning/10 p-4 text-sm"><b>טיוטה — דורשת בדיקה של עורך/ת דין ויועץ/ת פרטיות לפני פרסום.</b> המסמך נכתב כבסיס עבודה בלבד ואינו מהווה ייעוץ משפטי.</div>
        <article className="space-y-4 leading-relaxed [&_h2]:mt-8 [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-bold [&_li]:ms-5 [&_ul]:list-disc [&_ul]:space-y-1">{children}</article>
      </div>
    </>
  );
}
