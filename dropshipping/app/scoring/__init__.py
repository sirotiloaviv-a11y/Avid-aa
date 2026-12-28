"""0-100 score for products that passed the hard filters.

    40  ad longevity   someone has kept paying for this ad
    35  margin         room for ad cost, as a ratio and in absolute money
    25  low risk       weight, shipping share of price, regulated categories
"""

from __future__ import annotations

from ..filters import MAX_WEIGHT_KG, MIN_MARGIN_RATIO, apply_hard_filters
from ..models import CandidateProduct, Qualification, ScoreResult

LONGEVITY_POINTS, MARGIN_POINTS, RISK_POINTS = 40, 35, 25

LONGEVITY_FULL_DAYS = 60
MARGIN_FULL_RATIO = 0.75
MARGIN_FULL_AMOUNT = 30.0  # at this much per sale there is real room for paid traffic
SHIPPING_WORST_SHARE = 0.25

# Categories with extra ad-policy, safety or import requirements.
SENSITIVE_CATEGORIES = {"baby", "beauty", "electronics", "health", "medical", "supplements", "toys"}


def _clip(value: float) -> float:
    return max(0.0, min(1.0, value))


def score_product(product: CandidateProduct) -> ScoreResult:
    longevity = _clip(product.ad_days_running / LONGEVITY_FULL_DAYS)

    floor = float(MIN_MARGIN_RATIO)
    ratio_headroom = _clip((float(product.margin_ratio) - floor) / (MARGIN_FULL_RATIO - floor))
    amount_headroom = _clip(float(product.net_margin_before_ads) / MARGIN_FULL_AMOUNT)
    margin = 0.6 * ratio_headroom + 0.4 * amount_headroom

    shipping_share = float(product.shipping_cost / product.est_price)
    sensitive = product.category in SENSITIVE_CATEGORIES
    risk = (
        0.35 * _clip(product.weight_kg / MAX_WEIGHT_KG)
        + 0.35 * _clip(shipping_share / SHIPPING_WORST_SHARE)
        + 0.30 * sensitive
    )

    parts = (longevity * LONGEVITY_POINTS, margin * MARGIN_POINTS, (1 - risk) * RISK_POINTS)
    reasons = [
        f"Ad longevity {parts[0]:.0f}/{LONGEVITY_POINTS}: running {product.ad_days_running} days",
        f"Margin {parts[1]:.0f}/{MARGIN_POINTS}: {product.net_margin_before_ads:.2f} per sale "
        f"({product.margin_ratio:.0%}), which is the break-even CPA",
        f"Low risk {parts[2]:.0f}/{RISK_POINTS}: {product.weight_kg:g} kg, shipping is {shipping_share:.0%} of price"
        + (f", '{product.category}' has extra ad/import rules" if sensitive else ""),
    ]
    return ScoreResult(
        score=round(sum(parts)),
        longevity=round(parts[0], 1),
        margin=round(parts[1], 1),
        low_risk=round(parts[2], 1),
        reasons=reasons,
    )


def qualify(product: CandidateProduct) -> Qualification:
    verdict = apply_hard_filters(product)
    if not verdict.passed:
        return Qualification(passed=False, score=None, reasons=verdict.reasons)
    score = score_product(product)
    return Qualification(passed=True, score=score, reasons=verdict.reasons + score.reasons)
