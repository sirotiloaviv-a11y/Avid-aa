"use client";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Button } from "../ui/button";
import { Textarea, Select, Field } from "../ui/input";
import { Switch } from "../ui/misc";
import { useAct } from "../dash/use-act";
import { replyTicketAction, updateTicketAction } from "@/lib/actions/support";
import { STATUS_HE } from "@/lib/support-labels";

const TEMPLATES: Record<string, string[]> = {
  PAYMENT: ["בדקנו את החיוב. ניתן לראות את כל החשבוניות בפרופיל באפליקציה."],
  CANCELLATION: ["הביטול זמין בכל רגע: פרופיל ← המנוי שלי ← ביטול מנוי. אם תרצה/י, נוכל גם לבצע עבורך — רק כתוב/כתבי."],
  TECHNICAL: ["תודה על הדיווח! אפשר לנסות לרענן את האפליקציה או להתחבר מחדש. אם זה חוזר — נשמח לצילום מסך."],
  GENERAL: ["תודה שפנית אלינו! נחזור אליך בהקדם."],
};

export function TicketReplyBox({ ticketId, topic }: { ticketId: string; topic: string }) {
  const [body, setBody] = useState("");
  const [internal, setInternal] = useState(false);
  const [pending, act] = useAct();
  return (
    <Card><CardContent className="space-y-3 pt-5">
      <div className="flex flex-wrap gap-1">{(TEMPLATES[topic] ?? TEMPLATES.GENERAL).map((t) => <button key={t} className="rounded-full border px-2 py-0.5 text-xs hover:bg-accent" onClick={() => setBody(t)}>תבנית: {t.slice(0, 30)}…</button>)}</div>
      <Textarea aria-label="תשובה" rows={4} value={body} onChange={(e) => setBody(e.target.value)} placeholder={internal ? "הערה פנימית (הלקוח לא רואה)" : "תשובה ללקוח"} />
      <div className="flex items-center justify-between">
        <label className="flex items-center gap-2 text-sm"><Switch checked={internal} onCheckedChange={setInternal} aria-label="הערה פנימית" />הערה פנימית</label>
        <div className="flex gap-2">
          {!internal && <Button variant="outline" disabled={pending || !body.trim()} onClick={() => act(() => replyTicketAction(ticketId, body, false, "RESOLVED"), () => setBody(""))}>שליחה וסגירה כפתורה</Button>}
          <Button disabled={pending || !body.trim()} onClick={() => act(() => replyTicketAction(ticketId, body, internal), () => setBody(""))}>{internal ? "שמירת הערה" : "שליחה"}</Button>
        </div>
      </div>
    </CardContent></Card>
  );
}

export function TicketControls({ ticketId, status, assigneeId, urgent, staff }: { ticketId: string; status: string; assigneeId: string | null; urgent: boolean; staff: { id: string; name: string }[] }) {
  const [pending, act] = useAct();
  return (
    <Card><CardHeader><CardTitle>טיפול</CardTitle></CardHeader><CardContent className="space-y-3">
      <Field label="סטטוס" htmlFor="ts"><Select id="ts" value={status} disabled={pending} onChange={(e) => act(() => updateTicketAction(ticketId, { status: e.target.value }))}>{Object.entries(STATUS_HE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
      <Field label="מטפל" htmlFor="ta"><Select id="ta" value={assigneeId ?? ""} disabled={pending} onChange={(e) => act(() => updateTicketAction(ticketId, { assigneeId: e.target.value || null }))}><option value="">לא שובץ</option>{staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
      <label className="flex items-center justify-between text-sm">דחוף<Switch checked={urgent} disabled={pending} onCheckedChange={(v) => act(() => updateTicketAction(ticketId, { urgent: v }))} aria-label="דחוף" /></label>
      <Button variant="outline" className="w-full" disabled={pending || status === "ESCALATED"} onClick={() => act(() => updateTicketAction(ticketId, { status: "ESCALATED" }))}>העברה למנהל</Button>
    </CardContent></Card>
  );
}
