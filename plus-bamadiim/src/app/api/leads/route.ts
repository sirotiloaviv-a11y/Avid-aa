import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { apiError, assertSameOrigin, clientIp } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { sha256 } from "@/lib/crypto";
import { pickSalesRep } from "@/lib/assignment";
import { recordActivity, notify } from "@/lib/events";
import { normalizePhone } from "@/lib/crm";

const LeadForm = z.object({
  firstName: z.string().trim().min(2).max(60),
  lastName: z.string().trim().min(1).max(60),
  phone: z.string().trim().regex(/^0\d{1,2}-?\d{7}$/, "מספר טלפון לא תקין"),
  email: z.string().trim().email().max(200).optional().or(z.literal("")),
  goals: z.string().max(1000).optional(),
  planSlug: z.string().max(40).optional(),
  marketingConsent: z.boolean().default(false),
  privacyConsent: z.literal(true, { message: "יש לאשר את מדיניות הפרטיות" }),
  quiz: z.record(z.string(), z.union([z.string().max(200), z.number(), z.array(z.string().max(100)).max(10)])).optional(),
  utm: z.object({ source: z.string().max(80).optional(), medium: z.string().max(80).optional(), campaign: z.string().max(80).optional() }).optional(),
  website: z.string().max(0).optional(), // honeypot
});

/** Public lead capture (landing pages, quiz, contact). Rate-limited, validated, consent recorded, auto-assigned. */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const rl = await rateLimit(`lead:${sha256(clientIp(req))}`, 8, 3600);
    if (!rl.ok) return NextResponse.json({ error: "יותר מדי פניות. נסו שוב מאוחר יותר." }, { status: 429 });
    const d = LeadForm.parse(await req.json());
    const campaign = d.utm?.campaign ? await db.marketingCampaign.findUnique({ where: { utmCampaign: d.utm.campaign } }) : null;
    const plan = d.planSlug ? await db.plan.findUnique({ where: { slug: d.planSlug } }) : null;
    const existing = await db.lead.findFirst({ where: { phone: { contains: normalizePhone(d.phone).slice(-7) }, mergedIntoId: null, archivedAt: null } });
    if (existing) {
      await db.leadActivity.create({ data: { leadId: existing.id, type: "SYSTEM", content: `השאיר/ה פרטים שוב${d.quiz ? " (שאלון התאמה)" : ""}` } });
      return NextResponse.json({ ok: true });
    }
    const ownerId = await pickSalesRep();
    const source = d.quiz ? "QUIZ" : campaign?.source ?? (d.utm?.source?.toLowerCase().includes("insta") ? "INSTAGRAM" : d.utm?.source?.toLowerCase().includes("tiktok") ? "TIKTOK" : "LANDING_PAGE");
    const lead = await db.lead.create({
      data: {
        firstName: d.firstName, lastName: d.lastName, phone: d.phone, email: d.email || null, goals: d.goals, source, ownerId, requestedPlanId: plan?.id,
        marketingConsent: d.marketingConsent, quizAnswers: d.quiz, utmSource: d.utm?.source, utmMedium: d.utm?.medium, utmCampaign: d.utm?.campaign, campaignId: campaign?.id,
        activities: { create: { type: "SYSTEM", content: d.quiz ? "מילא/ה שאלון התאמה באתר" : "השאיר/ה פרטים באתר" } },
      },
    });
    await db.consentRecord.createMany({ data: [
      { leadPhone: d.phone, kind: "PRIVACY", granted: true, source: "website_form" },
      { leadPhone: d.phone, kind: "MARKETING", granted: d.marketingConsent, source: "website_form" },
    ] });
    await recordActivity("lead.created", `ליד חדש מהאתר: ${d.firstName}`, "INFO", { leadId: lead.id });
    if (ownerId) {
      const emp = await db.employee.findUnique({ where: { id: ownerId } });
      if (emp) await notify(emp.userId, { title: "ליד חדש הוקצה אליך", body: d.firstName, href: `/dashboard/crm/${lead.id}`, dedupeKey: `lead:${lead.id}` });
    }
    return NextResponse.json({ ok: true });
  } catch (e) { return apiError(e); }
}
