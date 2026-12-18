import Link from "next/link";
import { requirePage } from "@/lib/session";
import { can, PERMISSIONS, ROLE_LABELS, ROLE_PERMISSIONS, STAFF_ROLES } from "@/lib/rbac";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { env } from "@/lib/env";
import { cn, formatDate } from "@/lib/utils";
import { PageHeader } from "@/components/dash/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { PermissionsDialog, RoleSelect, OperationalSettings, DeletionDecision } from "@/components/settings/settings-widgets";

export const dynamic = "force-dynamic";
export const metadata = { title: "הגדרות והרשאות" };
const TABS = [["users", "משתמשים והרשאות"], ["integrations", "אינטגרציות"], ["privacy", "פרטיות"], ["business", "הגדרות עסק"]] as const;
const STATUS_HE = { NOT_CONNECTED: ["לא מחובר", "muted"], SANDBOX: ["Sandbox", "warning"], CONNECTED: ["מחובר", "success"], ERROR: ["שגיאה", "danger"] } as const;

/** Which env vars an integration needs. We only report presence — never values. */
const NEEDS: Record<string, string[]> = {
  cardcom: ["CARDCOM_TERMINAL", "CARDCOM_API_NAME", "CARDCOM_API_PASSWORD", "CARDCOM_WEBHOOK_SECRET"], tranzila: ["TRANZILA_TERMINAL", "TRANZILA_API_KEY", "TRANZILA_WEBHOOK_SECRET"],
  telegram: ["TELEGRAM_BOT_TOKEN", "TELEGRAM_CEO_CHAT_ID", "TELEGRAM_WEBHOOK_SECRET"], openai: ["OPENAI_API_KEY"], anthropic: ["ANTHROPIC_API_KEY"], email: ["SMTP_URL"],
  s3: ["S3_ENDPOINT", "S3_ACCESS_KEY", "S3_SECRET_KEY"], sentry: ["SENTRY_DSN"],
};

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string }> }) {
  const user = await requirePage(["users.manage", "company.settings"]);
  const sp = await searchParams;
  const visible = TABS.filter(([k]) => (k === "users" || k === "privacy" ? can(user, "users.manage") : can(user, "company.settings")));
  const tab = visible.some(([k]) => k === sp.tab) ? sp.tab! : visible[0][0];
  return (
    <div className="space-y-6">
      <PageHeader title="הגדרות והרשאות" description="כל שינוי נרשם ב-Audit Log. מפתחות API מנוהלים במשתני סביבה בלבד ואינם מוצגים במערכת." />
      <nav className="flex gap-1 overflow-x-auto rounded-xl bg-secondary p-1" aria-label="לשוניות">{visible.map(([k, l]) => <Link key={k} href={`?tab=${k}`} aria-current={tab === k ? "page" : undefined} className={cn("whitespace-nowrap rounded-lg px-3 py-1.5 text-sm", tab === k ? "bg-card font-medium shadow-sm" : "text-muted-foreground")}>{l}</Link>)}</nav>
      {tab === "users" && <Users actorId={user.id} actorIsFounder={user.role === "FOUNDER"} actorPerms={[...user.permissions]} q={sp.q} />}
      {tab === "integrations" && <Integrations />}
      {tab === "privacy" && <Privacy />}
      {tab === "business" && <Business />}
    </div>
  );
}

