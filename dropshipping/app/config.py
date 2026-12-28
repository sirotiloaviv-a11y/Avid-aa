"""Settings from the environment, falling back to ``.env``. Safe by default."""

from __future__ import annotations

import os
from decimal import Decimal
from pathlib import Path
from typing import Annotated, Literal

from dotenv import dotenv_values
from pydantic import BaseModel, Field, SecretStr, TypeAdapter, ValidationError, model_validator

from .errors import PipelineError

ENV_FILE = Path(".env")
# Meta takes budgets in minor units; for these currencies the factor is not 100.
ZERO_DECIMAL_CURRENCIES = {"CLP", "COP", "CRC", "HUF", "ISK", "IDR", "JPY", "KRW", "PYG", "TWD", "VND"}

Positive = Annotated[Decimal, Field(gt=0)]


class Settings(BaseModel):
    database_path: Path = Path("data/pipeline.db")
    output_dir: Path = Path("output")
    currency: str = Field("USD", pattern=r"^[A-Z]{3}$")

    # Telegram
    telegram_bot_token: SecretStr | None = None
    telegram_chat_id: int | None = None
    telegram_allowed_user_ids: str = ""

    # Store
    enable_live_shopify: bool = False
    shopify_store_domain: str = Field(
        "your-store.myshopify.com", pattern=r"^[a-z0-9][a-z0-9-]*\.myshopify\.com$"
    )
    storefront_url: str = ""
    shopify_client_id: str = ""
    shopify_client_secret: SecretStr | None = None
    shopify_admin_token: SecretStr | None = None
    shopify_api_version: str = "2026-10"
    payment_provider_ref: str = "configured-in-shopify-admin"
    compare_at_markup: Decimal = Field(Decimal("1.25"), ge=1, le=3)
    shipping_days_min: int = Field(7, ge=1)
    shipping_days_max: int = Field(14, ge=1)
    returns_days: int = Field(30, ge=0)

    # Ads
    enable_live_ads: bool = False
    ads_platform: Literal["meta", "tiktok"] = "meta"
    meta_access_token: SecretStr | None = None
    meta_ad_account_id: str = Field("", pattern=r"^(act_\d+)?$")
    meta_page_id: str = ""
    meta_pixel_id: str = ""
    meta_api_version: str = "v26.0"
    target_countries: str = "US"

    # Guardrails
    kill_switch_active: bool = False
    max_daily_budget: Positive = Decimal("50")
    default_daily_budget: Positive = Decimal("10")
    max_cpa: Positive = Decimal("25")
    max_spend_without_conversion: Positive = Decimal("30")
    ad_check_interval_seconds: int = Field(900, ge=60)

    @property
    def any_live(self) -> bool:
        return self.enable_live_shopify or self.enable_live_ads

    @property
    def mode(self) -> str:
        """Short tag bound into launch buttons: store then ads, l=live d=dry-run."""
        return ("l" if self.enable_live_shopify else "d") + ("l" if self.enable_live_ads else "d")

    @property
    def telegram_configured(self) -> bool:
        return self.telegram_bot_token is not None and self.telegram_chat_id is not None

    @property
    def allowed_user_ids(self) -> set[int]:
        ids = {int(x) for x in self.telegram_allowed_user_ids.split(",") if x.strip()}
        if not ids and self.telegram_chat_id is not None and self.telegram_chat_id > 0:
            return {self.telegram_chat_id}  # private chat: chat id == user id
        return ids

    @property
    def countries(self) -> list[str]:
        return [c.strip().upper() for c in self.target_countries.split(",") if c.strip()]

    @property
    def storefront(self) -> str:
        return (self.storefront_url or f"https://{self.shopify_store_domain}").rstrip("/")

    @model_validator(mode="after")
    def _consistent(self) -> "Settings":
        try:
            allowed = self.allowed_user_ids
        except ValueError:
            raise ValueError("TELEGRAM_ALLOWED_USER_IDS must be comma-separated numbers") from None
        if (self.telegram_bot_token is None) != (self.telegram_chat_id is None):
            raise ValueError("set both TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID, or neither")
        if self.telegram_configured and not allowed:
            raise ValueError("a group TELEGRAM_CHAT_ID needs TELEGRAM_ALLOWED_USER_IDS")
        if self.shipping_days_max < self.shipping_days_min:
            raise ValueError("SHIPPING_DAYS_MAX is below SHIPPING_DAYS_MIN")
        if not self.countries:
            raise ValueError("TARGET_COUNTRIES is empty")
        if self.any_live and not self.telegram_configured:
            raise ValueError("live mode needs Telegram: it is the only place a launch can be approved")
        if self.enable_live_shopify:
            has_app = self.shopify_client_id and self.shopify_client_secret
            if self.shopify_store_domain.startswith("your-store.") or not (has_app or self.shopify_admin_token):
                raise ValueError(
                    "ENABLE_LIVE_SHOPIFY needs SHOPIFY_STORE_DOMAIN and either "
                    "SHOPIFY_CLIENT_ID + SHOPIFY_CLIENT_SECRET or SHOPIFY_ADMIN_TOKEN"
                )
        if self.enable_live_ads:
            if self.ads_platform != "meta":
                raise ValueError("live ads are implemented for Meta only; TikTok is dry-run")
            if not (self.meta_access_token and self.meta_ad_account_id and self.meta_page_id and self.meta_pixel_id):
                raise ValueError(
                    "ENABLE_LIVE_ADS needs META_ACCESS_TOKEN, META_AD_ACCOUNT_ID, META_PAGE_ID and META_PIXEL_ID"
                )
            if self.currency in ZERO_DECIMAL_CURRENCIES:
                raise ValueError(f"live ads do not support {self.currency}")
        return self


def _raw_env(env_file: Path) -> dict[str, str]:
    merged = {**dotenv_values(env_file), **os.environ}
    names = set(Settings.model_fields)
    # A blank value means "unset", so a half-filled .env keeps the defaults.
    return {k.lower(): v.strip() for k, v in merged.items() if k.lower() in names and v and v.strip()}


def load_settings(env_file: Path = ENV_FILE) -> Settings:
    try:
        return Settings(**_raw_env(env_file))
    except ValidationError as exc:
        # Built by hand: pydantic's own rendering echoes input values, i.e. secrets.
        problems = "; ".join(
            f"{'.'.join(map(str, e['loc'])).upper() or 'settings'}: {e['msg']}" for e in exc.errors()
        )
        raise PipelineError(f"Invalid configuration: {problems}") from None


def kill_switch_active(settings: Settings, env_file: Path = ENV_FILE) -> bool:
    """Re-read the switch so flipping it in ``.env`` works without a restart.

    Any source saying "on" wins, and an unreadable value counts as on.
    """
    if settings.kill_switch_active:
        return True
    for source in (dotenv_values(env_file), os.environ):
        raw = (source.get("KILL_SWITCH_ACTIVE") or "").strip()
        if raw:
            try:
                if TypeAdapter(bool).validate_python(raw):
                    return True
            except ValidationError:
                return True
    return False
