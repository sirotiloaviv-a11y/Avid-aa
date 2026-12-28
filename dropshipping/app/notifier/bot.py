"""Long-polling loop: button presses in, pipeline actions out.

A press is accepted only from an allowed user id in the configured chat.
"""

from __future__ import annotations

import logging
import time
from html import escape
from typing import TYPE_CHECKING, Any

from ..errors import PipelineError
from .telegram import TelegramNotifier

if TYPE_CHECKING:
    from ..pipeline import Pipeline

log = logging.getLogger(__name__)
POLL_SECONDS = 25


class TelegramBot:
    def __init__(self, pipeline: Pipeline, telegram: TelegramNotifier) -> None:
        self._pipeline = pipeline
        self._telegram = telegram
        self._settings = pipeline.settings
        self._offset = 0
        self._next_ad_check = 0.0
        self._failing_checks: set[str] = set()

    def run(self) -> None:
        log.info("Bot started (mode: %s). Press Ctrl+C to stop.", self._settings.mode)
        while True:
            # A failure must not stop the loop: it also runs the auto-pause checks.
            try:
                self.check_ads_if_due()
                self._pipeline.resume()
                self.poll_once()
            except PipelineError as exc:
                log.error("%s", exc)
                time.sleep(5)
            except Exception:
                log.exception("Unexpected error")
                time.sleep(5)

    def poll_once(self, wait: int = POLL_SECONDS) -> None:
        updates = self._telegram.api(
            "getUpdates",
            {"offset": self._offset, "timeout": wait, "allowed_updates": ["callback_query"]},
            timeout=wait + 10,
        )
        for update in updates:
            self._offset = update["update_id"] + 1
            if "callback_query" in update:
                self.handle(update["callback_query"])

    def handle(self, query: dict[str, Any]) -> None:
        user_id = (query.get("from") or {}).get("id")
        message = query.get("message") or {}
        chat_id = (message.get("chat") or {}).get("id")
        if user_id not in self._settings.allowed_user_ids or chat_id != self._settings.telegram_chat_id:
            log.warning("Ignored a button press from user %s", user_id)
            self._answer(query, "Not authorised")
            return

        self._answer(query, "Working on it")
        try:
            result = self._pipeline.dispatch(query.get("data") or "", actor=f"telegram:{user_id}")
        except PipelineError as exc:
            # Buttons stay in place so the operator can retry.
            self._telegram.send(f"⚠️ {escape(str(exc))}")
            return
        self._remove_buttons(chat_id, message.get("message_id"))
        self._telegram.send(f"✅ {escape(result)}")
        self._pipeline.flush_notifications()

    def check_ads_if_due(self) -> None:
        if not self._settings.enable_live_ads or time.monotonic() < self._next_ad_check:
            return
        self._next_ad_check = time.monotonic() + self._settings.ad_check_interval_seconds
        failing = set()
        for check in self._pipeline.check_ads():
            if check.error:
                failing.add(check.product_id)
                # Unmonitored spend is worth an alert, but only once per outage.
                if check.product_id not in self._failing_checks:
                    self._telegram.send(
                        f"🚨 <b>Ad check failed for {check.product_id}</b>\n{escape(check.error)}\n"
                        "Auto-pause is not protecting this campaign. Check it in Ads Manager."
                    )
        self._failing_checks = failing

    def _answer(self, query: dict[str, Any], text: str) -> None:
        try:
            self._telegram.api("answerCallbackQuery", {"callback_query_id": query["id"], "text": text})
        except PipelineError as exc:
            log.info("%s", exc)  # cosmetic, and expected for presses made while the bot was down

    def _remove_buttons(self, chat_id: int, message_id: int | None) -> None:
        try:
            self._telegram.api(
                "editMessageReplyMarkup",
                {"chat_id": chat_id, "message_id": message_id, "reply_markup": {"inline_keyboard": []}},
            )
        except PipelineError as exc:
            log.info("%s", exc)
