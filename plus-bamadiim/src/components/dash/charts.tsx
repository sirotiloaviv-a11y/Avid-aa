"use client";
import { useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Table as TableIcon, BarChart3 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../ui/card";

/** Categorical slots in fixed order (validated for CVD separation on light #fff and dark #161e18 surfaces). */
export const SERIES = ["var(--series-1)", "var(--series-2)", "var(--series-3)", "var(--series-4)", "var(--series-5)"];
const nf = new Intl.NumberFormat("he-IL", { maximumFractionDigits: 0 });
export type Fmt = "ils" | "num" | "pct";
const fmt = (v: number, f: Fmt = "num") => (f === "ils" ? `₪${nf.format(v)}` : f === "pct" ? `${v.toFixed(1)}%` : nf.format(v));

export interface SeriesDef { key: string; label: string }

function ChartTooltip({ active, payload, label, format }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string; format: Fmt }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border bg-card px-3 py-2 text-xs shadow-xl">
      <div className="mb-1 font-semibold">{label}</div>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2">
          <span className="size-2.5 rounded-sm" style={{ background: p.color }} aria-hidden />
          <span className="text-muted-foreground">{p.name}</span>
          <span className="mr-auto font-medium tabular-nums">{fmt(p.value, format)}</span>
        </div>
      ))}
    </div>
  );
}

/** Card wrapper with a chart ⇄ table toggle (accessible data view). */
export function ChartCard({ title, description, rows, columns, format = "num", children, action }: { title: string; description?: string; rows: Record<string, unknown>[]; columns: { key: string; label: string; format?: Fmt }[]; format?: Fmt; children: React.ReactNode; action?: React.ReactNode }) {
  const [table, setTable] = useState(false);
  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between">
        <div>
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        <div className="flex items-center gap-1">
          {action}
          <button onClick={() => setTable((t) => !t)} className="rounded-lg p-1.5 text-muted-foreground hover:bg-accent" aria-label={table ? "הצגת גרף" : "הצגת טבלת נתונים"} aria-pressed={table}>
            {table ? <BarChart3 className="size-4" /> : <TableIcon className="size-4" />}
          </button>
        </div>
      </CardHeader>
      <CardContent>
        {table ? (
          <div className="max-h-72 overflow-auto scrollbar-thin">
            <table className="w-full text-sm">
              <thead><tr className="border-b">{columns.map((c) => <th key={c.key} className="py-2 text-start text-xs font-medium text-muted-foreground">{c.label}</th>)}</tr></thead>
              <tbody>{rows.map((r, i) => <tr key={i} className="border-b last:border-0">{columns.map((c) => <td key={c.key} className="py-1.5 tabular-nums">{typeof r[c.key] === "number" ? fmt(r[c.key] as number, c.format ?? format) : String(r[c.key] ?? "")}</td>)}</tr>)}</tbody>
            </table>
          </div>
        ) : (
          <div className="h-64" dir="ltr">{children}</div>
        )}
      </CardContent>
    </Card>
  );
}

const axis = { stroke: "var(--muted-fg)", fontSize: 11, tickLine: false, axisLine: false } as const;

export function TrendChart({ data, x, series, format = "num", area = false }: { data: Record<string, unknown>[]; x: string; series: SeriesDef[]; format?: Fmt; area?: boolean }) {
  const Chart = area ? AreaChart : LineChart;
  return (
    <ResponsiveContainer width="100%" height="100%">
      <Chart data={data} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--grid)" />
        <XAxis dataKey={x} {...axis} reversed />
        <YAxis {...axis} orientation="right" width={56} tickFormatter={(v) => fmt(v, format)} />
        <Tooltip content={<ChartTooltip format={format} />} cursor={{ stroke: "var(--muted-fg)", strokeDasharray: "3 3" }} />
        {series.length > 1 && <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, direction: "rtl" }} />}
        {series.map((s, i) =>
          area ? (
            <Area key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={SERIES[i]} strokeWidth={2} fill={SERIES[i]} fillOpacity={0.12} activeDot={{ r: 5, strokeWidth: 2, stroke: "var(--card)" }} />
          ) : (
            <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={SERIES[i]} strokeWidth={2} dot={false} activeDot={{ r: 5, strokeWidth: 2, stroke: "var(--card)" }} />
          ),
        )}
      </Chart>
    </ResponsiveContainer>
  );
}

export function BarsChart({ data, x, series, format = "num", horizontal = false, stacked = false }: { data: Record<string, unknown>[]; x: string; series: SeriesDef[]; format?: Fmt; horizontal?: boolean; stacked?: boolean }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout={horizontal ? "vertical" : "horizontal"} margin={{ top: 8, right: 8, left: 4, bottom: 0 }} barGap={2}>
        <CartesianGrid vertical={horizontal} horizontal={!horizontal} stroke="var(--grid)" />
        {horizontal ? (
          <>
            <XAxis type="number" {...axis} reversed tickFormatter={(v) => fmt(v, format)} />
            <YAxis type="category" dataKey={x} {...axis} orientation="right" width={96} />
          </>
        ) : (
          <>
            <XAxis dataKey={x} {...axis} reversed />
            <YAxis {...axis} orientation="right" width={56} tickFormatter={(v) => fmt(v, format)} />
          </>
        )}
        <Tooltip content={<ChartTooltip format={format} />} cursor={{ fill: "var(--accent)", opacity: 0.5 }} />
        {series.length > 1 && <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, direction: "rtl" }} />}
        {series.map((s, i) => (
          <Bar key={s.key} dataKey={s.key} name={s.label} fill={SERIES[i]} stackId={stacked ? "a" : undefined} radius={stacked && i < series.length - 1 ? 0 : horizontal ? [4, 0, 0, 4] : [4, 4, 0, 0]} maxBarSize={36} stroke="var(--card)" strokeWidth={stacked ? 2 : 0} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function DonutChart({ data, format = "num" }: { data: { name: string; value: number }[]; format?: Fmt }) {
  const total = data.reduce((a, d) => a + d.value, 0);
  return (
    <div className="flex h-full items-center gap-4" dir="rtl">
      <div className="relative h-full flex-1" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="90%" paddingAngle={2} stroke="var(--card)" strokeWidth={2}>
              {data.map((_, i) => <Cell key={i} fill={SERIES[i % SERIES.length]} />)}
            </Pie>
            <Tooltip content={<ChartTooltip format={format} />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-2xl font-bold">{fmt(total, format)}</span>
          <span className="text-xs text-muted-foreground">סה&quot;כ</span>
        </div>
      </div>
      <ul className="space-y-2 text-sm">
        {data.map((d, i) => (
          <li key={d.name} className="flex items-center gap-2">
            <span className="size-2.5 rounded-sm" style={{ background: SERIES[i % SERIES.length] }} aria-hidden />
            <span>{d.name}</span>
            <span className="font-semibold tabular-nums">{total ? Math.round((d.value / total) * 100) : 0}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
