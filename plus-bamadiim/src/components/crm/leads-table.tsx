"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { flexRender, getCoreRowModel, getPaginationRowModel, getSortedRowModel, useReactTable, type ColumnDef, type SortingState } from "@tanstack/react-table";
import { ArrowUpDown } from "lucide-react";
import { Table, THead, TBody, TR, TH, TD } from "../ui/table";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { STAGE_LABEL } from "@/lib/crm";
import { formatDate } from "@/lib/utils";
import type { KanbanLead } from "./kanban";

export function LeadsTable({ leads }: { leads: (KanbanLead & { createdAt: string })[] }) {
  const [sorting, setSorting] = useState<SortingState>([{ id: "createdAt", desc: true }]);
  const columns = useMemo<ColumnDef<KanbanLead & { createdAt: string }>[]>(() => [
    { accessorKey: "name", header: "שם", cell: ({ row }) => <Link className="font-medium hover:underline" href={`/dashboard/crm/${row.original.id}`}>{row.original.name}</Link> },
    { accessorKey: "phone", header: "טלפון", cell: ({ getValue }) => <span dir="ltr">{String(getValue())}</span> },
    { accessorKey: "stage", header: "סטטוס", cell: ({ getValue }) => <Badge variant={getValue() === "WON" ? "success" : getValue() === "LOST" ? "danger" : "default"}>{STAGE_LABEL[getValue() as KanbanLead["stage"]]}</Badge> },
    { accessorKey: "source", header: "מקור" },
    { accessorKey: "plan", header: "מסלול מבוקש" },
    { accessorKey: "owner", header: "אחראי", cell: ({ getValue }) => getValue() ?? <span className="text-muted-foreground">—</span> },
    { accessorKey: "followUp", header: "מועד חזרה", cell: ({ row }) => row.original.followUp ? <span className={row.original.overdue ? "text-danger" : ""}>{formatDate(row.original.followUp)}</span> : "—" },
    { accessorKey: "createdAt", header: "נוצר", cell: ({ getValue }) => formatDate(String(getValue())) },
  ], []);
  // eslint-disable-next-line react-hooks/incompatible-library -- TanStack Table manages its own state; the compiler correctly skips memoizing this component.
  const table = useReactTable({ data: leads, columns, state: { sorting }, onSortingChange: setSorting, getCoreRowModel: getCoreRowModel(), getSortedRowModel: getSortedRowModel(), getPaginationRowModel: getPaginationRowModel(), initialState: { pagination: { pageSize: 25 } } });
  return (
    <div className="rounded-2xl border bg-card">
      <Table>
        <THead>
          {table.getHeaderGroups().map((hg) => (
            <TR key={hg.id}>
              {hg.headers.map((h) => (
                <TH key={h.id} aria-sort={h.column.getIsSorted() === "asc" ? "ascending" : h.column.getIsSorted() === "desc" ? "descending" : "none"}>
                  <button className="inline-flex items-center gap-1" onClick={h.column.getToggleSortingHandler()}>{flexRender(h.column.columnDef.header, h.getContext())}<ArrowUpDown className="size-3" /></button>
                </TH>
              ))}
            </TR>
          ))}
        </THead>
        <TBody>
          {table.getRowModel().rows.map((r) => <TR key={r.id}>{r.getVisibleCells().map((c) => <TD key={c.id}>{flexRender(c.column.columnDef.cell, c.getContext())}</TD>)}</TR>)}
          {!leads.length && <TR><TD colSpan={8} className="py-10 text-center text-muted-foreground">לא נמצאו לידים</TD></TR>}
        </TBody>
      </Table>
      <div className="flex items-center justify-between border-t px-4 py-3 text-sm">
        <span className="text-muted-foreground">{leads.length} לידים · עמוד {table.getState().pagination.pageIndex + 1} מתוך {Math.max(1, table.getPageCount())}</span>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()}>הקודם</Button>
          <Button variant="outline" size="sm" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()}>הבא</Button>
        </div>
      </div>
    </div>
  );
}
