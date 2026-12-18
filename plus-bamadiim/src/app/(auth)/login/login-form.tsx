"use client";
import { useActionState } from "react";
import { Loader2, ShieldCheck } from "lucide-react";
import { loginAction } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, undefined);
  return (
    <form action={action} className="mt-8 space-y-4" noValidate>
      <Field label="אימייל" htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="email" required defaultValue={state?.email} dir="ltr" />
      </Field>
      <Field label="סיסמה" htmlFor="password">
        <Input id="password" name="password" type="password" autoComplete="current-password" required dir="ltr" />
      </Field>
      {state?.needs2fa && (
        <Field label="קוד אימות דו-שלבי" htmlFor="code" hint="הקוד בן 6 הספרות מאפליקציית האימות">
          <div className="relative">
            <ShieldCheck className="absolute right-3 top-3 size-4 text-success" aria-hidden />
            <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} className="pr-9 tracking-[0.4em]" dir="ltr" autoFocus />
          </div>
        </Field>
      )}
      {state?.error && <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm text-red-700 dark:text-red-400">{state.error}</p>}
      <Button type="submit" className="w-full" size="lg" disabled={pending}>{pending && <Loader2 className="animate-spin" />}התחברות</Button>
    </form>
  );
}
