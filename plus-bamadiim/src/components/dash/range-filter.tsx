"use client";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useState } from "react";
import { CalendarRange } from "lucide-react";
import { Select, Input } from "../ui/input";
import { Button } from "../ui/button";

const OPTIONS = [["today", "היום"], ["yesterday", "אתמול"], ["7d", "7 ימים"], ["30d", "30 ימים"], ["month", "חודש נוכחי"], ["prevMonth", "חודש קודם"], ["year", "שנה"], ["custom", "טווח מותאם"]] as const;

export function RangeFilter() {
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const range = sp.get("range") ?? "month";
  const [from, setFrom] = useState(sp.get("from") ?? "");
  const [to, setTo] = useState(sp.get("to") ?? "");
  const push = (params: Record<string, string>) => router.push(`${pathname}?${new URLSearchParams(params)}`);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <CalendarRange className="size-4 text-muted-foreground" aria-hidden />
      <Select aria-label="טווח תאריכים" value={range} onChange={(e) => (e.target.value === "custom" ? push({ range: "custom", from, to }) : push({ range: e.target.value }))} className="w-40">
        {OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </Select>
      {range === "custom" && (
        <>
          <Input type="date" aria-label="מתאריך" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" />
          <Input type="date" aria-label="עד תאריך" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" />
          <Button size="sm" onClick={() => push({ range: "custom", from, to })}>החל</Button>
        </>
      )}
    </div>
  );
}
