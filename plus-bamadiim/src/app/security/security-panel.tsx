"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Monitor, ShieldCheck, Smartphone } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Field } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { begin2faAction, confirm2faAction, disable2faAction, revokeSessionAction, revokeOtherSessionsAction } from "@/lib/actions/security";
import { formatDateTime } from "@/lib/utils";

type R = { ok: boolean; error?: string; message?: string };

export function SecurityPanel({ enabled, sessions, currentSessionId }: { enabled: boolean; currentSessionId: string; sessions: { id: string; userAgent: string | null; createdAt: string; lastSeenAt: string }[] }) {
  const [setup, setSetup] = useState<{ secret: string; url: string; pending: string } | null>(null);
  const [code, setCode] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const run = (p: Promise<R>, after?: () => void) => start(async () => { const r = await p; if (r.ok) { toast.success(r.message ?? "בוצע"); after?.(); router.refresh(); } else toast.error(r.error); });
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2 text-base"><ShieldCheck className="size-5 text-success" />אימות דו-שלבי (2FA)<Badge variant={enabled ? "success" : "muted"}>{enabled ? "מופעל" : "כבוי"}</Badge></CardTitle></CardHeader>
        <CardContent className="space-y-3 text-sm">
          {!enabled && !setup && <Button disabled={pending} onClick={() => start(async () => { const r = await begin2faAction(); if (r.ok && r.data) setSetup(r.data); else if (!r.ok) toast.error(r.error); })}>הפעלת אימות דו-שלבי</Button>}
          {setup && (
            <div className="space-y-3">
              <ol className="list-decimal space-y-1 pr-5">
                <li>פתחו אפליקציית אימות (Google Authenticator, Microsoft Authenticator, 1Password וכד׳).</li>
                <li>הוסיפו חשבון באמצעות <a href={setup.url} className="underline">קישור ההגדרה</a> או הקלידו את המפתח:</li>
              </ol>
              <code className="block select-all rounded-xl bg-secondary p-3 text-center font-mono tracking-widest" dir="ltr">{setup.secret.match(/.{1,4}/g)?.join(" ")}</code>
              <Field label="הקוד שמופיע באפליקציה" htmlFor="c"><Input id="c" inputMode="numeric" maxLength={6} dir="ltr" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" /></Field>
              <Button disabled={pending || code.length !== 6} onClick={() => run(confirm2faAction(setup.pending, code), () => { setSetup(null); setCode(""); })}>אימות והפעלה</Button>
            </div>
          )}
          {enabled && (
            <div className="flex items-end gap-2">
              <Field label="לביטול — הזינו קוד נוכחי" htmlFor="d"><Input id="d" inputMode="numeric" maxLength={6} dir="ltr" value={code} onChange={(e) => setCode(e.target.value)} /></Field>
              <Button variant="outline" disabled={pending || code.length !== 6} onClick={() => run(disable2faAction(code), () => setCode(""))}>ביטול 2FA</Button>
            </div>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="flex-row items-center justify-between"><CardTitle className="text-base">חיבורים פעילים</CardTitle><Button size="sm" variant="outline" disabled={pending || sessions.length < 2} onClick={() => run(revokeOtherSessionsAction())}>ניתוק כל השאר</Button></CardHeader>
        <CardContent>
          <ul className="divide-y text-sm">
            {sessions.map((s) => {
              const mobile = /iphone|android|mobile/i.test(s.userAgent ?? "");
              return (
                <li key={s.id} className="flex items-center gap-3 py-3">
                  {mobile ? <Smartphone className="size-5" /> : <Monitor className="size-5" />}
                  <div className="min-w-0 flex-1"><div className="truncate">{(s.userAgent ?? "דפדפן לא מזוהה").slice(0, 70)}</div><div className="text-xs text-muted-foreground">פעילות אחרונה {formatDateTime(s.lastSeenAt)}</div></div>
                  {s.id === currentSessionId ? <Badge variant="success">החיבור הנוכחי</Badge> : <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(revokeSessionAction(s.id))}>ניתוק</Button>}
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
