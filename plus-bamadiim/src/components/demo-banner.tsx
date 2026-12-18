import { FlaskConical } from "lucide-react";

export function DemoBanner() {
  if (process.env.APP_ENV !== "demo") return null;
  return (
    <div role="status" className="flex items-center justify-center gap-2 bg-warning/90 px-3 py-1 text-xs font-semibold text-olive-950">
      <FlaskConical className="size-3.5" aria-hidden />
      סביבת הדגמה — כל הנתונים פיקטיביים. אין חיובים או הודעות אמיתיים.
    </div>
  );
}
