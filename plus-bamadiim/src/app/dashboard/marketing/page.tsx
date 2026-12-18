import Link from "next/link";
import { Users, Coins, Percent, TrendingUp, Eye } from "lucide-react";
import { requirePage } from "@/lib/session";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { leadSources, campaignPerformance, salesStats } from "@/lib/finance";
import { resolveRange, type RangeKey } from "@/lib/time";
import { SOURCE_LABEL } from "@/lib/crm";
import { formatILS, formatPct } from "@/lib/money";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/dash/page-header";
import { RangeFilter } from "@/components/dash/range-filter";
import { KpiCard } from "@/components/dash/kpi-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { ChartCard, BarsChart } from "@/components/dash/charts";
import { CampaignDialog, UtmBuilder, ContentCalendar, LandingPages } from "@/components/marketing/marketing-widgets";

export const dynamic = "force-dynamic";
export const metadata = { title: "שיווק" };
const TABS = [["overview", "סקירה"], ["campaigns", "קמפיינים ו-UTM"], ["content", "לוח תוכן"], ["landing", "דפי נחיתה"]] as const;

export default async function MarketingPage({ searchParams }: { searchParams: Promise<{ tab?: string; range?: string; from?: string; to?: string }> }) {
  const user = await requirePage("marketing.read");
  const sp = await searchParams;
  const tab = TABS.some(([k]) => k === sp.tab) ? sp.tab! : "overview";
  const write = can(user, "marketing.write");
  const approve = can(user, "marketing.publish.approve");
  const range = resolveRange((sp.range as RangeKey) ?? "30d", sp.from, sp.to);
  return (
    <div className="space-y-6">
      <PageHeader title="שיווק" description="כל פרסום חיצוני דורש אישור אנושי. אין שימוש בהמלצות או נתוני הצלחה מומצאים." actions={tab === "overview" ? <RangeFilter /> : undefined} />
      <nav className="flex gap-1 overflow-x-auto rounded-xl bg-secondary p-1" aria-label="לשוניות">{TABS.map(([k, l]) => <Link key={k} href={`?tab=${k}`} aria-current={tab === k ? "page" : undefined} className={cn("whitespace-nowrap rounded-lg px-3 py-1.5 text-sm", tab === k ? "bg-card font-medium shadow-sm" : "text-muted-foreground")}>{l}</Link>)}</nav>
      {tab === "overview" && <Overview from={range.from} to={range.to} label={range.label} />}
      {tab === "campaigns" && <Campaigns write={write} />}
      {tab === "content" && <Content write={write} approve={approve} />}
      {tab === "landing" && <Landing write={write} approve={approve} />}
    </div>
  );
}

async function Overview({ from, to, label }: { from: Date; to: Date; label: string }) {
  const [sources, campaigns, sales, content] = await Promise.all([leadSources(from, to), campaignPerformance(), salesStats(from, to), db.contentItem.aggregate({ where: { status: "PUBLISHED" }, _sum: { views: true, leadsCount: true } })]);
  const rows = sources.map((s) => ({ source: SOURCE_LABEL[s.source], leads: s.leads, won: s.won }));
  const spend = campaigns.reduce((a, c) => a + c.spend, 0), rev = campaigns.reduce((a, c) => a + c.revenue, 0);
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <KpiCard label="לידים" value={sales.leads.toLocaleString("he-IL")} icon={Users} hint={label} />
        <KpiCard label="עלות לליד" value={formatILS(sales.cpl)} icon={Coins} />
        <KpiCard label="יחס המרה" value={formatPct(sales.conversion)} icon={Percent} />
        <KpiCard label="ROAS כולל" value={spend ? `${(rev / spend).toFixed(2)}x` : "—"} icon={TrendingUp} hint="הכנסה / הוצאה" />
        <KpiCard label="צפיות בתוכן שפורסם" value={(content._sum.views ?? 0).toLocaleString("he-IL")} icon={Eye} hint={`${content._sum.leadsCount ?? 0} לידים מתוכן`} />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard title="לידים וסגירות לפי מקור" description={label} rows={rows} columns={[{ key: "source", label: "מקור" }, { key: "leads", label: "לידים" }, { key: "won", label: "נסגרו" }]}>
          <BarsChart data={rows} x="source" series={[{ key: "leads", label: "לידים" }, { key: "won", label: "נסגרו" }]} horizontal />
        </ChartCard>
        <Card><CardHeader><CardTitle>ביצועי קמפיינים</CardTitle></CardHeader><CardContent className="overflow-x-auto">
          <Table><THead><TR><TH>קמפיין</TH><TH>הוצאה</TH><TH>לידים</TH><TH>CPL</TH><TH>CAC</TH><TH>ROAS</TH></TR></THead>
            <TBody>{campaigns.map((c) => <TR key={c.id}><TD className="text-sm">{c.name}<span className="block text-xs text-muted-foreground">{SOURCE_LABEL[c.source]}</span></TD><TD className="tabular-nums">{formatILS(c.spend)}</TD><TD>{c.leads}</TD><TD className="tabular-nums">{formatILS(c.cpl)}</TD><TD className="tabular-nums">{c.won ? formatILS(c.cac) : "—"}</TD><TD>{c.spend ? `${c.roas.toFixed(2)}x` : "—"}</TD></TR>)}</TBody></Table>
        </CardContent></Card>
      </div>
    </>
  );
}

