"""One place for outbound HTTP, so failures never leak a token.

``requests`` puts the full URL in its exceptions, and a Telegram URL contains
the bot token, so the original exception is never chained or printed.
"""

from __future__ import annotations

from typing import Any

import requests

from .errors import ExternalApiError


def call(
    session: requests.Session, service: str, method: str, url: str, *, timeout: float = 30, **kwargs: Any
) -> tuple[int, dict[str, Any]]:
    """Return (status, JSON object). Does not raise on HTTP error statuses."""
    try:
        response = session.request(method, url, timeout=timeout, allow_redirects=False, **kwargs)
    except requests.RequestException as exc:
        raise ExternalApiError(
            f"{service}: {type(exc).__name__}. The outcome is unknown if this was a write; check {service} before retrying"
        ) from None
    try:
        body = response.json()
    except ValueError:
        body = None
    if not isinstance(body, dict):
        raise ExternalApiError(f"{service}: unexpected response (HTTP {response.status_code})")
    return response.status_code, body
