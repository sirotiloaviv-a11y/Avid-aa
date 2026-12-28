"""Spend rules, kept free of I/O so they are easy to test."""

from __future__ import annotations

from decimal import Decimal

from ..errors import GuardrailViolation
from ..models import AdCampaignDraft, AdMetrics, PauseRule


def check_launch(draft: AdCampaignDraft, *, kill_switch: bool, max_daily_budget: Decimal, committed: Decimal) -> None:
    """Raise unless launching ``draft`` is within every limit.

    ``MAX_DAILY_BUDGET`` caps the sum over all campaigns, because ten campaigns
    that each respect a per-campaign cap still spend ten times that cap.
    """
    if kill_switch:
        raise GuardrailViolation("Kill switch is active: no campaign can be launched")
    budget = draft.ad_set.daily_budget
    if committed + budget > max_daily_budget:
        raise GuardrailViolation(
            f"Daily budget cap: {budget} plus {committed} already committed is over "
            f"MAX_DAILY_BUDGET ({max_daily_budget}). Retire a campaign first"
        )


def pause_reason(metrics: AdMetrics, rule: PauseRule) -> str | None:
    """Why this campaign must be paused, or None if it may keep running."""
    if metrics.conversions == 0:
        if metrics.spend >= rule.max_spend_without_conversion:
            return f"Spent {metrics.spend:.2f} with no conversions (limit {rule.max_spend_without_conversion})"
        return None
    cpa = metrics.spend / metrics.conversions
    if cpa > rule.max_cpa:
        return f"CPA {cpa:.2f} is over the {rule.max_cpa} limit ({metrics.conversions} conversions)"
    return None
