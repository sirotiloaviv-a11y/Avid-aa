"""Ad platform adapters.

Every object is created paused. No adapter has a method that activates
anything; turning a campaign on is a manual step in the platform's own UI.
"""

from __future__ import annotations

import json
from collections.abc import Callable
from decimal import ROUND_FLOOR, Decimal
from typing import Any, Protocol

import requests

from ..config import Settings
from ..errors import ExternalApiError
from ..http import call
from ..models import AdCampaignDraft, AdMetrics

Refs = dict[str, Any]
SaveRefs = Callable[[Refs], None]


def meta_payload(draft: AdCampaignDraft, *, page_id: str, pixel_id: str) -> dict[str, Any]:
    """Meta Marketing API request bodies. Parent ids are added when sending."""
    minor_units = int((draft.ad_set.daily_budget * 100).to_integral_value(ROUND_FLOOR))
    targeting = draft.ad_set.targeting
    return {
        "campaign": {
            "name": draft.name,
            "objective": "OUTCOME_SALES",
            "status": "PAUSED",
            "special_ad_categories": [],
            # Sharing lets an ad set go up to 20% over its own budget.
            "is_adset_budget_sharing_enabled": False,
        },
        "ad_set": {
            "name": draft.ad_set.name,
            "status": "PAUSED",
            "daily_budget": minor_units,
            "billing_event": "IMPRESSIONS",
            "optimization_goal": "OFFSITE_CONVERSIONS",
            "bid_strategy": "LOWEST_COST_WITHOUT_CAP",
            "promoted_object": {"pixel_id": pixel_id, "custom_event_type": "PURCHASE"},
            "targeting": {
                "geo_locations": {"countries": targeting.countries},
                "age_min": targeting.age_min,
                "age_max": targeting.age_max,
                "targeting_automation": {"advantage_audience": 0},
            },
        },
        "creatives": [
            {
                "name": f"{draft.name} - {c.variant}",
                "object_story_spec": {
                    "page_id": page_id,
                    "link_data": {
                        "link": draft.landing_url,
                        "message": c.primary_text,
                        "name": c.headline,
                        "call_to_action": {"type": c.cta, "value": {"link": draft.landing_url}},
                        **({"picture": draft.image_url} if draft.image_url else {}),
                    },
                },
            }
            for c in draft.creatives
        ],
    }


def tiktok_payload(draft: AdCampaignDraft) -> dict[str, Any]:
    """Illustrative TikTok shape. There is no live client, so it is unverified."""
    return {
        "campaign": {"campaign_name": draft.name, "objective_type": "WEB_CONVERSIONS", "operation_status": "DISABLE"},
        "ad_group": {
            "adgroup_name": draft.ad_set.name,
            "operation_status": "DISABLE",
            "budget_mode": "BUDGET_MODE_DAY",
            "budget": float(draft.ad_set.daily_budget),
            "optimization_event": "COMPLETE_PAYMENT",
            "countries": draft.ad_set.targeting.countries,
        },
        "ads": [
            {"ad_name": f"{draft.name} - {c.variant}", "ad_text": c.hook, "call_to_action": c.cta,
             "landing_page_url": draft.landing_url, "operation_status": "DISABLE"}
            for c in draft.creatives
        ],
    }  # fmt: skip


def api_payload(draft: AdCampaignDraft, settings: Settings) -> dict[str, Any]:
    if draft.platform == "tiktok":
        return tiktok_payload(draft)
    return meta_payload(
        draft, page_id=settings.meta_page_id or "<META_PAGE_ID>", pixel_id=settings.meta_pixel_id or "<META_PIXEL_ID>"
    )


class AdsClient(Protocol):
    mode: str

    def create_paused_campaign(self, draft: AdCampaignDraft, refs: Refs, save: SaveRefs) -> Refs:
        """Create whatever ``refs`` does not already contain, saving after each object."""
        ...

    def pause_campaign(self, refs: Refs) -> None: ...

    def fetch_metrics(self, refs: Refs) -> AdMetrics: ...


