import { randomToken } from "../crypto";
import { db } from "../db";
import { getProvider } from "./providers";
import { splitVat } from "../money";
import { getSettings } from "../settings";
import { audit } from "../audit";

/**
 * Create a deal + pending payment for a lead and return the provider's HOSTED checkout URL.
 * Card data is never entered on our domain.
 */
export async function createPaymentLink(opts: { leadId: string; planId: string; repId?: string | null; actorId?: string | null; couponCode?: string | null }) {
  const [lead, plan, settings] = await Promise.all([
    db.lead.findUniqueOrThrow({ where: { id: opts.leadId } }),
    db.plan.findUniqueOrThrow({ where: { id: opts.planId } }),
    getSettings(),
  ]);
  if (!plan.isActive) throw new Error("המסלול אינו פעיל");
  let amount = plan.monthlyPrice;
  if (opts.couponCode) {
    const c = await db.coupon.findUnique({ where: { code: opts.couponCode.toUpperCase() } });
    if (c && c.isActive && (!c.validUntil || c.validUntil > new Date()) && (!c.maxRedemptions || c.redemptions < c.maxRedemptions)) {
      const price = Number(plan.monthlyPrice);
      const discounted = c.percentOff ? price * (1 - c.percentOff / 100) : price - Number(c.amountOff ?? 0);
      amount = Math.max(0, Math.round(discounted * 100) / 100) as never;
    }
  }
  const provider = getProvider();
  const reference = `PB-${Date.now().toString(36)}-${randomToken(6)}`;
  const { vat } = splitVat(amount.toString(), settings.vatRate);
  const deal = await db.deal.create({ data: { leadId: lead.id, repId: opts.repId ?? lead.ownerId, planId: plan.id, amount, status: "PAYMENT_PENDING" } });
  await db.payment.create({ data: { provider: provider.key, reference, amount, vatAmount: vat.toString(), dealId: deal.id, customerId: lead.customerId } });
  const { url } = await provider.createCheckout({
    reference, amount: amount.toString(), currency: "ILS", description: `פלוס במדים — ${plan.name}`, customerName: `${lead.firstName} ${lead.lastName}`, customerEmail: lead.email,
    successUrl: `${process.env.APP_URL}/checkout/success?ref=${reference}`, cancelUrl: `${process.env.APP_URL}/checkout/cancel?ref=${reference}`, recurring: true,
  });
  await db.lead.update({ where: { id: lead.id }, data: { stage: "PAYMENT_LINK_SENT", requestedPlanId: plan.id } });
  await db.leadActivity.create({ data: { leadId: lead.id, type: "PAYMENT_LINK", content: `נוצר קישור תשלום מאובטח (${provider.name}) למסלול ${plan.name}`, actorId: opts.actorId ?? undefined, meta: { reference } } });
  await audit({ actorId: opts.actorId, action: "payment_link.created", entity: "Deal", entityId: deal.id, meta: { reference, provider: provider.key } });
  return { url, reference, dealId: deal.id, provider: provider.key };
}