async function Users({ actorId, actorIsFounder, actorPerms, q }: { actorId: string; actorIsFounder: boolean; actorPerms: string[]; q?: string }) {
  const users = await db.user.findMany({
    where: { role: { key: { in: STAFF_ROLES } }, ...(q ? { OR: [{ firstName: { contains: q, mode: "insensitive" } }, { lastName: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }] } : {}) },
    include: { role: true, permissionOverrides: { include: { permission: true } }, employee: { include: { department: true } } }, orderBy: [{ isActive: "desc" }, { firstName: "asc" }],
  });
  const catalog = Object.entries(PERMISSIONS).filter(([k]) => k !== "self.app").map(([key, m]) => ({ key, module: m.module, description: m.description }));
  return (
    <Card>
      <CardHeader><CardTitle>צוות ({users.length})</CardTitle><CardDescription>הרשאות נבדקות בשרת בכל פעולה. חריגה מהתפקיד גוברת על ברירת המחדל; חסימה גוברת על הכל.</CardDescription>
        <form className="pt-2"><input name="q" defaultValue={q} placeholder="חיפוש לפי שם או אימייל" aria-label="חיפוש משתמשים" className="h-9 w-full max-w-xs rounded-lg border bg-background px-3 text-sm" /><input type="hidden" name="tab" value="users" /></form>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <Table><THead><TR><TH>שם</TH><TH>תפקיד</TH><TH>מחלקה</TH><TH>2FA</TH><TH>חריגות</TH><TH>כניסה אחרונה</TH><TH>סטטוס</TH><TH /></TR></THead>
          <TBody>{users.map((u) => {
            const locked = u.id === actorId || u.role.key === "FOUNDER" || (u.role.key === "ADMIN" && !actorIsFounder);
            return (
              <TR key={u.id}>
                <TD><div className="font-medium">{u.firstName} {u.lastName}</div><div className="text-xs text-muted-foreground" dir="ltr">{u.email}</div></TD>
                <TD>{locked ? <span className="text-sm">{ROLE_LABELS[u.role.key]}</span> : <RoleSelect userId={u.id} role={u.role.key} canAdmin={actorIsFounder} />}</TD>
                <TD className="text-sm">{u.employee?.department?.nameHe ?? "—"}</TD>
                <TD><Badge variant={u.twoFactorEnabled ? "success" : "warning"}>{u.twoFactorEnabled ? "פעיל" : "כבוי"}</Badge></TD>
                <TD>{u.permissionOverrides.length ? <Badge>{u.permissionOverrides.length}</Badge> : <span className="text-muted-foreground">—</span>}</TD>
                <TD className="text-xs">{u.lastLoginAt ? formatDate(u.lastLoginAt) : "—"}</TD>
                <TD><Badge variant={u.isActive ? "success" : "muted"}>{u.isActive ? "פעיל" : "מושבת"}</Badge></TD>
                <TD>{!locked && <PermissionsDialog userId={u.id} name={`${u.firstName} ${u.lastName}`} roleLabel={ROLE_LABELS[u.role.key]} rolePerms={ROLE_PERMISSIONS[u.role.key]} overrides={u.permissionOverrides.map((o) => ({ key: o.permission.key, allow: o.allow }))} catalog={catalog} grantable={actorPerms} />}</TD>
              </TR>
            );
          })}</TBody></Table>
        <p className="mt-3 text-xs text-muted-foreground">הזמנת עובדים, השבתה וחסימת גישה מתבצעות במסך <Link href="/dashboard/hr" className="underline">משאבי אנוש</Link>.</p>
      </CardContent>
    </Card>
  );
}

