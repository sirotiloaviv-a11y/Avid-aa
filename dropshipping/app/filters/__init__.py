"""Hard filters. Any failure rejects the product; every failure is reported."""

from __future__ import annotations

from decimal import Decimal

from ..models import CandidateProduct, FilterResult

MAX_WEIGHT_KG = 2.0
MIN_MARGIN_RATIO = Decimal("0.45")


def apply_hard_filters(product: CandidateProduct) -> FilterResult:
    failures: list[str] = []
    if product.fragile:
        failures.append("Fragile: high breakage and refund risk")
    if product.weight_kg > MAX_WEIGHT_KG:
        failures.append(f"Too heavy: {product.weight_kg:g} kg is over the {MAX_WEIGHT_KG:g} kg limit")

    margin = product.net_margin_before_ads
    if margin < MIN_MARGIN_RATIO * product.est_price:
        failures.append(
            f"Margin too thin: {margin:.2f} is {product.margin_ratio:.1%} of price, "
            f"below the {MIN_MARGIN_RATIO:.0%} minimum"
        )
    if failures:
        return FilterResult(passed=False, reasons=failures)
    return FilterResult(
        passed=True, reasons=[f"Passed all hard filters with a {product.margin_ratio:.1%} margin before ads"]
    )
