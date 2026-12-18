import { requirePage } from "@/lib/session";
import { db } from "@/lib/db";
import { STAGE_LABEL } from "@/lib/crm";
import { PageHeader } from "@/components/dash/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ObjectionHelper } from "@/components/dash/objection-helper";
import type { LeadStage } from "@prisma/client";

export const metadata = { title: "תסריטי מכירה" };

export default async function ScriptsPage() {
  await requirePage("crm.leads.write");
  const [scripts, objections] = await Promise.all([db.salesScript.findMany({ orderBy: { createdAt: "asc" } }), db.objection.findMany()]);
  return (
    <div className="space-y-6">
      <PageHeader title="תסריטי מכירה וספריית התנגדויות" description="מכירה הוגנת: בלי לחץ מטעה, בלי הבטחות הכנסה, ביטול קל בכל עת" />
      <Card>
        <CardHeader><CardTitle>עוזר AI להתנגדויות</CardTitle><CardDescription>מציע תשובה עניינית והוגנת — אתם מחליטים מה לומר</CardDescription></CardHeader>
        <CardContent><ObjectionHelper /></CardContent>
      </Card>
      <div className="grid gap-4 md:grid-cols-2">
        {scripts.map((s) => (
          <Card key={s.id}><CardHeader><div className="flex items-center justify-between"><CardTitle>{s.title}</CardTitle><Badge>{STAGE_LABEL[s.stage as LeadStage] ?? s.stage}</Badge></div></CardHeader><CardContent><p className="text-sm leading-relaxed">{s.body}</p></CardContent></Card>
        ))}
      </div>
      <h2 className="font-display text-xl font-bold">ספריית התנגדויות</h2>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {objections.map((o) => (
          <Card key={o.id}><CardHeader><CardTitle>&quot;{o.objection}&quot;</CardTitle><CardDescription>{o.principle}</CardDescription></CardHeader><CardContent><p className="text-sm leading-relaxed">{o.response}</p></CardContent></Card>
        ))}
      </div>
    </div>
  );
}