class DryRunAdsClient:
    mode = "dry_run"

    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    def create_paused_campaign(self, draft: AdCampaignDraft, refs: Refs, save: SaveRefs) -> Refs:
        api_payload(draft, self._settings)  # exercise the real mapping
        refs = {"mode": self.mode, "campaign_id": f"dry-run-campaign-{draft.product_id}"}
        save(refs)
        return refs

    def pause_campaign(self, refs: Refs) -> None:
        return None

    def fetch_metrics(self, refs: Refs) -> AdMetrics:
        raise ExternalApiError("Dry-run campaigns have no metrics; pass --metrics with a JSON file")


class LiveMetaAdsClient:
    mode = "live"

    def __init__(self, settings: Settings, session: requests.Session | None = None) -> None:
        self._settings = settings
        self._session = session or requests.Session()

    def _call(self, method: str, path: str, params: dict[str, Any]) -> dict[str, Any]:
        encoded = {k: v if isinstance(v, str) else json.dumps(v) for k, v in params.items()}
        status, body = call(
            self._session, "Meta", method,
            f"https://graph.facebook.com/{self._settings.meta_api_version}/{path}",
            headers={"Authorization": f"Bearer {self._settings.meta_access_token.get_secret_value()}"},
            **({"params": encoded} if method == "GET" else {"data": encoded}),
        )  # fmt: skip
        if status != 200 or "error" in body:
            error = body.get("error") or {}
            raise ExternalApiError(
                f"Meta: HTTP {status}, code {error.get('code')}: {error.get('error_user_msg') or error.get('message')}"
            )
        return body

    def _create(self, edge: str, params: dict[str, Any]) -> str:
        return self._call("POST", f"{self._settings.meta_ad_account_id}/{edge}", params)["id"]

    def create_paused_campaign(self, draft: AdCampaignDraft, refs: Refs, save: SaveRefs) -> Refs:
        # Budgets are bare numbers in the account's currency.
        account = self._call("GET", self._settings.meta_ad_account_id, {"fields": "currency"})
        if account.get("currency") != draft.currency:
            raise ExternalApiError(
                f"Meta: ad account currency is {account.get('currency')} but the draft is in {draft.currency}"
            )

        body = meta_payload(draft, page_id=self._settings.meta_page_id, pixel_id=self._settings.meta_pixel_id)
        refs = {"mode": self.mode, **refs}

        def once(key: str, edge: str, params: Callable[[], dict[str, Any]]) -> None:
            if key not in refs:
                refs[key] = self._create(edge, params())
                save(refs)

        once("campaign_id", "campaigns", lambda: body["campaign"])
        once("ad_set_id", "adsets", lambda: {**body["ad_set"], "campaign_id": refs["campaign_id"]})
        for variation, creative in zip(draft.creatives, body["creatives"], strict=True):
            v = variation.variant
            once(f"creative_{v}", "adcreatives", lambda: creative)
            once(
                f"ad_{v}",
                "ads",
                lambda: {
                    "name": creative["name"],
                    "adset_id": refs["ad_set_id"],
                    "creative": {"creative_id": refs[f"creative_{v}"]},
                    "status": "PAUSED",
                },
            )
        return refs

    def pause_campaign(self, refs: Refs) -> None:
        self._call("POST", refs["campaign_id"], {"status": "PAUSED"})

    def fetch_metrics(self, refs: Refs) -> AdMetrics:
        body = self._call(
            "GET", f"{refs['campaign_id']}/insights", {"fields": "spend,actions", "date_preset": "maximum"}
        )
        if not body.get("data"):
            return AdMetrics(spend=Decimal(0), conversions=0)
        row = body["data"][0]
        actions = {a["action_type"]: int(float(a["value"])) for a in row.get("actions", [])}
        # These overlap, so take the broadest one present instead of summing.
        kinds = ("omni_purchase", "purchase", "offsite_conversion.fb_pixel_purchase")
        conversions = next((actions[k] for k in kinds if k in actions), 0)
        return AdMetrics(spend=Decimal(row.get("spend", "0")), conversions=conversions)


def make_ads_client(settings: Settings) -> AdsClient:
    return LiveMetaAdsClient(settings) if settings.enable_live_ads else DryRunAdsClient(settings)
