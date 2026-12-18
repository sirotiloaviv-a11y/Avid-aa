import Link from "next/link";
import { RegisterForm } from "./register-form";

export const metadata = { title: "הרשמה" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ plan?: string }> }) {
  const { plan } = await searchParams;
  return (
    <>
      <h1 className="font-display text-3xl font-bold">מצטרפים לפלוס</h1>
      <p className="mt-2 text-sm text-muted-foreground">יוצרים חשבון, בוחרים מסלול ומתחילים. בלי שאלות על השירות הצבאי.</p>
      <RegisterForm plan={plan} />
      <p className="mt-6 text-center text-sm text-muted-foreground">כבר יש לך חשבון? <Link href="/login" className="font-medium text-primary underline dark:text-olive-300">התחברות</Link></p>
    </>
  );
}