async function Campaigns({ write }: { write: boolean }) {
  const campaigns = await db.marketingCampaign.findMany({ orderBy: { startsAt: "desc" }, include: { _count: { select: { leads: true } } } });
  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
      <Card><CardHeader className="flex-row items-center justify-between"><CardTitle>קמפיינים</CardTitle>{write && <CampaignDialog campaign={null} />}</CardHeader><CardContent className="overflow-x-auto">
        <Table><THead><TR><TH>שם</TH><TH>מקור</TH><TH>utm_campaign</TH><TH>תקציב</TH><TH>לידים</TH><TH>סטטוס</TH><TH /></TR></THead>
          <TBody>{campaigns.map((c) => <TR key={c.id}><TD>{c.name}</TD><TD className="text-xs">{SOURCE_LABEL[c.source]}</TD><TD className="font-mono text-xs" dir="ltr">{c.utmCampaign}</TD><TD className="tabular-nums">{formatILS(c.budget.toString())}</TD><TD>{c._count.leads}</TD><TD><Badge variant={c.isActive ? "success" : "muted"}>{c.isActive ? "פעיל" : "הסתיים"}</Badge></TD><TD>{write && <CampaignDialog campaign={{ id: c.id, name: c.name, source: c.source, budget: Number(c.budget), utmCampaign: c.utmCampaign, startsAt: c.startsAt.toISOString().slice(0, 10), endsAt: c.endsAt?.toISOString().slice(0, 10) ?? "", isActive: c.isActive }} />}</TD></TR>)}</TBody></Table>
      </CardContent></Card>
      <UtmBuilder base={process.env.APP_URL ?? "http://localhost:3000"} campaigns={campaigns.map((c) => ({ utm: c.utmCampaign, name: c.name, source: c.source }))} />
    </div>
  );
}

async function Content({ write, approve }: { write: boolean; approve: boolean }) {
  const items = await db.contentItem.findMany({ orderBy: [{ publishDate: "asc" }, { createdAt: "desc" }], include: { owner: { include: { user: { select: { firstName: true } } } } }, take: 300 });
  return <ContentCalendar write={write} approve={approve} items={items.map((i) => ({ id: i.id, title: i.title, idea: i.idea ?? "", script: i.script ?? "", platform: i.platform, shootDate: i.shootDate?.toISOString().slice(0, 10) ?? "", publishDate: i.publishDate?.toISOString().slice(0, 10) ?? "", status: i.status, views: i.views, comments: i.comments, leadsCount: i.leadsCount, owner: i.owner?.user.firstName ?? null, approved: !!i.approvedBy }))} />;
}

async function Landing({ write, approve }: { write: boolean; approve: boolean }) {
  const pages = await db.landingPage.findMany({ orderBy: { createdAt: "desc" } });
  return <LandingPages write={write} approve={approve} pages={pages.map((p) => ({ id: p.id, slug: p.slug, title: p.title, headline: p.headline, subheadline: p.subheadline ?? "", isPublished: p.isPublished }))} />;
}
