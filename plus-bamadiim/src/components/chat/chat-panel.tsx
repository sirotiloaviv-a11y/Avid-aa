"use client";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Check, CheckCheck, Mic, Paperclip, Search, Send, Square, FileText, SmilePlus, X } from "lucide-react";
import { useEvents } from "../shell/use-events";
import { Avatar } from "../ui/misc";
import { Button } from "../ui/button";
import { loadChatAction, sendChatMessageAction, sendChatFileAction, markChatReadAction, reactAction, typingAction, fileUrlAction } from "@/lib/actions/coaching";
import type { ChatMessage } from "@/lib/chat";
import { cn, formatTime, relativeTime } from "@/lib/utils";

export type ConversationSummary = { id: string; title: string; others: { id: string; firstName: string; lastName: string; avatarUrl: string | null }[]; last: { body: string | null; kind: string; at: string } | null; unread: number };
const EMOJI = ["👍", "❤️", "😂", "🎉", "🙏", "💪"];

function Attachment({ file, kind }: { file: NonNullable<ChatMessage["file"]>; kind: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    fileUrlAction(file.id).then((r) => { if (on && r.ok) setUrl(r.data as string); });
    return () => { on = false; };
  }, [file.id]);
  if (!url) return <div className="skeleton h-12 w-40 rounded-xl" />;
  // eslint-disable-next-line @next/next/no-img-element
  if (kind === "IMAGE") return <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={file.name} className="max-h-56 rounded-xl" /></a>;
  if (kind === "VOICE") return <audio controls src={url} className="h-10 max-w-60" aria-label="הודעה קולית" />;
  return <a href={url} className="flex items-center gap-2 underline" target="_blank" rel="noreferrer"><FileText className="size-4" />{file.name}</a>;
}

function Who({ c, size = "size-9" }: { c: ConversationSummary; size?: string }) {
  const o = c.others[0];
  return <Avatar src={o?.avatarUrl} first={o?.firstName ?? c.title} last={o?.lastName} className={size} />;
}

