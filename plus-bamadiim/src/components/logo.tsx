import { cn } from "@/lib/utils";

/** Original Plus Bamadiim mark: a plus sign built from chevron-cut geometric blocks. Not an official insignia. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={cn("size-9", className)} role="img" aria-label="פלוס במדים">
      <defs>
        <linearGradient id="pb-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#596B45" />
          <stop offset="1" stopColor="#34452F" />
        </linearGradient>
      </defs>
      <path d="M24 2 44 13.5v21L24 46 4 34.5v-21Z" fill="url(#pb-g)" />
      <path d="M24 6.5 40.5 16v16L24 41.5 7.5 32V16Z" fill="none" stroke="#A3B18A" strokeOpacity=".35" strokeWidth="1" />
      <path d="M20.5 13h7v7.5H35v7h-7.5V35h-7v-7.5H13v-7h7.5Z" fill="#fff" />
      <path d="M27.5 13 31 16.5v4h-3.5Z M20.5 35 17 31.5v-4h3.5Z" fill="#22C55E" />
    </svg>
  );
}

export function Logo({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="font-display text-lg font-extrabold tracking-tight">פלוס במדים</span>
          <span className="text-[10px] font-medium tracking-[0.2em] text-muted-foreground">PLUS BAMADIIM</span>
        </span>
      )}
    </span>
  );
}
