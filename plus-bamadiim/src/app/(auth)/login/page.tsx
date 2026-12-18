import Link from "next/link";
import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "התחברות" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ invited?: string }> }) {
  const sp = await searchParams;
  return (
    <div>
      <h1 className="font-display text-3xl font-bold">ברוכים השבים</h1>
      <p className="mt-1 text-sm text-muted-foreground">התחברו לחשבון פלוס במדים שלכם</p>
      {sp.invited && <p className="mt-4 rounded-xl bg-success/10 p-3 text-sm text-green-700 dark:text-green-400">הסיסמה נשמרה. אפשר להתחבר.</p>}
      <LoginForm />
      <p className="mt-6 text-center text-sm text-muted-foreground">עדיין לא הצטרפתם? <Link href="/register" className="font-medium text-foreground underline">להרשמה</Link></p>
    </div>
  );
}