export function ChatPanel({ meId, conversations: initial, initialId, compact = false }: { meId: string; conversations: ConversationSummary[]; initialId?: string; compact?: boolean }) {
  const [convs, setConvs] = useState(initial);
  const [activeId, setActiveId] = useState<string | undefined>(initialId ?? (compact ? initial[0]?.id : undefined));
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [readBy, setReadBy] = useState<Record<string, string | null>>({});
  const [text, setText] = useState("");
  const [typing, setTyping] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [searching, setSearching] = useState(false);
  const [recording, setRecording] = useState<MediaRecorder | null>(null);
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const endRef = useRef<HTMLDivElement>(null);
  const lastTyping = useRef(0);
  const active = convs.find((c) => c.id === activeId);

  const load = useCallback(async (id: string, query?: string) => {
    const r = await loadChatAction(id, query);
    if (r.ok && r.data) { setMessages(r.data.messages); setReadBy(r.data.readBy); }
    if (!query) {
      await markChatReadAction(id);
      setConvs((cs) => cs.map((c) => (c.id === id ? { ...c, unread: 0 } : c)));
    }
  }, []);

  useEffect(() => { if (activeId) void load(activeId); }, [activeId, load]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages.length]);

  useEvents((e) => {
    if (e.type === "chat.message") {
      const cid = e.conversationId as string;
      if (cid === activeId && !searching) void load(cid);
      else if (e.senderId !== meId) setConvs((cs) => cs.map((c) => (c.id === cid ? { ...c, unread: c.unread + 1, last: { body: "הודעה חדשה", kind: "TEXT", at: new Date().toISOString() } } : c)));
    }
    if (e.type === "chat.typing" && e.conversationId === activeId && e.userId !== meId) {
      setTyping(e.userId as string);
      setTimeout(() => setTyping(null), 3000);
    }
    if (e.type === "chat.read" && e.conversationId === activeId) setReadBy((r) => ({ ...r, [e.userId as string]: new Date().toISOString() }));
  });

  const send = () => {
    const body = text.trim();
    if (!body || !activeId) return;
    setText("");
    const temp: ChatMessage = { id: `tmp-${Date.now()}`, senderId: meId, kind: "TEXT", body, file: null, reactions: {}, createdAt: new Date().toISOString() };
    setMessages((m) => [...m, temp]);
    start(async () => {
      const r = await sendChatMessageAction(activeId, body);
      if (!r.ok) { toast.error(r.error); setMessages((m) => m.filter((x) => x.id !== temp.id)); }
      else void load(activeId);
    });
  };
  const upload = async (file: File | Blob, name?: string) => {
    if (!activeId) return;
    const fd = new FormData();
    fd.set("conversationId", activeId);
    fd.set("file", file instanceof File ? file : new File([file], name ?? "voice.webm", { type: file.type }));
    const r = await sendChatFileAction(fd);
    if (r.ok) void load(activeId); else toast.error(r.error);
  };
  const toggleRecord = async () => {
    if (recording) { recording.stop(); setRecording(null); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream, { mimeType: "audio/webm" });
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = () => { stream.getTracks().forEach((t) => t.stop()); void upload(new Blob(chunks, { type: "audio/webm" }), "voice.webm"); };
      rec.start();
      setRecording(rec);
    } catch { toast.error("אין הרשאה למיקרופון"); }
  };
  const otherRead = (iso: string) => Object.entries(readBy).some(([uid, at]) => uid !== meId && at && at >= iso);

  return (
    <div className={cn("flex overflow-hidden rounded-2xl border bg-card", compact ? "h-[calc(100dvh-13rem)]" : "h-[calc(100dvh-10rem)]")}>
      {!compact && (
        <aside className={cn("w-full shrink-0 border-l md:w-72", activeId && "hidden md:block")} aria-label="רשימת שיחות">
          <div className="border-b p-3 font-semibold">שיחות</div>
          <ul className="max-h-full overflow-y-auto">
            {convs.map((c) => (
              <li key={c.id}>
                <button onClick={() => { setActiveId(c.id); setSearching(false); setQ(""); }} className={cn("flex w-full items-center gap-3 p-3 text-right hover:bg-accent", c.id === activeId && "bg-accent")}>
                  <Who c={c} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{c.title}</div>
                    <div className="truncate text-xs text-muted-foreground">{c.last ? (c.last.kind === "TEXT" || c.last.kind === "SYSTEM" ? c.last.body : c.last.kind === "VOICE" ? "🎤 הודעה קולית" : "📎 קובץ") : "אין הודעות"}</div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    {c.last && <span className="text-[10px] text-muted-foreground">{relativeTime(c.last.at)}</span>}
                    {c.unread > 0 && <span className="rounded-full bg-success px-1.5 text-[10px] font-bold text-white" aria-label={`${c.unread} לא נקראו`}>{c.unread}</span>}
                  </div>
                </button>
              </li>
            ))}
            {!convs.length && <li className="p-6 text-center text-sm text-muted-foreground">אין שיחות עדיין</li>}
          </ul>
        </aside>
      )}
      {active ? (
        <section className="flex min-w-0 flex-1 flex-col" aria-label={`שיחה עם ${active.title}`}>
          <header className="flex items-center gap-2 border-b p-3">
            {!compact && <button className="md:hidden" onClick={() => setActiveId(undefined)} aria-label="חזרה לרשימה"><X className="size-5" /></button>}
            <Who c={active} size="size-8" />
            <div className="flex-1">
              <div className="text-sm font-semibold">{active.title}</div>
              <div className="h-4 text-[11px] text-success" aria-live="polite">{typing ? "מקליד/ה..." : ""}</div>
            </div>
            {searching ? (
              <form onSubmit={(e) => { e.preventDefault(); void load(active.id, q); }} className="flex items-center gap-1">
                <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} aria-label="חיפוש בשיחה" className="h-8 w-36 rounded-lg border bg-background px-2 text-xs" placeholder="חיפוש..." />
                <Button size="icon" variant="ghost" type="button" aria-label="סגירת חיפוש" onClick={() => { setSearching(false); setQ(""); void load(active.id); }}><X className="size-4" /></Button>
              </form>
            ) : (
              <Button size="icon" variant="ghost" aria-label="חיפוש בשיחה" onClick={() => setSearching(true)}><Search className="size-4" /></Button>
            )}
          </header>
          <div className="flex-1 space-y-3 overflow-y-auto bg-grid p-3" role="log" aria-live="polite">
            {messages.map((m) => {
              const mine = m.senderId === meId;
              return (
                <div key={m.id} className={cn("group flex", mine ? "justify-start" : "justify-end")}>
                  <div className={cn("relative max-w-[80%] rounded-2xl px-3 py-2 text-sm shadow-sm", m.kind === "SYSTEM" ? "bg-secondary italic text-muted-foreground" : mine ? "rounded-br-sm bg-primary text-primary-foreground" : "rounded-bl-sm border bg-card")}>
                    {m.file ? <Attachment file={m.file} kind={m.kind} /> : <p className="whitespace-pre-wrap break-words">{m.body}</p>}
                    <div className={cn("mt-1 flex items-center gap-1 text-[10px]", mine ? "text-primary-foreground/70" : "text-muted-foreground")}>
                      {formatTime(m.createdAt)}
                      {mine && (otherRead(m.createdAt) ? <CheckCheck className="size-3 text-success" aria-label="נקרא" /> : <Check className="size-3" aria-label="נשלח" />)}
                    </div>
                    {Object.keys(m.reactions).length > 0 && (
                      <div className="absolute -bottom-3 left-2 flex gap-0.5 rounded-full border bg-card px-1 text-xs text-foreground">
                        {Object.entries(m.reactions).map(([e, u]) => <span key={e}>{e}{u.length > 1 ? u.length : ""}</span>)}
                      </div>
                    )}
                    {!m.id.startsWith("tmp") && m.kind !== "SYSTEM" && (
                      <button className="absolute -top-2 right-full mr-1 rounded-full border bg-card p-1 text-foreground opacity-0 group-hover:opacity-100 focus:opacity-100" aria-label="הוספת תגובה" onClick={() => setPickerFor(pickerFor === m.id ? null : m.id)}><SmilePlus className="size-3" /></button>
                    )}
                    {pickerFor === m.id && (
                      <div className="absolute -top-9 z-10 flex gap-1 rounded-full border bg-card p-1 shadow">
                        {EMOJI.map((e) => <button key={e} aria-label={`תגובה ${e}`} onClick={async () => { setPickerFor(null); await reactAction(m.id, e); void load(active.id); }}>{e}</button>)}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            {!messages.length && <div className="p-8 text-center text-sm text-muted-foreground">{searching ? "לא נמצאו הודעות" : "כתבו הודעה ראשונה 👋"}</div>}
            <div ref={endRef} />
          </div>
          <form className="flex items-end gap-2 border-t p-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
            <label className="cursor-pointer rounded-xl p-2 hover:bg-accent" aria-label="צירוף קובץ או תמונה">
              <Paperclip className="size-5" />
              <input type="file" className="sr-only" accept="image/png,image/jpeg,image/webp,application/pdf" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ""; }} />
            </label>
            <textarea
              value={text} rows={1} aria-label="הודעה" placeholder="כתבו הודעה..."
              onChange={(e) => { setText(e.target.value); if (Date.now() - lastTyping.current > 2500 && activeId) { lastTyping.current = Date.now(); void typingAction(activeId); } }}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
              className="max-h-32 min-h-10 flex-1 resize-none rounded-xl border bg-background px-3 py-2 text-sm"
            />
            <Button type="button" size="icon" variant={recording ? "destructive" : "ghost"} onClick={toggleRecord} aria-label={recording ? "עצירת הקלטה ושליחה" : "הקלטת הודעה קולית"}>{recording ? <Square className="size-4" /> : <Mic className="size-5" />}</Button>
            <Button type="submit" size="icon" disabled={pending || !text.trim()} aria-label="שליחה"><Send className="size-4" /></Button>
          </form>
        </section>
      ) : (
        !compact && <div className="hidden flex-1 items-center justify-center text-sm text-muted-foreground md:flex">בחרו שיחה מהרשימה</div>
      )}
      {compact && !active && <div className="flex flex-1 items-center justify-center p-6 text-center text-sm text-muted-foreground">המלווה שלך ישובץ אחרי התשלום הראשון, והשיחה תופיע כאן.</div>}
    </div>
  );
}
