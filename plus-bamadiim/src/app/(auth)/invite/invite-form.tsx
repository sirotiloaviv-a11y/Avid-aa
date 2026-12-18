"use client";
import { useActionState } from "react";
import { acceptInviteAction } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";

export function InviteForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(acceptInviteAction, undefined);
  return (
    <form action={action} className="mt-6 space-y-4">
      <input type="hidden" name="token" value={token} />
      <Field label="סיסמה חדשה" htmlFor="password" hint="10 תווים לפחות, כולל אות וספרה"><Input id="password" name="password" type="password" autoComplete="new-password" dir="ltr" required /></Field>
      {state?.error && <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm text-red-700 dark:text-red-400">{state.error}</p>}
      <Button type="submit" size="lg" className="w-full" disabled={pending}>שמירה והתחברות</Button>
    </form>
  );
}
