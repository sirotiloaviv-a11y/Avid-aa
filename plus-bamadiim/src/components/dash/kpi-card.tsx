import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowUpLeft, TrendingDown, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";

export function KpiCard({ label, value, icon: Icon, href, delta, tone = "default", hint }: { label: string; value: string; icon?: LucideIcon; href?: string; delta?: number | null; tone?: "default" | "success" | "danger" | "warning"; hint?: string }) {
  const inner = (
    <div className={cn("group relative h-full overflow-hidden rounded-2xl border bg-card p-4 transition-all", href && "hover:-translate-y-0.5 hover:shadow-lg")}>
      <div className="absolute -left-6 -top-6 size-20 rounded-full bg-olive-500/5 transition-transform group-hover:scale-125" aria-hidden />
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        {Icon && (
          <span className={cn("flex size-8 items-center justify-center rounded-xl", tone === "success" ? "bg-success/10 text-success" : tone === "danger" ? "bg-danger/10 text-danger" : tone === "warning" ? "bg-warning/10 text-warning" : "bg-olive-100 text-olive-600 dark:bg-olive-700 dark:text-olive-100")}>
            <Icon className="size-4" aria-hidden />
          </span>
        )}
      </div>
      <div className="mt-2 font-display text-2xl font-bold tracking-tight tabular-nums" dir="ltr" style={{ textAlign: "right" }}>{value}</div>
      <div className="mt-1 flex items-center gap-2 text-xs">
        {delta != null && Number.isFinite(delta) && (
          <span className={cn("inline-flex items-center gap-0.5 font-medium", delta >= 0 ? "text-success" : "text-danger")}>
            {delta >= 0 ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />}
            {Math.abs(delta).toFixed(1)}%
          </span>
        )}
        {hint && <span className="text-muted-foreground">{hint}</span>}
        {href && <ArrowUpLeft className="mr-auto size-3.5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />}
      </div>
    </div>
  );
  return href ? <Link href={href} aria-label={`${label}: ${value} — לפירוט`}>{inner}</Link> : inner;
}
