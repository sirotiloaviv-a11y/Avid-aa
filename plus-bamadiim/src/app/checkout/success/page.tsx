import Link from "next/link";
import { CheckCircle2, Clock } from "lucide-react";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import { Logo } from "@/components/logo";
import { AutoRefresh } from "./auto-refresh";

export const dynamic = "force-dynamic";
export const metadata = { title: "התשלום התקבל", robots: { index: false } };

/** Shows status only (no personal/payment details) — the reference alone is not an auth token. */
export default async function Success({ searchParams }: { searchParams: Promise<{ ref?: string }> }) {
  const { ref } = await searchParams;
  const [payment, user] = await Promise.all([ref ? db.payment.findUnique({ where: { reference: ref }, select: { status: true, customerId: true } }) : null, getCurrentUser()]);
  const ok = payment?.status === "SUCCEEDED";
  const isOwner = user?.customerId && payment?.customerId === user.customerId;
  return (
    <main className="flex min-h-dvh items-center justify-center bg-grid p-4">
      <div className="w-full max-w-md space-y-5 rounded-3xl border bg-card p-8 text-center shadow-xl">
        <div className="flex justify-center"><Logo /></div>
        {ok ? <CheckCircle2 className="mx-auto size-16 text-success" /> : <Clock className="mx-auto size-16 text-warning" />}
        <h1 className="font-display text-2xl font-bold">{ok ? "ברוכים הבאים לפלוס! 🎉" : "מאמתים את התשלום..."}</h1>
        <p className="text-muted-foreground">{ok ? "התשלום אושר והמנוי הופעל. שלחנו אליך פרטי כניסה והמלווה שלך כבר שובץ." : "האישור מגיע ישירות מחברת הסליקה. העמוד יתעדכן אוטומטית."}</p>
        {!ok && <AutoRefresh />}
        {ok && (isOwner ? <Link href="/app/onboarding" className="block rounded-2xl bg-primary px-4 py-3 font-semibold text-primary-foreground">לשאלון ההיכרות</Link> : <Link href="/login" className="block rounded-2xl bg-primary px-4 py-3 font-semibold text-primary-foreground">כניסה לאפליקציה</Link>)}
      </div>
    </main>
  );
}
