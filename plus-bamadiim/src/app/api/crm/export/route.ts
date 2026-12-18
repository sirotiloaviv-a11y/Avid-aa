import { requireUser } from "@/lib/session";
import { apiError } from "@/lib/http";
import { queryLeads } from "@/lib/crm-queries";
import { csvCell, STAGE_LABEL } from "@/lib/crm";
import { audit } from "@/lib/audit";

/** Excel-compatible export (UTF-8 BOM CSV), scoped by permissions, with formula-injection guard. */
export async function GET(req: Request) {
  try {
    const user = await requireUser("crm.leads.import");
    const sp = Object.fromEntries(new URL(req.url).searchParams);
    const leads = await queryLeads(user, sp);
    const header = ["שם", "טלפון", "אימייל", "סטטוס", "מקור", "מסלול", "אחראי", "מועד חזרה", "נוצר", "UTM", "הסכמה לדיוור"];
    const lines = leads.map((l) => [l.name, l.phone, l.email, STAGE_LABEL[l.stage], l.source, l.plan, l.owner, l.followUp?.slice(0, 10), l.createdAt.slice(0, 10), l.utmCampaign, l.marketingConsent ? "כן" : "לא"].map(csvCell).join(","));
    await audit({ actorId: user.id, action: "lead.export", entity: "Lead", meta: { count: leads.length } });
    return new Response("\uFEFF" + [header.join(","), ...lines].join("\r\n"), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="leads-${new Date().toISOString().slice(0, 10)}.csv"` } });
  } catch (e) { return apiError(e); }
}
