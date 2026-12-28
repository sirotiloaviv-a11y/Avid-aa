from __future__ import annotations

from typing import Any

import pytest

from app.config import Settings
from app.errors import ExternalApiError
from app.models import CandidateProduct
from app.pipeline import Pipeline
from app.storage import Storage

LIVE = dict(
    telegram_bot_token="123:SECRET",
    telegram_chat_id=42,
    enable_live_shopify=True,
    shopify_store_domain="acme.myshopify.com",
    shopify_client_id="cid",
    shopify_client_secret="shop-secret",
    enable_live_ads=True,
    meta_access_token="meta-secret",
    meta_ad_account_id="act_1",
    meta_page_id="page",
    meta_pixel_id="pixel",
)


@pytest.fixture(autouse=True)
def isolated(tmp_path, monkeypatch):
    """No test may see the developer's .env, environment or database."""
    monkeypatch.chdir(tmp_path)
    for name in Settings.model_fields:
        monkeypatch.delenv(name.upper(), raising=False)


def make_product(**overrides: Any) -> CandidateProduct:
    base = dict(
        product_id="P-1", title="Pet Hair Roller", supplier_url="https://s.example.com/1",
        supplier_cost="4", shipping_cost="3", est_price="30", ad_days_running=60, weight_kg=0.4,
        fragile=False, category="pets", image_url="https://i.example.com/1.jpg",
        notes="Features: no refills; one-press emptying | INTERNAL supplier is slow",
    )  # fmt: skip
    return CandidateProduct(**{**base, **overrides})


class ListSource:
    def __init__(self, *products: CandidateProduct) -> None:
        self.products = products

    def fetch(self):
        return [p.model_dump() for p in self.products]


class FakeNotifier:
    channel = "telegram"

    def __init__(self) -> None:
        self.sent: list[tuple[str, list]] = []
        self.down = False

    def send(self, html, buttons=None):
        if self.down:
            raise ExternalApiError("down")
        self.sent.append((html, buttons or []))


class FakeResponse:
    def __init__(self, body: Any, status: int = 200) -> None:
        self.status_code, self._body = status, body

    def json(self):
        return self._body


class FakeSession:
    """Records requests; ``responder(method, url, kwargs)`` returns a body, a response or raises."""

    def __init__(self, responder) -> None:
        self.responder = responder
        self.calls: list[tuple[str, str, dict]] = []

    def request(self, method, url, **kwargs):
        self.calls.append((method, url, kwargs))
        result = self.responder(method, url, kwargs)
        return result if isinstance(result, FakeResponse) else FakeResponse(result)


@pytest.fixture
def notifier():
    return FakeNotifier()


@pytest.fixture
def storage():
    store = Storage(":memory:")
    yield store
    store.close()


@pytest.fixture
def make_pipeline(storage, notifier, tmp_path):
    def build(*, settings: dict | None = None, **kwargs) -> Pipeline:
        return Pipeline(Settings(output_dir=tmp_path / "out", **(settings or {})), storage, notifier, **kwargs)

    return build
