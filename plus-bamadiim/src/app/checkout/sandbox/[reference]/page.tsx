import { notFound } from "next/navigation";
import { ShieldCheck, FlaskConical } from "lucide-react";
import { db } from "@/lib/db";
import { formatILS } from "@/lib/money";
import { Logo } from "@/components/logo";
import { SandboxPayButtons } from "./buttons";

export const dynamic = "force-dynamic";
export const metadata = { title: "עמוד תשלום — סביבת בדיקות", robots: { index: false } };

/**
 * Hosted-style SANDBOX payment page. It never asks for card details: a real provider's hosted page
 * replaces it once credentials are configured. Disabled entirely in production.
 */
export default async function SandboxCheckout({ params }: { params: Promise<{ reference: string }> }) {
  if (process.env.APP_ENV === "production") notFound();
  const { reference } = await params;
  const payment = await db.payment.findUnique({ where: { reference: decodeURIComponent(reference) }, include: { deal: { include: { plan: true, lead: true } } } });
  if (!payment || payment.provider !== "sandbox") notFound();
  return (
    <main className="flex min-h-dvh items-center justify-center bg-grid p-4">
      <div className="w-full max-w-md space-y-5 rounded-3xl border bg-card p-6 shadow-xl">
        <div className="flex items-center justify-between"><Logo /><span className="flex items-center gap-1 rounded-full bg-warning/15 px-2 py-1 text-xs font-semibold text-warning"><FlaskConical className="size-3.5" />Sandbox</span></div>
        <div>
          <h1 className="font-display text-xl font-bold">תשלום מאובטח</h1>
          <p className="text-sm text-muted-foreground">{payment.deal?.plan?.name ?? "מנוי"} · חיוב חודשי מתחדש</p>
        </div>
        <div className="rounded-2xl bg-secondary p-4">
          <div className="flex justify-between text-sm"><span>סכום לתשלום</span><span className="text-2xl font-bold tabular-nums">{formatILS(payment.amount.toString())}</span></div>
          <div className="mt-1 text-xs text-muted-foreground">כולל מע״מ {formatILS(payment.vatAmount?.toString() ?? "0")} · אסמכתא {payment.reference}</div>
        </div>
        {payment.status === "PENDING" ? (
          <SandboxPayButtons reference={payment.reference} />
        ) : (
          <p className="rounded-xl bg-secondary p-3 text-center text-sm">התשלום כבר עובד (סטטוס: {payment.status}).</p>
        )}
        <p className="flex items-start gap-2 text-[11px] text-muted-foreground"><ShieldCheck className="size-4 shrink-0" />זהו עמוד הדמיה של ספק הסליקה. לא מוזנים ולא נשמרים פרטי כרטיס. בחיבור לספק אמיתי (Cardcom / Tranzila) המשתמש יועבר לעמוד התשלום המאובטח שלו.</p>
      </div>
    </main>
  );
}
