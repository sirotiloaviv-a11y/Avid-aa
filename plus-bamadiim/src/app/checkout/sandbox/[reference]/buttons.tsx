"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { sandboxDecisionAction } from "./actions";

export function SandboxPayButtons({ reference }: { reference: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const go = (approve: boolean) => start(async () => {
    const r = await sandboxDecisionAction(reference, approve);
    if (r.ok) router.push(r.redirect); else toast.error(r.error);
  });
  return (
    <div className="grid gap-2">
      <Button size="lg" variant="success" disabled={pending} onClick={() => go(true)}>אישור תשלום (הדמיה)</Button>
      <Button size="lg" variant="outline" disabled={pending} onClick={() => go(false)}>הדמיית כרטיס שנדחה</Button>
    </div>
  );
}
