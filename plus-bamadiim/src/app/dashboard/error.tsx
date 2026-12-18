"use client";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div role="alert" className="mx-auto mt-20 max-w-md rounded-2xl border bg-card p-8 text-center">
      <AlertTriangle className="mx-auto size-10 text-warning" />
      <h2 className="mt-3 text-lg font-semibold">משהו השתבש</h2>
      <p className="mt-1 text-sm text-muted-foreground">התקלה נרשמה. אפשר לנסות שוב.</p>
      <Button className="mt-4" onClick={reset}>נסו שוב</Button>
    </div>
  );
}
