"""Orchestration: the only place where a product changes status.

    NEW --approve--> APPROVED --drafts built--> DRAFT_READY --launch--> LIVE_PAUSED
     |                                              |                      |
     +--skip--> SKIPPED <-----------reject----------+-------retire---------+

LIVE_PAUSED means the store product exists as a draft and the campaign exists
paused (or both were simulated). Nothing here can publish or start spending.
"""

from __future__ import annotations

import json
import logging
from collections.abc import Callable
from dataclasses import dataclass, field
from html import escape
from pathlib import Path

from .ads_manager import api_payload, build_ad_draft, check_launch, make_ads_client, pause_reason
from .ads_manager.clients import AdsClient
from .config import Settings, kill_switch_active
from .creative_studio import build_creative_pack
from .errors import ApprovalRequired, ExternalApiError, GuardrailViolation, InvalidAction, PipelineError
from .ingest import ProductSource, load_candidates
from .models import AdMetrics, Status
from .notifier.base import Button, Notifier
from .notifier.cards import launch_effect, preview_card, product_card
from .scoring import qualify
from .storage import ProductRecord, Storage
from .store_builder import ShopifyClient, build_store_draft, make_shopify_client
from .store_builder.shopify import product_set_input

log = logging.getLogger(__name__)


@dataclass
class RunReport:
    qualified: list[ProductRecord] = field(default_factory=list)
    rejected: list[ProductRecord] = field(default_factory=list)
    duplicates: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)


@dataclass(frozen=True)
class AdCheck:
    product_id: str
    paused: str | None = None
    error: str | None = None


