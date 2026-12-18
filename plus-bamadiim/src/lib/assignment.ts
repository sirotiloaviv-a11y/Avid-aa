import type { Prisma, PrismaClient } from "@prisma/client";
import { db } from "./db";

type Tx = Prisma.TransactionClient | PrismaClient;

/**
 * Round-robin lead distribution between active sales reps, weighted, and skipping reps on leave.
 * Picks the rep with the fewest leads assigned in the last 30 days relative to their weight;
 * ties broken by least-recently assigned. Deterministic and restart-safe (state lives in the DB).
 */
export async function pickSalesRep(tx: Tx = db): Promise<string | null> {
  const reps = await tx.employee.findMany({
    where: { status: "ACTIVE", user: { isActive: true, role: { key: "SALES_REP" } } },
    select: { id: true, roundRobinWeight: true },
  });
  if (!reps.length) return null;
  const since = new Date(Date.now() - 30 * 86400000);
  const counts = await tx.lead.groupBy({ by: ["ownerId"], where: { ownerId: { in: reps.map((r) => r.id) }, createdAt: { gte: since } }, _count: true, _max: { createdAt: true } });
  const byId = new Map(counts.map((c) => [c.ownerId, c]));
  return reps
    .map((r) => {
      const c = byId.get(r.id);
      return { id: r.id, load: (c?._count ?? 0) / Math.max(1, r.roundRobinWeight), last: c?._max.createdAt?.getTime() ?? 0 };
    })
    .sort((a, b) => a.load - b.load || a.last - b.last || a.id.localeCompare(b.id))[0].id;
}

/** Assign a coach by workload: lowest active-clients / capacity ratio, never above capacity. */
export async function pickCoach(kind: "FINANCIAL" | "DIGITAL" = "FINANCIAL", tx: Tx = db): Promise<string | null> {
  const role = kind === "FINANCIAL" ? "FINANCIAL_COACH" : "DIGITAL_MENTOR";
  const coaches = await tx.employee.findMany({
    where: { status: "ACTIVE", user: { isActive: true, role: { key: role } } },
    select: { id: true, maxClients: true, _count: { select: { coachAssignments: { where: { active: true } } } } },
  });
  const ranked = coaches
    .map((c) => ({ id: c.id, ratio: c._count.coachAssignments / Math.max(1, c.maxClients), full: c._count.coachAssignments >= c.maxClients }))
    .filter((c) => !c.full)
    .sort((a, b) => a.ratio - b.ratio || a.id.localeCompare(b.id));
  return ranked[0]?.id ?? null;
}
