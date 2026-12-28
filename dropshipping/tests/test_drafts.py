from decimal import Decimal

import pytest
from conftest import make_product
from pydantic import ValidationError

from app.ads_manager import build_ad_draft
from app.ads_manager.clients import meta_payload
from app.config import Settings
from app.copywriting import clean_title, slugify
from app.creative_studio import build_creative_pack
from app.models import AdCampaignDraft, StoreDraft
from app.store_builder import build_store_draft
from app.store_builder.shopify import product_set_input


def build(settings=None, **product):
    settings, product = settings or Settings(), make_product(**product)
    store = build_store_draft(product, settings)
    creative = build_creative_pack(product, settings)
    return store, creative, build_ad_draft(product, store, creative, settings)


def test_clean_title():
    assert clean_title("🔥2025 New Hot Sale USB-C pet Hair hair roller!! Free Shipping") == "USB-C Pet Hair Roller"
    assert clean_title("PHONE HOLDER FOR CAR") == "Phone Holder for Car"


def test_slug_falls_back_for_non_latin_titles():
    assert slugify("Café Mug & Lid", "P-1") == "cafe-mug-lid"
    assert slugify("מברשת לכלב", "P-1") == "p-1"


def test_store_draft():
    store, _, _ = build()
    assert store.price == Decimal("30.00") and store.compare_at_price == Decimal("37.99")
    assert store.status == "DRAFT" and store.faq and store.shipping_policy and store.returns_policy
    assert build(Settings(compare_at_markup="1"))[0].compare_at_price is None


def test_internal_notes_never_reach_customers():
    store, creative, ads = build()
    text = store.model_dump_json() + creative.model_dump_json() + ads.model_dump_json()
    assert "No refills" in text and "INTERNAL" not in text


def test_shopify_html_is_escaped():
    store, _, _ = build(notes="Features: <script>alert(1)</script>")
    assert "<script>" not in product_set_input(store)["descriptionHtml"]


def test_three_distinct_15_second_ads():
    _, creative, _ = build(title="A very long product title that keeps going and going well past every limit")
    assert len({v.hook for v in creative.variations}) == len({v.primary_text for v in creative.variations}) == 3
    for ad in creative.variations:
        scenes = ad.video_script
        assert scenes[0].start_s == 0 and scenes[-1].end_s == 15
        assert all(a.end_s == b.start_s for a, b in zip(scenes, scenes[1:]))


def test_budget_is_clamped_and_cpa_limited_to_break_even():
    settings = Settings(default_daily_budget=80, max_daily_budget=20, max_cpa=25)
    _, _, ads = build(settings, est_price="20")  # net margin 20-4-3-0.6 = 12.40
    assert ads.ad_set.daily_budget == 20
    assert ads.pause_rule.max_cpa == Decimal("12.40")


def test_active_status_cannot_be_represented():
    store, _, ads = build()
    with pytest.raises(ValidationError):
        AdCampaignDraft.model_validate({**ads.model_dump(), "status": "ACTIVE"})
    with pytest.raises(ValidationError):
        StoreDraft.model_validate({**store.model_dump(), "status": "ACTIVE"})


def test_meta_payload():
    body = meta_payload(build(Settings(default_daily_budget="12.50"))[2], page_id="1", pixel_id="2")
    assert body["ad_set"]["daily_budget"] == 1250
    assert body["campaign"]["status"] == body["ad_set"]["status"] == "PAUSED"
    assert body["campaign"]["is_adset_budget_sharing_enabled"] is False
    assert len(body["creatives"]) == 3
