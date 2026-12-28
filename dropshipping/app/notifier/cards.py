"""Message bodies in Telegram's HTML subset. All dynamic text is escaped."""

from __future__ import annotations

from html import escape

from ..models import AdCampaignDraft, CandidateProduct, CreativePack, Qualification, StoreDraft
from .base import Button


def product_card(product: CandidateProduct, verdict: Qualification, currency: str) -> tuple[str, list[Button]]:
    reasons = "\n".join(f"• {escape(r)}" for r in verdict.reasons)
    text = (
        f"<b>{escape(product.title)}</b>\n"
        f"Score <b>{verdict.score.score if verdict.score else 0}/100</b>  |  {escape(product.category)}\n\n"
        f"Cost: {product.supplier_cost:.2f} {currency}\n"
        f"Shipping: {product.shipping_cost:.2f} {currency}\n"
        f"Est. price: {product.est_price:.2f} {currency}\n"
        f"Net margin before ads: <b>{product.net_margin_before_ads:.2f} {currency}</b> ({product.margin_ratio:.0%})\n\n"
        f"{reasons}\n\n"
        f'<a href="{escape(product.supplier_url)}">Supplier page</a>  |  {product.product_id}'
    )
    pid = product.product_id
    return text, [Button("Approve Product", f"approve:{pid}"), Button("Skip", f"skip:{pid}")]


def launch_effect(mode: str) -> str:
    """What the launch button really does under the current live flags."""
    store = "create a DRAFT product in Shopify" if mode[0] == "l" else "simulate the Shopify product"
    ads = "create a PAUSED Meta campaign" if mode[1] == "l" else "simulate the ad campaign"
    return f"{store} and {ads}"


def preview_card(store: StoreDraft, creative: CreativePack, ads: AdCampaignDraft, mode: str) -> tuple[str, list[Button]]:
    compare = f" (compare at {store.compare_at_price})" if store.compare_at_price else ""
    hooks = "\n".join(f"{v.variant}. {escape(v.hook)}" for v in creative.variations)
    review = "\n".join(f"• {escape(n)}" for n in store.review_notes)
    rule = ads.pause_rule
    text = (
        f"<b>Drafts ready: {escape(store.title)}</b>\n\n"
        f"<b>Store</b>\nPrice: {store.price} {store.currency}{compare}\nURL: {escape(ads.landing_url)}\n\n"
        f"<b>Ads</b> ({ads.platform}, paused)\n"
        f"Daily budget: {ads.ad_set.daily_budget} {ads.currency}\n"
        f"Countries: {escape(', '.join(ads.ad_set.targeting.countries))}\n"
        f"Auto-pause: CPA over {rule.max_cpa}, or {rule.max_spend_without_conversion} spent with no sale\n\n"
        f"<b>Hooks</b>\n{hooks}\n\n"
        f"<b>Check before launch</b>\n{review}\n\n"
        f"Mark Ready to Launch will <b>{launch_effect(mode)}</b>. Nothing is published and no money is spent."
    )
    pid = store.product_id
    return text, [Button("Mark Ready to Launch", f"launch:{mode}:{pid}"), Button("Reject", f"reject:{pid}")]