async function Integrations() {
  const list = await db.integration.findMany({ orderBy: [{ category: "asc" }, { name: "asc" }] });
  return (
    <div className="space-y-3">
      <Card className="border-warning/50"><CardContent className="py-4 text-sm">כל האינטגרציות פועלות במצב Sandbox או מנותקות. מעבר לחיבור אמיתי דורש הגדרת משתני סביבה בשרת, בדיקה ואישור מפורש של המנכ״ל — לא ניתן להפעיל חיבור חי מהממשק. ספק תשלומים פעיל: <b dir="ltr">{env.paymentProvider}</b>.</CardContent></Card>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {list.map((i) => {
          const needs = NEEDS[i.key] ?? [];
          const present = needs.filter((k) => !!process.env[k]);
          const [label, variant] = STATUS_HE[i.status];
          return (
            <Card key={i.id}>
              <CardHeader className="pb-2"><CardTitle className="flex items-center justify-between text-base">{i.name}<Badge variant={variant}>{label}</Badge></CardTitle><CardDescription>{i.category}</CardDescription></CardHeader>
              <CardContent className="space-y-1 text-xs text-muted-foreground">
                {needs.length > 0 && <div>משתני סביבה: {present.length}/{needs.length} מוגדרים</div>}
                {needs.length > 0 && present.length < needs.length && <div dir="ltr" className="text-start font-mono">{needs.filter((k) => !present.includes(k)).join(", ")}</div>}
                {i.lastError && <div className="text-danger">שגיאה אחרונה: {i.lastError}</div>}
                <div>עודכן {formatDate(i.updatedAt)}</div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

async function Privacy() {
  const reqs = await db.dataDeletionRequest.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
  const users = await db.user.findMany({ where: { id: { in: reqs.map((r) => r.userId) } }, select: { id: true, firstName: true, lastName: true, email: true } });
  const byId = new Map(users.map((u) => [u.id, u]));
  const consents = await db.consentRecord.groupBy({ by: ["kind", "granted"], _count: true });
  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
      <Card><CardHeader><CardTitle>בקשות מחיקת מידע</CardTitle><CardDescription>אישור מוחק מידע פיננסי אישי, ממסך את פרטי הזיהוי ומשבית את החשבון. רשומות תשלום וחשבוניות נשמרות כנדרש בחוק.</CardDescription></CardHeader>
        <CardContent className="overflow-x-auto">
          {reqs.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">אין בקשות.</p> :
          <Table><THead><TR><TH>משתמש</TH><TH>תאריך</TH><TH>סיבה</TH><TH>סטטוס</TH><TH /></TR></THead>
            <TBody>{reqs.map((r) => { const u = byId.get(r.userId); return (
              <TR key={r.id}><TD className="text-sm">{u ? `${u.firstName} ${u.lastName}` : "—"}<div className="text-xs text-muted-foreground" dir="ltr">{u?.email}</div></TD><TD className="text-xs">{formatDate(r.createdAt)}</TD><TD className="max-w-xs text-xs">{r.reason ?? "—"}</TD>
                <TD><Badge variant={r.status === "PENDING" ? "warning" : r.status === "COMPLETED" ? "success" : "muted"}>{r.status === "PENDING" ? "ממתין" : r.status === "COMPLETED" ? "בוצע" : "נדחה"}</Badge></TD>
                <TD>{r.status === "PENDING" && <DeletionDecision id={r.id} />}</TD></TR>); })}</TBody></Table>}
        </CardContent></Card>
      <Card><CardHeader><CardTitle>הסכמות</CardTitle></CardHeader><CardContent className="space-y-1 text-sm">
        {["PRIVACY", "TERMS", "MARKETING", "AI_PROCESSING", "CALL_RECORDING"].map((k) => { const g = consents.find((c) => c.kind === k && c.granted)?._count ?? 0, n = consents.find((c) => c.kind === k && !c.granted)?._count ?? 0; return <div key={k} className="flex justify-between"><span>{k}</span><span className="tabular-nums text-muted-foreground">{g} אישרו · {n} סירבו/ביטלו</span></div>; })}
        <p className="pt-2 text-xs text-muted-foreground">כל הסכמה נשמרת כרשומה נפרדת עם מקור וגרסת נוסח.</p>
      </CardContent></Card>
    </div>
  );
}

async function Business() {
  const s = await getSettings();
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <OperationalSettings initial={{ companyName: s.companyName, telegramReportHour: s.telegramReportHour, chatStart: s.chatHours.start, chatEnd: s.chatHours.end, chatDays: s.chatHours.days }} />
      <Card><CardHeader><CardTitle>הגדרות כספיות</CardTitle><CardDescription>מע״מ, מס חברות, הון התחלתי וסף הפעלת ליווי עסקי</CardDescription></CardHeader>
        <CardContent className="space-y-1 text-sm"><div>מע״מ: {(s.vatRate * 100).toFixed(0)}% · מס חברות: {(s.corporateTaxRate * 100).toFixed(0)}%</div><div>הון התחלתי: ₪{s.initialCapital.toLocaleString("he-IL")}</div><Link href="/dashboard/finance/expenses" className="text-sm underline">עריכה במסך הכספים</Link></CardContent></Card>
      <Card className="lg:col-span-2"><CardHeader><CardTitle>סביבה</CardTitle></CardHeader><CardContent className="text-sm">סביבת הרצה: <Badge variant={env.isProduction ? "success" : "warning"}>{env.appEnv}</Badge>{env.isDemo && <span className="ms-2 text-muted-foreground">סביבת הדגמה — נתונים סינתטיים בלבד, ניתנת לאיפוס.</span>} · 2FA חובה לצוות: {env.requireStaff2fa ? "כן" : "לא"}</CardContent></Card>
    </div>
  );
}
