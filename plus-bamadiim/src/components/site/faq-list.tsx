import { ChevronDown } from "lucide-react";
import { FAQ } from "@/lib/site-content";

export function FaqList({ limit }: { limit?: number }) {
  return (
    <div className="divide-y rounded-2xl border bg-card">
      {FAQ.slice(0, limit ?? FAQ.length).map((f) => (
        <details key={f.q} className="group p-5">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">{f.q}<ChevronDown className="size-4 shrink-0 transition group-open:rotate-180" aria-hidden /></summary>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{f.a}</p>
        </details>
      ))}
    </div>
  );
}

export function faqJsonLd() {
  return { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) };
}
