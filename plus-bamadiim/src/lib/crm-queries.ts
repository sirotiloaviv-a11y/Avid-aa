import "server-only";
import type { LeadSource, LeadStage, Prisma } from "@prisma/client";
import { db } from "./db";
import { leadScope, type AuthzUser } from "./rbac";
import { SOURCE_LABEL } from "./crm";

export async function queryLeads(user: AuthzUser, f: { q?: string; owner?: string; stage?: string; source?: string; archived?: string }) {
  const where: Prisma.LeadWhereInput = { ...leadScope(user), mergedIntoId: null, archivedAt: f.archived === "1" ? { not: null } : null };
  if (f.q) where.OR = [{ firstName: { contains: f.q, mode: "insensitive" } }, { lastName: { contains: f.q, mode: "insensitive" } }, { phone: { contains: f.q } }, { email: { contains: f.q, mode: "insensitive" } }];
  if (f.owner) where.ownerId = f.owner === "none" ? null : f.owner;
  if (f.stage) where.stage = f.stage as LeadStage;
  if (f.source) where.source = f.source as LeadSource;
  const leads = await db.lead.findMany({ where, include: { owner: { include: { user: { select: { firstName: true, lastName: true } } } }, requestedPlan: { select: { name: true } } }, orderBy: [{ stageOrder: "asc" }, { createdAt: "desc" }], take: 2000 });
  const now = Date.now();
  return leads.map((l) => ({
    id: l.id, name: `${l.firstName} ${l.lastName}`, phone: l.phone, email: l.email, stage: l.stage, source: SOURCE_LABEL[l.source],
    owner: l.owner ? `${l.owner.user.firstName} ${l.owner.user.lastName}` : null, plan: l.requestedPlan?.name ?? null,
    followUp: l.nextFollowUpAt?.toISOString() ?? null, overdue: !!l.nextFollowUpAt && l.nextFollowUpAt.getTime() < now && !["WON", "LOST", "NOT_RELEVANT"].includes(l.stage),
    createdAt: l.createdAt.toISOString(), utmCampaign: l.utmCampaign, marketingConsent: l.marketingConsent,
  }));
}
