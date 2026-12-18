"use client";
import { useActionState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { registerAction } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";

export function RegisterForm({ plan }: { plan?: string }) {
  const [state, action, pending] = useActionState(registerAction, undefined);
  const fe = state?.fieldErrors ?? {};
  return (
    <form action={action} className="mt-6 space-y-3" noValidate>
      <input type="hidden" name="planSlug" value={plan ?? ""} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="שם פרטי" htmlFor="firstName" error={fe.firstName}><Input id="firstName" name="firstName" autoComplete="given-name" required /></Field>
        <Field label="שם משפחה" htmlFor="lastName" error={fe.lastName}><Input id="lastName" name="lastName" autoComplete="family-name" required /></Field>
      </div>
      <Field label="אימייל" htmlFor="email" error={fe.email}><Input id="email" name="email" type="email" autoComplete="email" dir="ltr" required /></Field>
      <Field label="טלפון נייד" htmlFor="phone" error={fe.phone}><Input id="phone" name="phone" type="tel" autoComplete="tel" dir="ltr" placeholder="050-0000000" required /></Field>
      <Field label="סיסמה" htmlFor="password" error={fe.password} hint="10 תווים לפחות, כולל אות וספרה"><Input id="password" name="password" type="password" autoComplete="new-password" dir="ltr" required /></Field>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="terms" className="mt-1 accent-olive-500" required />
        <span>קראתי ואני מסכים/ה ל<Link href="/terms" className="underline">תנאי השימוש</Link> ול<Link href="/privacy" className="underline">מדיניות הפרטיות</Link></span></label>
      {fe.terms && <p className="text-xs text-danger">{fe.terms}</p>}
      <label className="flex items-start gap-2 text-sm text-muted-foreground"><input type="checkbox" name="marketing" className="mt-1 accent-olive-500" /><span>אשמח לקבל טיפים ועדכונים (לא חובה)</span></label>
      {state?.error && <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm text-red-700 dark:text-red-400">{state.error}</p>}
      <Button type="submit" size="lg" className="w-full" disabled={pending}>{pending && <Loader2 className="animate-spin" />}יצירת חשבון והמשך לבחירת מסלול</Button>
    </form>
  );
}
