import Link from "next/link";
import { GraduationCap, Users, Award, Inbox } from "lucide-react";
import { requirePage } from "@/lib/session";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/dash/page-header";
import { KpiCard } from "@/components/dash/kpi-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { ChartCard, BarsChart } from "@/components/dash/charts";
import { NewCourseButton, ReviewQueue } from "@/components/lms/lms-widgets";
import { formatPct } from "@/lib/money";

export const dynamic = "force-dynamic";
export const metadata = { title: "ניהול קורסים" };

export default async function LmsAdmin() {
  const user = await requirePage(["lms.manage", "lms.review"]);
  const [courses, enr, done, pending, quizAgg] = await Promise.all([
    db.course.findMany({ orderBy: { sortOrder: "asc" }, include: { _count: { select: { chapters: true, enrollments: true } } } }),
    db.enrollment.groupBy({ by: ["courseId"], _count: true }),
    db.enrollment.groupBy({ by: ["courseId"], where: { completedAt: { not: null } }, _count: true }),
    db.submission.findMany({ where: { status: "SUBMITTED" }, include: { assignment: { include: { course: true } }, customer: { include: { user: { select: { firstName: true, lastName: true } } } } }, orderBy: { createdAt: "asc" }, take: 30 }),
    db.quizResult.aggregate({ _avg: { score: true } }),
  ]);
  const doneMap = Object.fromEntries(done.map((d) => [d.courseId, d._count]));
  const enrMap = Object.fromEntries(enr.map((d) => [d.courseId, d._count]));
  const totalEnr = enr.reduce((a, b) => a + b._count, 0);
  const totalDone = done.reduce((a, b) => a + b._count, 0);
  const rows = courses.map((c) => ({ course: c.title, enrolled: enrMap[c.id] ?? 0, completed: doneMap[c.id] ?? 0 }));
  return (
    <div className="space-y-6">
      <PageHeader title="ניהול קורסים" description="מסלולי לימוד, שיעורים, מבחנים ובדיקת עבודות" actions={can(user, "lms.manage") ? <NewCourseButton /> : undefined} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="קורסים פעילים" value={String(courses.filter((c) => c.isPublished).length)} icon={GraduationCap} />
        <KpiCard label="הרשמות" value={totalEnr.toLocaleString("he-IL")} icon={Users} />
        <KpiCard label="שיעור השלמה" value={formatPct(totalEnr ? (totalDone / totalEnr) * 100 : 0)} icon={Award} hint={`ממוצע מבחנים ${Math.round(quizAgg._avg.score ?? 0)}`} />
        <KpiCard label="עבודות לבדיקה" value={String(pending.length)} icon={Inbox} tone={pending.length ? "warning" : "default"} />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard title="הרשמות והשלמות לפי קורס" rows={rows} columns={[{ key: "course", label: "קורס" }, { key: "enrolled", label: "נרשמו" }, { key: "completed", label: "השלימו" }]}>
          <BarsChart data={rows} x="course" series={[{ key: "enrolled", label: "נרשמו" }, { key: "completed", label: "השלימו" }]} horizontal />
        </ChartCard>
        {can(user, "lms.review") && <ReviewQueue items={pending.map((s) => ({ id: s.id, student: `${s.customer.user.firstName} ${s.customer.user.lastName}`, course: s.assignment.course.title, assignment: s.assignment.title, content: s.content, createdAt: s.createdAt.toISOString() }))} />}
      </div>
      <Card>
        <CardHeader><CardTitle>קורסים</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <THead><TR><TH>קורס</TH><TH>רמה</TH><TH>מסלול נדרש</TH><TH>פרקים</TH><TH>נרשמו</TH><TH>סטטוס</TH></TR></THead>
            <TBody>{courses.map((c) => (
              <TR key={c.id}>
                <TD>{can(user, "lms.manage") ? <Link className="font-medium hover:underline" href={`/dashboard/lms/${c.id}`}>{c.title}</Link> : c.title}{c.showPermitNotice && <Badge variant="warning" className="mr-2">הודעת אישור עבודה</Badge>}</TD>
                <TD className="text-xs">{{ BEGINNER: "מתחילים", INTERMEDIATE: "בינוני", ADVANCED: "מתקדם" }[c.difficulty]}</TD>
                <TD className="text-xs">{["", "חיסכון", "הכנסה", "פרימיום"][c.requiredTier]}</TD>
                <TD>{c._count.chapters}</TD><TD>{c._count.enrollments}</TD>
                <TD><Badge variant={c.isPublished ? "success" : "muted"}>{c.isPublished ? "פורסם" : "טיוטה"}</Badge></TD>
              </TR>
            ))}</TBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
