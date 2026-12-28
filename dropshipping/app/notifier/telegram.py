from __future__ import annotations

import time
from typing import Any

import requests

from ..config import Settings
from ..errors import ExternalApiError
from ..http import call
from .base import Button

MAX_RETRY_WAIT_S = 60


class TelegramNotifier:
    channel = "telegram"

    def __init__(self, settings: Settings, session: requests.Session | None = None) -> None:
        self._base = f"https://api.telegram.org/bot{settings.telegram_bot_token.get_secret_value()}"
        self._chat_id = settings.telegram_chat_id
        self._session = session or requests.Session()

    def api(self, method: str, params: dict[str, Any], *, timeout: float = 30) -> Any:
        for attempt in range(2):
            status, body = call(
                self._session, "Telegram", "POST", f"{self._base}/{method}", json=params, timeout=timeout
            )
            if body.get("ok"):
                return body.get("result")
            wait = (body.get("parameters") or {}).get("retry_after")
            if status == 429 and wait and attempt == 0 and wait <= MAX_RETRY_WAIT_S:
                time.sleep(wait)
                continue
            break
        raise ExternalApiError(f"Telegram {method}: HTTP {status}: {body.get('description')}")

    def send(self, html: str, buttons: list[Button] | None = None) -> None:
        params: dict[str, Any] = {
            "chat_id": self._chat_id,
            "text": html,
            "parse_mode": "HTML",
            "link_preview_options": {"is_disabled": True},
        }
        if buttons:
            params["reply_markup"] = {
                "inline_keyboard": [[{"text": b.label, "callback_data": b.action} for b in buttons]]
            }
        self.api("sendMessage", params)
