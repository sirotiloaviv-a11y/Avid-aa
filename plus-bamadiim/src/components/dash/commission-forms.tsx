"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "../ui/button";
import { Field, Input } from "../ui/input";
import { approveEligibleAction, markCommissionsPaidAction, saveCommissionRuleAction } from "@/lib/actions/commissions";

export function RuleForm({ rule, editable }: { rule: Record<string, string | number | boolean>; editable: boolean }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const f = (k: string, label: string, hint?: string) => <Field label={label} htmlFor={k} hint={hint}><Input id={k} name={k} defaultValue={String(rule[k] ?? "")} disabled={!editable} dir="ltr" /></Field>;
  return (
    <form className="grid gap-3 sm:grid-cols-2" action={(fd) => start(async () => { const r = await saveCommissionRuleAction({ ...Object.fromEntries(fd), clawbackOnRefund: fd.get("clawbackOnRefund") === "on" }); if (r.ok) { toast.success(r.message); router.refresh(); } else toast.error(r.error); })}>
      {f("name", "שם המודל")}
      {f("fixedPerDeal", "עמלה קבועה לעסקה (₪)")}
      {f("percentOfFirstPayment", "עמלה באחוזים (מתשלום ראשון, ללא מע\"מ)")}
      {f("tiers", "עמלה מדורגת", "פורמט: 10:12, 20:15 (מ-10 עסקאות 12%)")}
      {f("monthlyDealTarget", "יעד עסקאות חודשי")}
      {f("targetBonusAmount", "בונוס עמידה ביעד (₪)")}
      {f("monthlySalesBonusThreshold", "סף בונוס מכירות חודשי (₪ נטו)")}
      {f("monthlySalesBonusAmount", "בונוס מכירות חודשי (₪)")}
      {f("eligibilityDays", "תנאי זכאות: ימים לאחר תשלום", "העמלה מאושרת רק אם התשלום לא הוחזר")}
      <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" name="clawbackOnRefund" defaultChecked={!!rule.clawbackOnRefund} disabled={!editable} />ביטול עמלה במקרה של החזר כספי</label>
      {editable && <Button type="submit" disabled={pending} className="sm:col-span-2">שמירת מודל עמלות</Button>}
    </form>
  );
}

export function CommissionBulk({ approvedIds }: { approvedIds: string[] }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" disabled={pending} onClick={() => start(async () => { const r = await approveEligibleAction(); if (r.ok) { toast.success(`אושרו ${r.data} עמלות`); router.refresh(); } else toast.error(r.error); })}>אישור עמלות שעברו תקופת זכאות</Button>
      <Button disabled={pending || !approvedIds.length} onClick={() => start(async () => { const r = await markCommissionsPaidAction(approvedIds); if (r.ok) { toast.success(`סומנו ${r.data} עמלות כשולמו`); router.refresh(); } else toast.error(r.error); })}>סימון {approvedIds.length} עמלות מאושרות כשולמו</Button>
    </div>
  );
}
