"use client";
import { useState, useTransition } from "react";
import { Bot, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { suggestObjectionResponseAction } from "@/lib/actions/ai";

export function ObjectionHelper() {
  const [q, setQ] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-3">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await suggestObjectionResponseAction(q); if (r.ok) setAnswer(r.data ?? ""); else toast.error(r.error); }); }}>
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder='לדוגמה: "ההורים שלי לא בטוחים"' aria-label="התנגדות" />
        <Button type="submit" disabled={pending || q.length < 2}>{pending ? <Loader2 className="animate-spin" /> : <Bot />}הצעה</Button>
      </form>
      {answer && <pre className="whitespace-pre-wrap rounded-xl bg-secondary p-3 font-sans text-sm">{answer}</pre>}
    </div>
  );
}
