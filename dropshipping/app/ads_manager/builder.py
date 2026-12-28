from __future__ import annotations

from ..config import Settings
from ..copywriting import profile_for
from ..models import AdCampaignDraft, AdSetDraft, CandidateProduct, CreativePack, PauseRule, StoreDraft, Targeting, cents


def build_ad_draft(
    product: CandidateProduct, store: StoreDraft, creative: CreativePack, settings: Settings
) -> AdCampaignDraft:
    budget = min(settings.default_daily_budget, settings.max_daily_budget)
    notes = ["Interest keywords are suggestions; the live campaign launches with broad targeting"]
    if budget < settings.default_daily_budget:
        notes.append(f"Budget lowered to MAX_DAILY_BUDGET ({budget})")

    # A sale that costs more than the product earns is a loss even when it is
    # under the global MAX_CPA.
    max_cpa = min(settings.max_cpa, cents(product.net_margin_before_ads))
    name = f"[pipeline] {product.product_id} {store.title}"
    return AdCampaignDraft(
        product_id=product.product_id,
        platform=settings.ads_platform,
        name=name,
        currency=settings.currency,
        landing_url=f"{settings.storefront}/products/{store.slug}",
        image_url=product.image_url,
        ad_set=AdSetDraft(
            name=f"{name} - broad",
            daily_budget=budget,
            targeting=Targeting(
                countries=settings.countries,
                age_min=21,
                age_max=65,
                interest_keywords=list(profile_for(product.category).interests),
            ),
        ),
        creatives=creative.variations,
        pause_rule=PauseRule(max_cpa=max_cpa, max_spend_without_conversion=settings.max_spend_without_conversion),
        notes=notes,
    )
