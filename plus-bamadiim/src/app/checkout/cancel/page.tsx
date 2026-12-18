import Link from "next/link";
import { XCircle } from "lucide-react";
import { Logo } from "@/components/logo";

export const metadata = { title: "התשלום לא הושלם", robots: { index: false } };

export default async function Cancel({ searchParams }: { searchParams: Promise<{ declined?: string }> }) {
  const { declined } = await searchParams;
  return (
    <main className="flex min-h-dvh items-center justify-center bg-grid p-4">
      <div className="w-full max-w-md space-y-5 rounded-3xl border bg-card p-8 text-center shadow-xl">
        <div className="flex justify-center"><Logo /></div>
        <XCircle className="mx-auto size-16 text-danger" />
        <h1 className="font-display text-2xl font-bold">{declined ? "התשלום נדחה" : "התשלום בוטל"}</h1>
        <p className="text-muted-foreground">לא בוצע חיוב. אפשר לנסות שוב או לפנות אלינו ונשמח לעזור.</p>
        <div className="grid gap-2"><Link href="/app/subscribe" className="rounded-2xl bg-primary px-4 py-3 font-semibold text-primary-foreground">לנסות שוב</Link><Link href="/contact" className="text-sm text-muted-foreground underline">יצירת קשר</Link></div>
      </div>
    </main>
  );
}
