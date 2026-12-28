"""Shopify clients.

Both create products with status DRAFT only. Publishing stays a manual step in
Shopify admin.
"""

from __future__ import annotations

from html import escape
from typing import Any, Protocol

import requests

from ..config import Settings
from ..errors import ExternalApiError
from ..http import call
from ..models import StoreDraft

PRODUCT_SET = """
mutation CreateDraft($input: ProductSetInput!) {
  productSet(synchronous: true, input: $input) {
    product { id handle status }
    userErrors { field message }
  }
}
""".strip()


def product_set_input(draft: StoreDraft) -> dict[str, Any]:
    """Map a draft to ``ProductSetInput``."""
    bullets = "".join(f"<li>{escape(b)}</li>" for b in draft.benefits)
    faq = "".join(f"<h4>{escape(f.question)}</h4><p>{escape(f.answer)}</p>" for f in draft.faq)
    variant: dict[str, Any] = {
        "optionValues": [{"optionName": "Title", "name": "Default Title"}],
        "price": str(draft.price),
        "sku": draft.product_id,
        "inventoryItem": {
            "tracked": False,  # stock is the supplier's
            "cost": str(draft.supplier_cost),
            "measurement": {"weight": {"value": draft.weight_kg, "unit": "KILOGRAMS"}},
        },
    }
    if draft.compare_at_price is not None:
        variant["compareAtPrice"] = str(draft.compare_at_price)
    return {
        "title": draft.title,
        "handle": draft.slug,
        "status": draft.status,
        "descriptionHtml": f"<p>{escape(draft.description)}</p><ul>{bullets}</ul><h3>FAQ</h3>{faq}",
        "productType": draft.product_type,
        "tags": draft.tags,
        "seo": {"title": draft.seo_title, "description": draft.seo_description},
        "productOptions": [{"name": "Title", "values": [{"name": "Default Title"}]}],
        "variants": [variant],
        "files": [{"originalSource": url, "contentType": "IMAGE", "alt": draft.title} for url in draft.image_urls],
    }


class ShopifyClient(Protocol):
    mode: str

    def create_draft_product(self, draft: StoreDraft) -> dict[str, Any]:
        """Create the product and return ``{mode, id, handle}``."""
        ...


class DryRunShopifyClient:
    mode = "dry_run"

    def create_draft_product(self, draft: StoreDraft) -> dict[str, Any]:
        product_set_input(draft)  # exercise the real mapping
        return {"mode": self.mode, "id": f"dry-run-product-{draft.product_id}", "handle": draft.slug}


class LiveShopifyClient:
    mode = "live"

    def __init__(self, settings: Settings, session: requests.Session | None = None) -> None:
        self._settings = settings
        self._session = session or requests.Session()
        self._base = f"https://{settings.shopify_store_domain}/admin"

    def _token(self) -> str:
        s = self._settings
        if not (s.shopify_client_id and s.shopify_client_secret):
            return s.shopify_admin_token.get_secret_value()
        # These tokens last 24 h and launches are rare, so fetch one each time.
        status, body = call(
            self._session, "Shopify", "POST", f"{self._base}/oauth/access_token",
            data={
                "grant_type": "client_credentials",
                "client_id": s.shopify_client_id,
                "client_secret": s.shopify_client_secret.get_secret_value(),
            },
        )  # fmt: skip
        if status != 200 or "access_token" not in body:
            raise ExternalApiError(f"Shopify: could not get an access token (HTTP {status})")
        return body["access_token"]

    def create_draft_product(self, draft: StoreDraft) -> dict[str, Any]:
        status, body = call(
            self._session, "Shopify", "POST",
            f"{self._base}/api/{self._settings.shopify_api_version}/graphql.json",
            headers={"X-Shopify-Access-Token": self._token()},
            json={"query": PRODUCT_SET, "variables": {"input": product_set_input(draft)}},
        )  # fmt: skip
        if status != 200 or body.get("errors"):
            raise ExternalApiError(f"Shopify: HTTP {status}: {str(body.get('errors'))[:300]}")
        result = (body.get("data") or {}).get("productSet") or {}
        if result.get("userErrors"):
            raise ExternalApiError("Shopify: " + "; ".join(e["message"] for e in result["userErrors"]))
        if not result.get("product"):
            raise ExternalApiError("Shopify: no product in the response; check Shopify admin before retrying")
        product = result["product"]
        return {"mode": self.mode, "id": product["id"], "handle": product["handle"]}


def make_shopify_client(settings: Settings) -> ShopifyClient:
    return LiveShopifyClient(settings) if settings.enable_live_shopify else DryRunShopifyClient()
