"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

type R = { ok: boolean; error?: string; message?: string; data?: unknown };

/** Run a server action with toast feedback + refresh. Returns [pending, act]. */
export function useAct() {
  const [pending, start] = useTransition();
  const router = useRouter();
  const act = <T extends R>(p: () => Promise<T>, after?: (r: T) => void) =>
    start(async () => {
      const r = await p();
      if (r.ok) { if (r.message) toast.success(r.message); after?.(r); router.refresh(); }
      else toast.error(r.error ?? "שגיאה");
    });
  return [pending, act] as const;
}
