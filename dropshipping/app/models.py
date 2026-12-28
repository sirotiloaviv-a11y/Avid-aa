"""Pydantic schemas shared by every module.

Money is ``Decimal`` throughout: the qualification rule is a threshold, and
binary floats get boundary cases wrong.
"""

from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal
from enum import StrEnum
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

PAYMENT_FEE_RATE = Decimal("0.03")
CENT = Decimal("0.01")

# Used in Telegram callback data (64-byte limit) and as a directory name, so
# the alphabet is deliberately narrow.
ProductId = Annotated[str, Field(pattern=r"^[A-Za-z0-9][A-Za-z0-9_-]{0,47}$")]
Money = Annotated[Decimal, Field(ge=0, le=1_000_000)]


def cents(value: Decimal) -> Decimal:
    return value.quantize(CENT, rounding=ROUND_HALF_UP)


class Status(StrEnum):
    NEW = "NEW"
    APPROVED = "APPROVED"
    SKIPPED = "SKIPPED"
    DRAFT_READY = "DRAFT_READY"
    LIVE_PAUSED = "LIVE_PAUSED"


class CandidateProduct(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, frozen=True)

    product_id: ProductId
    title: str = Field(min_length=3, max_length=300)
    supplier_url: str
    supplier_cost: Money
    shipping_cost: Money
    est_price: Annotated[Decimal, Field(gt=0, le=1_000_000)]
    ad_days_running: int = Field(ge=0)
    weight_kg: float = Field(gt=0, allow_inf_nan=False)
    fragile: bool
    category: str = Field(min_length=1)
    image_url: str = ""
    notes: str = ""

    @field_validator("supplier_url", "image_url")
    @classmethod
    def _http_url(cls, value: str, info) -> str:
        if not value and info.field_name == "image_url":
            return value
        if not value.startswith(("https://", "http://")):
            raise ValueError("must be an http(s) URL")
        return value

    @field_validator("category")
    @classmethod
    def _lower(cls, value: str) -> str:
        return value.lower()

    @property
    def payment_fee(self) -> Decimal:
        return self.est_price * PAYMENT_FEE_RATE

    @property
    def net_margin_before_ads(self) -> Decimal:
        """Also the break-even CPA: spend more than this per sale and you lose money."""
        return self.est_price - self.supplier_cost - self.shipping_cost - self.payment_fee

    @property
    def margin_ratio(self) -> Decimal:
        return self.net_margin_before_ads / self.est_price


class FilterResult(BaseModel):
    passed: bool
    reasons: list[str]


class ScoreResult(BaseModel):
    score: int = Field(ge=0, le=100)
    longevity: float
    margin: float
    low_risk: float
    reasons: list[str]


class Qualification(BaseModel):
    """Verdict for one product. ``score`` is None when a hard filter rejected it."""

    passed: bool
    score: ScoreResult | None
    reasons: list[str]


# --- Store -----------------------------------------------------------------


class FaqItem(BaseModel):
    question: str
    answer: str


class StoreReference(BaseModel):
    """Pointer to a store and payment setup the merchant already owns."""

    store_domain: str
    payment_provider_ref: str


class StoreDraft(BaseModel):
    product_id: ProductId
    title: str
    slug: str
    description: str
    benefits: list[str]
    faq: list[FaqItem]
    price: Money
    compare_at_price: Money | None
    currency: str
    seo_title: str
    seo_description: str
    product_type: str
    tags: list[str]
    image_urls: list[str]
    supplier_cost: Money
    weight_kg: float
    shipping_policy: str
    returns_policy: str
    store: StoreReference
    review_notes: list[str]
    # The pipeline has no way to express a published product.
    status: Literal["DRAFT"] = "DRAFT"


# --- Creative --------------------------------------------------------------


class ScriptScene(BaseModel):
    start_s: int
    end_s: int
    visual: str
    voiceover: str
    on_screen_text: str


class AdVariation(BaseModel):
    variant: Literal["A", "B", "C"]
    angle: str
    hook: str
    primary_text: str
    headline: str = Field(max_length=40)
    cta: Literal["SHOP_NOW", "LEARN_MORE", "BUY_NOW"]
    video_script: list[ScriptScene]


class CreativeBrief(BaseModel):
    variant: Literal["A", "B", "C"]
    objective: str
    audience: str
    aspect_ratios: list[str]
    duration_s: int = 15
    image_prompt: str
    video_prompt: str
    reference_images: list[str]
    must_avoid: list[str]


class CreativePack(BaseModel):
    product_id: ProductId
    variations: list[AdVariation] = Field(min_length=3, max_length=3)
    briefs: list[CreativeBrief] = Field(min_length=3, max_length=3)


# --- Ads -------------------------------------------------------------------


class Targeting(BaseModel):
    countries: list[str] = Field(min_length=1)
    age_min: int = Field(ge=18, le=65)
    age_max: int = Field(ge=18, le=65)
    interest_keywords: list[str]


class PauseRule(BaseModel):
    max_cpa: Money
    max_spend_without_conversion: Money


class AdSetDraft(BaseModel):
    name: str
    daily_budget: Annotated[Decimal, Field(gt=0)]
    optimization_event: Literal["PURCHASE"] = "PURCHASE"
    targeting: Targeting
    status: Literal["PAUSED"] = "PAUSED"


class AdCampaignDraft(BaseModel):
    """``status`` admits only PAUSED: an active campaign cannot be represented."""

    product_id: ProductId
    platform: Literal["meta", "tiktok"]
    name: str
    objective: Literal["SALES"] = "SALES"
    status: Literal["PAUSED"] = "PAUSED"
    currency: str
    landing_url: str
    image_url: str
    ad_set: AdSetDraft
    creatives: list[AdVariation] = Field(min_length=3, max_length=3)
    pause_rule: PauseRule
    notes: list[str] = []


class AdMetrics(BaseModel):
    """Lifetime totals for one campaign."""

    spend: Money
    conversions: int = Field(ge=0)