class Pipeline:
    def __init__(
        self,
        settings: Settings,
        storage: Storage,
        notifier: Notifier,
        *,
        shopify: ShopifyClient | None = None,
        ads: AdsClient | None = None,
        kill_switch: Callable[[], bool] | None = None,
    ) -> None:
        self.settings = settings
        self.storage = storage
        self._notifier = notifier
        self._shopify = shopify or make_shopify_client(settings)
        self._ads = ads or make_ads_client(settings)
        self._kill_switch = kill_switch or (lambda: kill_switch_active(settings))

    # --- discovery --------------------------------------------------------

    def ingest(self, source: ProductSource) -> RunReport:
        """Load, qualify and store candidates, then alert on the new ones."""
        loaded = load_candidates(source)
        report = RunReport(errors=loaded.errors)
        for product in loaded.products:
            verdict = qualify(product)
            if not self.storage.add_product(product, verdict):
                report.duplicates.append(product.product_id)
                continue
            (report.qualified if verdict.passed else report.rejected).append(self._require(product.product_id))
        report.qualified.sort(key=lambda r: -r.qualification.score.score)
        self.flush_notifications()
        return report

    # --- notifications ----------------------------------------------------

    def flush_notifications(self) -> None:
        """Send every card not yet delivered on this channel. Failures are retried next time."""
        for record in self.storage.list_products(Status.NEW):
            text, buttons = product_card(record.product, record.qualification, self.settings.currency)
            self._notify_once(record.product.product_id, "product", text, buttons)
        # Keyed by mode: turning on a live flag sends a fresh preview that says so.
        mode = self.settings.mode
        for record in self.storage.list_products(Status.DRAFT_READY):
            pid = record.product.product_id
            text, buttons = preview_card(
                self.storage.get_store_draft(pid), self.storage.get_creative_pack(pid), self.storage.get_ad_draft(pid), mode
            )
            self._notify_once(pid, f"preview-{mode}", text, buttons)

    def _notify_once(self, product_id: str, kind: str, text: str, buttons: list[Button]) -> None:
        channel = self._notifier.channel
        if not self.storage.claim_notification(product_id, kind, channel):
            return
        try:
            self._notifier.send(text, buttons)
        except PipelineError as exc:
            self.storage.release_notification(product_id, kind, channel)
            log.error("Could not send the %s card for %s: %s", kind, product_id, exc)

    # --- operator actions -------------------------------------------------

    def dispatch(self, data: str, *, actor: str) -> str:
        """Run the action encoded in a button."""
        match data.split(":"):
            case ["approve", pid]:
                return self.approve(pid, actor=actor)
            case ["skip", pid]:
                return self.skip(pid, actor=actor)
            case ["reject", pid]:
                return self.reject(pid, actor=actor)
            case ["launch", mode, pid]:
                return self.launch(pid, actor=actor, shown_mode=mode)
        raise InvalidAction("Unknown action")

    def approve(self, product_id: str, *, actor: str) -> str:
        self._move(product_id, Status.NEW, Status.APPROVED, actor, "Product approved")
        self._build_drafts(product_id)
        return f"{product_id} approved. Drafts are ready for review"

    def skip(self, product_id: str, *, actor: str) -> str:
        self._move(product_id, Status.NEW, Status.SKIPPED, actor, "Skipped by operator")
        return f"{product_id} skipped"

    def reject(self, product_id: str, *, actor: str) -> str:
        self._move(product_id, Status.DRAFT_READY, Status.SKIPPED, actor, "Drafts rejected by operator")
        leftovers = [
            f"{kind} {refs.get('id') or refs.get('campaign_id')}"
            for kind in ("store", "ads")
            if (refs := self.storage.get_refs(kind, product_id)).get("mode") == "live"
        ]
        note = f". An earlier launch attempt left unpublished objects to delete by hand: {', '.join(leftovers)}"
        return f"{product_id} rejected" + (note if leftovers else "")

    def retire(self, product_id: str, *, actor: str) -> str:
        """Pause the campaign, stop tracking it and free its budget."""
        self._require(product_id, Status.LIVE_PAUSED)
        refs = self.storage.get_refs("ads", product_id)
        if refs.get("mode") == "live" and self._ads.mode != "live":
            raise InvalidAction("This campaign is live but ENABLE_LIVE_ADS is off, so it cannot be paused from here")
        self._ads.pause_campaign(refs)
        self._move(product_id, Status.LIVE_PAUSED, Status.SKIPPED, actor, "Campaign retired")
        return f"{product_id} retired: campaign paused and budget released"

    def launch(self, product_id: str, *, actor: str, shown_mode: str | None = None) -> str:
        """Create the draft store product and the paused campaign."""
        settings = self.settings
        if settings.any_live and not actor.startswith("telegram:"):
            raise ApprovalRequired("Live flags are on, so launch must be approved with the Telegram button")
        self._require(product_id, Status.DRAFT_READY)
        if shown_mode is not None and shown_mode != settings.mode:
            raise InvalidAction("Live settings changed after this preview was sent. Use the newest preview")
        if not self.storage.claim_launch(product_id):
            raise InvalidAction(f"{product_id} is already being launched")

        try:
            # Checked after claiming, so concurrent launches count each other's budget.
            self._check_guardrails(product_id)
            store_refs = self._push_store(product_id)
            self._check_guardrails(product_id)  # the kill switch may have been flipped meanwhile
            self._push_ads(product_id, store_refs["handle"])
        except Exception as exc:
            self.storage.release_launch(product_id)
            blocked = isinstance(exc, GuardrailViolation)
            detail = str(exc) if isinstance(exc, PipelineError) else type(exc).__name__
            self.storage.audit(product_id, actor, "launch_blocked" if blocked else "launch_failed", detail)
            raise
        done = f"Did: {launch_effect(settings.mode)}"
        self._move(product_id, Status.DRAFT_READY, Status.LIVE_PAUSED, actor, done)
        return f"{product_id} is LIVE_PAUSED. {done}. Nothing is spending"

    def _check_guardrails(self, product_id: str) -> None:
        check_launch(
            self.storage.get_ad_draft(product_id),
            kill_switch=self._kill_switch(),
            max_daily_budget=self.settings.max_daily_budget,
            committed=self.storage.committed_daily_budget(excluding=product_id),
        )

    def _push_store(self, product_id: str) -> dict:
        refs = self.storage.get_refs("store", product_id)
        if refs.get("mode") != self._shopify.mode:
            refs = self._shopify.create_draft_product(self.storage.get_store_draft(product_id))
            self.storage.save_refs("store", product_id, refs)
        return refs

    def _push_ads(self, product_id: str, handle: str) -> None:
        refs = self.storage.get_refs("ads", product_id)
        if refs.get("mode") != self._ads.mode:
            refs = {}
        # Shopify may have changed the handle to keep it unique.
        draft = self.storage.get_ad_draft(product_id).model_copy(
            update={"landing_url": f"{self.settings.storefront}/products/{handle}"}
        )
        self._ads.create_paused_campaign(draft, refs, lambda r: self.storage.save_refs("ads", product_id, r))

    # --- background work --------------------------------------------------

    def resume(self) -> None:
        """Finish anything a crash or an outage interrupted."""
        for record in self.storage.list_products(Status.APPROVED):
            self._build_drafts(record.product.product_id)
        self.flush_notifications()

    def check_ads(self, metrics: dict[str, AdMetrics] | None = None) -> list[AdCheck]:
        """Apply the pause rules to every launched campaign.

        Pausing is always allowed, whatever the actor, flags or kill switch.
        """
        kill = self._kill_switch()
        return [
            self._check_campaign(record.product.product_id, metrics, kill)
            for record in self.storage.list_products(Status.LIVE_PAUSED)
        ]

    def _check_campaign(self, pid: str, metrics: dict[str, AdMetrics] | None, kill: bool) -> AdCheck:
        refs = self.storage.get_refs("ads", pid)
        try:
            if refs.get("mode") != self._ads.mode:
                if refs.get("mode") == "live":
                    raise ExternalApiError("campaign is live but ENABLE_LIVE_ADS is off, so it is not monitored")
                return AdCheck(pid)  # simulated campaign from before live ads were enabled
            if kill:
                reason = "Kill switch is active"
            else:
                if metrics is None:
                    current = self._ads.fetch_metrics(refs)
                elif pid in metrics:
                    current = metrics[pid]
                else:
                    raise ExternalApiError("no metrics supplied for this campaign")
                reason = pause_reason(current, self.storage.get_ad_draft(pid).pause_rule)
            if reason is None:
                return AdCheck(pid)
            # Pause every time: someone may have switched the campaign back on.
            self._ads.pause_campaign(refs)
        except PipelineError as exc:
            return AdCheck(pid, error=str(exc))
        except Exception as exc:
            # One malformed response must not leave the other campaigns unchecked.
            log.exception("Ad check failed for %s", pid)
            return AdCheck(pid, error=f"unexpected {type(exc).__name__}; see the log")

        if self.storage.record_auto_pause(pid, reason):
            try:
                self._notifier.send(f"🛑 <b>Campaign auto-paused: {pid}</b>\n{escape(reason)}")
            except PipelineError as exc:
                log.error("Could not report the auto-pause of %s: %s", pid, exc)
        return AdCheck(pid, paused=reason)

    # --- helpers ----------------------------------------------------------

    def _build_drafts(self, product_id: str) -> None:
        product = self._require(product_id).product
        store = build_store_draft(product, self.settings)
        creative = build_creative_pack(product, self.settings)
        ads = build_ad_draft(product, store, creative, self.settings)
        if self.storage.save_drafts(store, creative, ads):
            self.export(product_id)

    def export(self, product_id: str) -> Path:
        """Write the drafts as JSON files for review and for creative tools."""
        store = self.storage.get_store_draft(product_id)
        if store is None:
            raise InvalidAction(f"{product_id} has no drafts yet; approve it first")
        ads = self.storage.get_ad_draft(product_id)
        creative = self.storage.get_creative_pack(product_id)
        folder = self.settings.output_dir / product_id
        folder.mkdir(parents=True, exist_ok=True)
        _write_json(folder / "store_draft.json", {
            "draft": store.model_dump(mode="json"), "shopify_product_set_input": product_set_input(store),
        })  # fmt: skip
        _write_json(folder / "creative_briefs.json", creative.model_dump(mode="json"))
        _write_json(folder / "ad_campaign.json", {
            "draft": ads.model_dump(mode="json"), "api_payload": api_payload(ads, self.settings),
        })  # fmt: skip
        return folder

    def _require(self, product_id: str, status: Status | None = None) -> ProductRecord:
        record = self.storage.get(product_id)
        if record is None:
            raise InvalidAction(f"Unknown product: {product_id}")
        if status is not None and record.status != status:
            raise InvalidAction(f"{product_id} is {record.status}, not {status}")
        return record

    def _move(self, product_id: str, old: Status, new: Status, actor: str, reason: str) -> None:
        self._require(product_id, old)
        if not self.storage.transition(product_id, old, new, actor=actor, reason=reason):
            raise InvalidAction(f"{product_id} was changed by someone else just now")


def _write_json(path: Path, data: object) -> None:
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
