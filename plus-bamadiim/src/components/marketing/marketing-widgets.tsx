"use client";
import { useMemo, useState } from "react";
import { Pencil, Plus, Copy, Sparkles, Trash2, CheckCircle2, ExternalLink, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../ui/card";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Input, Textarea, Field, Select } from "../ui/input";
import { Switch } from "../ui/misc";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "../ui/dialog";
import { useAct } from "../dash/use-act";
import { saveCampaignAction, saveContentAction, deleteContentAction, aiContentIdeasAction, saveLandingPageAction, publishLandingPageAction } from "@/lib/actions/marketing";
import { SOURCE_LABEL } from "@/lib/crm";

const SOURCES = Object.keys(SOURCE_LABEL) as (keyof typeof SOURCE_LABEL)[];
const UTM_SOURCE: Record<string, string> = { INSTAGRAM: "instagram", TIKTOK: "tiktok", FACEBOOK: "facebook", GOOGLE_ADS: "google", YOUTUBE: "youtube", WHATSAPP: "whatsapp", REFERRAL: "referral" };

type Campaign = { id: string; name: string; source: string; budget: number; utmCampaign: string; startsAt: string; endsAt: string; isActive: boolean };

export function CampaignDialog({ campaign }: { campaign: Campaign | null }) {
  const empty: Campaign = { id: "", name: "", source: "INSTAGRAM", budget: 0, utmCampaign: "", startsAt: new Date().toISOString().slice(0, 10), endsAt: "", isActive: true };
  const [c, setC] = useState<Campaign>(campaign ?? empty);
  const [open, setOpen] = useState(false);
  const [pending, act] = useAct();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{campaign ? <Button size="icon" variant="ghost" aria-label="עריכת קמפיין"><Pencil className="size-4" /></Button> : <Button size="sm"><Plus className="size-4" />קמפיין חדש</Button>}</DialogTrigger>
      <DialogContent side="right">
        <DialogHeader><DialogTitle>{campaign ? "עריכת קמפיין" : "קמפיין חדש"}</DialogTitle><DialogDescription>הקמפיין משמש לשיוך לידים דרך utm_campaign. לא מתבצעת רכישת מדיה מהמערכת.</DialogDescription></DialogHeader>
        <div className="space-y-3">
          <Field label="שם" htmlFor="cn"><Input id="cn" value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} /></Field>
          <Field label="ערוץ" htmlFor="cs"><Select id="cs" value={c.source} onChange={(e) => setC({ ...c, source: e.target.value })}>{SOURCES.map((s) => <option key={s} value={s}>{SOURCE_LABEL[s]}</option>)}</Select></Field>
          <Field label="תקציב (₪)" htmlFor="cb"><Input id="cb" type="number" min={0} value={c.budget} onChange={(e) => setC({ ...c, budget: Number(e.target.value) })} /></Field>
          <Field label="utm_campaign" htmlFor="cu" hint="אותיות לטיניות קטנות, ספרות, - ו-_"><Input id="cu" dir="ltr" value={c.utmCampaign} onChange={(e) => setC({ ...c, utmCampaign: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="התחלה" htmlFor="cst"><Input id="cst" type="date" value={c.startsAt} onChange={(e) => setC({ ...c, startsAt: e.target.value })} /></Field>
            <Field label="סיום" htmlFor="cen"><Input id="cen" type="date" value={c.endsAt} onChange={(e) => setC({ ...c, endsAt: e.target.value })} /></Field>
          </div>
          <label className="flex items-center justify-between text-sm">פעיל<Switch checked={c.isActive} onCheckedChange={(v) => setC({ ...c, isActive: v })} aria-label="פעיל" /></label>
          <Button className="w-full" disabled={pending} onClick={() => act(() => saveCampaignAction(campaign?.id ?? null, { name: c.name, source: c.source, budget: c.budget, utmCampaign: c.utmCampaign, startsAt: c.startsAt, endsAt: c.endsAt || undefined, isActive: c.isActive }), () => { setOpen(false); if (!campaign) setC(empty); })}>שמירה</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function UtmBuilder({ base, campaigns }: { base: string; campaigns: { utm: string; name: string; source: string }[] }) {
  const [path, setPath] = useState("/quiz");
  const [campaign, setCampaign] = useState(campaigns[0]?.utm ?? "");
  const [medium, setMedium] = useState("social");
  const [content, setContent] = useState("");
  const src = campaigns.find((c) => c.utm === campaign)?.source ?? "OTHER";
  const url = useMemo(() => {
    try {
      const u = new URL(path || "/", base);
      if (campaign) { u.searchParams.set("utm_source", UTM_SOURCE[src] ?? src.toLowerCase()); u.searchParams.set("utm_medium", medium); u.searchParams.set("utm_campaign", campaign); }
      if (content) u.searchParams.set("utm_content", content);
      return u.toString();
    } catch { return ""; }
  }, [base, path, campaign, medium, content, src]);
  return (
    <Card>
      <CardHeader><CardTitle>בונה קישורי UTM</CardTitle><CardDescription>לידים שנכנסים מהקישור משויכים אוטומטית לקמפיין.</CardDescription></CardHeader>
      <CardContent className="space-y-3">
        <Field label="דף יעד" htmlFor="up"><Select id="up" value={path} onChange={(e) => setPath(e.target.value)}>{["/", "/quiz", "/plans", "/contact"].map((p) => <option key={p} value={p}>{p}</option>)}</Select></Field>
        <Field label="קמפיין" htmlFor="uc"><Select id="uc" value={campaign} onChange={(e) => setCampaign(e.target.value)}>{campaigns.map((c) => <option key={c.utm} value={c.utm}>{c.name}</option>)}</Select></Field>
        <Field label="utm_medium" htmlFor="um"><Select id="um" value={medium} onChange={(e) => setMedium(e.target.value)}>{["social", "cpc", "story", "reel", "email", "referral"].map((m) => <option key={m}>{m}</option>)}</Select></Field>
        <Field label="utm_content (רשות)" htmlFor="uco"><Input id="uco" dir="ltr" value={content} onChange={(e) => setContent(e.target.value.replace(/[^a-zA-Z0-9_-]/g, ""))} /></Field>
        <div className="break-all rounded-lg bg-secondary p-2 font-mono text-xs" dir="ltr">{url || "—"}</div>
        <Button className="w-full" variant="outline" disabled={!url} onClick={() => navigator.clipboard.writeText(url).then(() => toast.success("הקישור הועתק"))}><Copy className="size-4" />העתקה</Button>
      </CardContent>
    </Card>
  );
}

const STATUS: Record<string, { label: string; v: "muted" | "default" | "warning" | "success" }> = {
  IDEA: { label: "רעיון", v: "muted" }, SCRIPTING: { label: "כתיבת תסריט", v: "muted" }, FILMING: { label: "צילום", v: "default" }, EDITING: { label: "עריכה", v: "default" },
  PENDING_APPROVAL: { label: "ממתין לאישור", v: "warning" }, APPROVED: { label: "אושר", v: "success" }, PUBLISHED: { label: "פורסם", v: "success" },
};
type Item = { id: string; title: string; idea: string; script: string; platform: string; shootDate: string; publishDate: string; status: string; views: number; comments: number; leadsCount: number; owner: string | null; approved: boolean };

function ContentDialog({ item, approve, trigger }: { item: Item | null; approve: boolean; trigger: React.ReactNode }) {
  const empty: Item = { id: "", title: "", idea: "", script: "", platform: "INSTAGRAM", shootDate: "", publishDate: "", status: "IDEA", views: 0, comments: 0, leadsCount: 0, owner: null, approved: false };
  const [c, setC] = useState<Item>(item ?? empty);
  const [open, setOpen] = useState(false);
  const [pending, act] = useAct();
  const statuses = Object.keys(STATUS).filter((s) => approve || !["APPROVED", "PUBLISHED"].includes(s) || s === item?.status);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent side="right">
        <DialogHeader><DialogTitle>{item ? "עריכת תוכן" : "תוכן חדש"}</DialogTitle><DialogDescription>אישור ופרסום חיצוני מתבצעים רק על ידי בעל הרשאת אישור. המערכת לא מפרסמת לרשתות באופן אוטומטי.</DialogDescription></DialogHeader>
        <div className="space-y-3">
          <Field label="כותרת" htmlFor="ct"><Input id="ct" value={c.title} onChange={(e) => setC({ ...c, title: e.target.value })} /></Field>
          <Field label="רעיון" htmlFor="ci"><Textarea id="ci" rows={3} value={c.idea} onChange={(e) => setC({ ...c, idea: e.target.value })} /></Field>
          <Field label="תסריט" htmlFor="csc"><Textarea id="csc" rows={5} value={c.script} onChange={(e) => setC({ ...c, script: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="פלטפורמה" htmlFor="cp"><Select id="cp" value={c.platform} onChange={(e) => setC({ ...c, platform: e.target.value })}>{SOURCES.map((s) => <option key={s} value={s}>{SOURCE_LABEL[s]}</option>)}</Select></Field>
            <Field label="סטטוס" htmlFor="cst2"><Select id="cst2" value={c.status} onChange={(e) => setC({ ...c, status: e.target.value })}>{statuses.map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}</Select></Field>
            <Field label="תאריך צילום" htmlFor="csd"><Input id="csd" type="date" value={c.shootDate} onChange={(e) => setC({ ...c, shootDate: e.target.value })} /></Field>
            <Field label="תאריך פרסום" htmlFor="cpd"><Input id="cpd" type="date" value={c.publishDate} onChange={(e) => setC({ ...c, publishDate: e.target.value })} /></Field>
          </div>
          {c.status === "PUBLISHED" && <div className="grid grid-cols-3 gap-2">
            <Field label="צפיות" htmlFor="cv"><Input id="cv" type="number" min={0} value={c.views} onChange={(e) => setC({ ...c, views: Number(e.target.value) })} /></Field>
            <Field label="תגובות" htmlFor="cc"><Input id="cc" type="number" min={0} value={c.comments} onChange={(e) => setC({ ...c, comments: Number(e.target.value) })} /></Field>
            <Field label="לידים" htmlFor="cl"><Input id="cl" type="number" min={0} value={c.leadsCount} onChange={(e) => setC({ ...c, leadsCount: Number(e.target.value) })} /></Field>
          </div>}
          <div className="flex gap-2">
            <Button className="flex-1" disabled={pending} onClick={() => act(() => saveContentAction(item?.id ?? null, { title: c.title, idea: c.idea || undefined, script: c.script || undefined, platform: c.platform as never, status: c.status as never, shootDate: c.shootDate || undefined, publishDate: c.publishDate || undefined, views: c.views, comments: c.comments, leadsCount: c.leadsCount }), () => { setOpen(false); if (!item) setC(empty); })}>שמירה</Button>
            {item && <Button variant="outline" size="icon" aria-label="מחיקה" disabled={pending} onClick={() => confirm("למחוק את פריט התוכן?") && act(() => deleteContentAction(item.id), () => setOpen(false))}><Trash2 className="size-4" /></Button>}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function ContentCalendar({ items, write, approve }: { items: Item[]; write: boolean; approve: boolean }) {
  const cols = ["IDEA", "SCRIPTING", "FILMING", "EDITING", "PENDING_APPROVAL", "APPROVED", "PUBLISHED"];
  const [topic, setTopic] = useState("");
  const [ideas, setIdeas] = useState("");
  const [pending, act] = useAct();
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{items.filter((i) => i.status === "PENDING_APPROVAL").length} פריטים ממתינים לאישור פרסום</p>
        {write && <ContentDialog item={null} approve={approve} trigger={<Button size="sm"><Plus className="size-4" />תוכן חדש</Button>} />}
      </div>
      <div className="grid auto-cols-[minmax(220px,1fr)] grid-flow-col gap-3 overflow-x-auto pb-2">
        {cols.map((s) => {
          const list = items.filter((i) => i.status === s);
          return (
            <section key={s} className="rounded-xl bg-secondary/60 p-2" aria-label={STATUS[s].label}>
              <h3 className="mb-2 flex items-center justify-between px-1 text-sm font-medium">{STATUS[s].label}<Badge variant="muted">{list.length}</Badge></h3>
              <div className="space-y-2">
                {list.map((i) => {
                  const card = (
                    <button type="button" className="w-full rounded-lg border bg-card p-2.5 text-start text-sm shadow-sm transition hover:border-primary disabled:cursor-default" disabled={!write}>
                      <div className="font-medium">{i.title}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                        <span>{SOURCE_LABEL[i.platform as keyof typeof SOURCE_LABEL]}</span>
                        {i.publishDate && <span>· {new Date(i.publishDate).toLocaleDateString("he-IL")}</span>}
                        {i.owner && <span>· {i.owner}</span>}
                        {i.approved && <CheckCircle2 className="size-3.5 text-success" aria-label="אושר" />}
                      </div>
                      {s === "PUBLISHED" && <div className="mt-1 text-xs tabular-nums">{i.views.toLocaleString("he-IL")} צפיות · {i.leadsCount} לידים</div>}
                    </button>
                  );
                  return write ? <ContentDialog key={i.id} item={i} approve={approve} trigger={card} /> : <div key={i.id}>{card}</div>;
                })}
              </div>
            </section>
          );
        })}
      </div>
      {write && (
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Sparkles className="size-4" />רעיונות תוכן מ-AI</CardTitle><CardDescription>טיוטות בלבד, ללא נתוני לקוחות. כל תוכן עובר אישור אנושי לפני פרסום.</CardDescription></CardHeader>
          <CardContent className="space-y-3">
            <div className="flex gap-2"><Input aria-label="נושא" placeholder="למשל: איך לבנות קרן חירום עד השחרור" value={topic} onChange={(e) => setTopic(e.target.value)} /><Button disabled={pending || topic.trim().length < 2} onClick={() => act(() => aiContentIdeasAction(topic), (r) => setIdeas(String((r as { data?: unknown }).data ?? "")))}>הפקה</Button></div>
            {ideas && <pre className="whitespace-pre-wrap rounded-lg bg-secondary p-3 text-sm font-sans">{ideas}</pre>}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

type Lp = { id: string; slug: string; title: string; headline: string; subheadline: string; isPublished: boolean };
function LpDialog({ page }: { page: Lp | null }) {
  const empty: Lp = { id: "", slug: "", title: "", headline: "", subheadline: "", isPublished: false };
  const [p, setP] = useState<Lp>(page ?? empty);
  const [open, setOpen] = useState(false);
  const [pending, act] = useAct();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{page ? <Button size="sm" variant="outline"><Pencil className="size-4" />עריכה</Button> : <Button size="sm"><Plus className="size-4" />דף חדש</Button>}</DialogTrigger>
      <DialogContent side="right">
        <DialogHeader><DialogTitle>{page ? "עריכת דף נחיתה" : "דף נחיתה חדש"}</DialogTitle><DialogDescription>כל שינוי מחזיר את הדף לטיוטה עד אישור מחדש.</DialogDescription></DialogHeader>
        <div className="space-y-3">
          <Field label="כתובת (slug)" htmlFor="ls"><Input id="ls" dir="ltr" value={p.slug} onChange={(e) => setP({ ...p, slug: e.target.value })} /></Field>
          <Field label="כותרת הדף (SEO)" htmlFor="lt"><Input id="lt" value={p.title} onChange={(e) => setP({ ...p, title: e.target.value })} /></Field>
          <Field label="כותרת ראשית" htmlFor="lh"><Input id="lh" value={p.headline} onChange={(e) => setP({ ...p, headline: e.target.value })} /></Field>
          <Field label="כותרת משנה" htmlFor="lsh"><Textarea id="lsh" rows={3} value={p.subheadline} onChange={(e) => setP({ ...p, subheadline: e.target.value })} /></Field>
          <Button className="w-full" disabled={pending} onClick={() => act(() => saveLandingPageAction(page?.id ?? null, { slug: p.slug, title: p.title, headline: p.headline, subheadline: p.subheadline || undefined }), () => { setOpen(false); if (!page) setP(empty); })}>שמירה כטיוטה</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function LandingPages({ pages, write, approve }: { pages: Lp[]; write: boolean; approve: boolean }) {
  const [pending, act] = useAct();
  return (
    <div className="space-y-3">
      <div className="flex justify-end">{write && <LpDialog page={null} />}</div>
      {pages.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">אין דפי נחיתה עדיין.</p>}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {pages.map((p) => (
          <Card key={p.id}>
            <CardHeader><CardTitle className="flex items-center justify-between gap-2 text-base">{p.title}<Badge variant={p.isPublished ? "success" : "warning"}>{p.isPublished ? "מפורסם" : "טיוטה"}</Badge></CardTitle><CardDescription dir="ltr" className="text-end font-mono">/lp/{p.slug}</CardDescription></CardHeader>
            <CardContent className="space-y-3">
              <div><div className="font-semibold">{p.headline}</div>{p.subheadline && <div className="text-sm text-muted-foreground">{p.subheadline}</div>}</div>
              <div className="flex flex-wrap gap-2">
                {write && <LpDialog page={p} />}
                <Button asChild size="sm" variant="ghost"><a href={`/lp/${p.slug}?preview=1`} target="_blank" rel="noopener"><ExternalLink className="size-4" />תצוגה</a></Button>
                {approve && (p.isPublished
                  ? <Button size="sm" variant="outline" disabled={pending} onClick={() => act(() => publishLandingPageAction(p.id, false))}><EyeOff className="size-4" />הסרה מפרסום</Button>
                  : <Button size="sm" disabled={pending} onClick={() => act(() => publishLandingPageAction(p.id, true))}><CheckCircle2 className="size-4" />אישור ופרסום</Button>)}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
