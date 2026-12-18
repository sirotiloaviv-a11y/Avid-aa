import Link from "next/link";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main id="main" className="grid min-h-dvh place-items-center px-4 text-center">
      <div className="space-y-4">
        <Logo className="justify-center" />
        <h1 className="font-display text-5xl font-extrabold">404</h1>
        <p className="text-muted-foreground">העמוד שחיפשתם לא נמצא.</p>
        <Button asChild><Link href="/">חזרה לדף הבית</Link></Button>
      </div>
    </main>
  );
}
