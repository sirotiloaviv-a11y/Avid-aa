"use client";
import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "../ui/button";
import { Input, Textarea, Field } from "../ui/input";

export type Utm = { source?: string; medium?: string; campaign?: string };

/** Public lead form → /api/leads → CRM (auto-assigned). Consent is explicit and recorded. */
export function LeadForm({ utm, planSlug, quiz, compact = false, cta = "שלחו לי פרטים" }: { utm?: Utm; planSlug?: string; quiz?: Record<string, string | number | string[]>; compact?: boolean; cta?: string }) {
  const [f, setF] = useState({ firstName: "", lastName: "", phone: "", email: "", goals: "", marketingConsent: false, privacyConsent: false, website: "" });
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!f.privacyConsent) return setError("יש לאשר את מדיניות הפרטיות");
    setState("sending");
    try {
      const res = await fetch("/api/leads", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...f, privacyConsent: true, planSlug, quiz, utm }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { setError(j.error ?? "השליחה נכשלה, נסו שוב"); setState("idle"); return; }
      setState("done");
    } catch { setError("אין חיבור. נסו שוב."); setState("idle"); }
  }
  if (state === "done") return (
    <div role="status" className="flex flex-col items-center gap-2 rounded-2xl border bg-card p-6 text-center">
      <CheckCircle2 className="size-10 text-success" />
      <div className="text-lg font-semibold">תודה! קיבלנו את הפרטים</div>
      <p className="text-sm text-muted-foreground">נציג/ה מהצוות יחזרו אליכם בהקדם. אין התחייבות.</p>
    </div>
  );
  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      <div className="grid grid-cols-2 gap-2">
        <Field label="שם פרטי" htmlFor="lf-fn"><Input id="lf-fn" required autoComplete="given-name" value={f.firstName} onChange={(e) => setF({ ...f, firstName: e.target.value })} /></Field>
        <Field label="שם משפחה" htmlFor="lf-ln"><Input id="lf-ln" required autoComplete="family-name" value={f.lastName} onChange={(e) => setF({ ...f, lastName: e.target.value })} /></Field>
      </div>
      <Field label="טלפון" htmlFor="lf-ph"><Input id="lf-ph" required type="tel" inputMode="tel" dir="ltr" autoComplete="tel" placeholder="050-0000000" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
      {!compact && <Field label="אימייל (רשות)" htmlFor="lf-em"><Input id="lf-em" type="email" dir="ltr" autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>}
      {!compact && <Field label="מה הייתם רוצים להשיג? (רשות)" htmlFor="lf-g"><Textarea id="lf-g" rows={2} value={f.goals} onChange={(e) => setF({ ...f, goals: e.target.value })} /></Field>}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} />
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 size-4 accent-[var(--primary)]" checked={f.privacyConsent} onChange={(e) => setF({ ...f, privacyConsent: e.target.checked })} required /><span>קראתי ואני מסכים/ה ל<Link href="/privacy" className="underline">מדיניות הפרטיות</Link> ול<Link href="/terms" className="underline">תנאי השימוש</Link> *</span></label>
      <label className="flex items-start gap-2 text-sm text-muted-foreground"><input type="checkbox" className="mt-1 size-4 accent-[var(--primary)]" checked={f.marketingConsent} onChange={(e) => setF({ ...f, marketingConsent: e.target.checked })} /><span>אשמח לקבל עדכונים ותוכן שיווקי (אפשר להסיר בכל עת)</span></label>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <Button type="submit" size="lg" className="w-full" disabled={state === "sending"}>{state === "sending" && <Loader2 className="size-4 animate-spin" />}{cta}</Button>
      <p className="text-center text-xs text-muted-foreground">לא נבקש מידע צבאי, יחידה או מיקום בסיס.</p>
    </form>
  );
}
