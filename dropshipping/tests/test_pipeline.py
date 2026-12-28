import pytest
from conftest import LIVE, ListSource, make_product

from app.config import Settings
from app.errors import ApprovalRequired, ExternalApiError, GuardrailViolation, InvalidAction
from app.models import AdMetrics, Status
from app.storage import Storage

TG = "telegram:42"


class StubShopify:
    def __init__(self, mode="live"):
        self.mode, self.created = mode, 0

    def create_draft_product(self, draft):
        self.created += 1
        return {"mode": self.mode, "id": "gid://1", "handle": draft.slug + "-1"}


class StubAds:
    def __init__(self, mode="live"):
        self.mode, self.drafts, self.paused, self.metrics, self.fail = mode, [], [], {}, False

    def create_paused_campaign(self, draft, refs, save):
        if self.fail:
            raise ExternalApiError("Meta: boom")
        self.drafts.append(draft)
        save({"mode": self.mode, "campaign_id": draft.product_id})

    def pause_campaign(self, refs):
        self.paused.append(refs["campaign_id"])

    def fetch_metrics(self, refs):
        result = self.metrics[refs["campaign_id"]]
        if isinstance(result, Exception):
            raise result
        return result


def status(pipeline, pid="P-1"):
    return pipeline.storage.get(pid).status


def ready(pipeline, *pids):
    pipeline.ingest(ListSource(*(make_product(product_id=p) for p in pids or ["P-1"])))
    for pid in pids or ["P-1"]:
        pipeline.approve(pid, actor=TG)
    return pipeline


def test_full_flow_and_audit(make_pipeline, notifier, tmp_path):
    pipeline = make_pipeline()
    pipeline.ingest(ListSource(make_product(), make_product(product_id="BAD", fragile=True)))
    assert [b.label for b in notifier.sent[0][1]] == ["Approve Product", "Skip"]
    assert status(pipeline) == Status.NEW and status(pipeline, "BAD") == Status.SKIPPED

    pipeline.approve("P-1", actor=TG)
    pipeline.flush_notifications()
    assert status(pipeline) == Status.DRAFT_READY
    assert [b.label for b in notifier.sent[1][1]] == ["Mark Ready to Launch", "Reject"]
    assert len(list((tmp_path / "out" / "P-1").iterdir())) == 3

    pipeline.launch("P-1", actor=TG)
    assert status(pipeline) == Status.LIVE_PAUSED
    actions = [e["action"] for e in pipeline.storage.audit_entries("P-1")]
    assert actions == ["qualified", "NEW->APPROVED", "APPROVED->DRAFT_READY", "DRAFT_READY->LIVE_PAUSED"]


def test_no_duplicate_alerts(make_pipeline, notifier):
    pipeline = make_pipeline()
    source = ListSource(make_product(), make_product())
    assert pipeline.ingest(source).duplicates == ["P-1"]
    assert pipeline.ingest(source).duplicates == ["P-1", "P-1"]
    pipeline.skip("P-1", actor=TG)
    pipeline.ingest(source)
    assert len(notifier.sent) == 1


def test_failed_alert_is_retried(make_pipeline, notifier):
    pipeline = make_pipeline()
    notifier.down = True
    pipeline.ingest(ListSource(make_product()))
    notifier.down = False
    pipeline.resume()
    pipeline.resume()
    assert len(notifier.sent) == 1


def test_state_survives_restart(tmp_path):
    from app.scoring import qualify

    product = make_product()
    first = Storage(tmp_path / "db.sqlite")
    assert first.add_product(product, qualify(product))
    first.close()
    second = Storage(tmp_path / "db.sqlite")
    assert not second.add_product(product, qualify(product))
    assert second.get("P-1").product == product
    second.close()


def test_actions_out_of_order_are_refused(make_pipeline):
    pipeline = make_pipeline()
    pipeline.ingest(ListSource(make_product()))
    with pytest.raises(InvalidAction):
        pipeline.launch("P-1", actor=TG)
    pipeline.approve("P-1", actor=TG)
    with pytest.raises(InvalidAction):
        pipeline.approve("P-1", actor=TG)
    with pytest.raises(InvalidAction, match="Unknown product"):
        pipeline.skip("nope", actor=TG)
    with pytest.raises(InvalidAction, match="Unknown action"):
        pipeline.dispatch("rm:-rf", actor=TG)


def test_live_launch_only_from_telegram(make_pipeline):
    shopify, ads = StubShopify(), StubAds()
    pipeline = ready(make_pipeline(settings=LIVE, shopify=shopify, ads=ads))
    with pytest.raises(ApprovalRequired):
        pipeline.launch("P-1", actor="cli")
    assert shopify.created == 0
    pipeline.dispatch("launch:ll:P-1", actor=TG)
    assert shopify.created == 1
    assert ads.drafts[0].landing_url.endswith("/products/pet-hair-roller-1")  # the handle Shopify returned


def test_dry_run_preview_cannot_authorise_a_live_launch(make_pipeline, notifier):
    ready(make_pipeline()).flush_notifications()
    shopify = StubShopify()
    live = make_pipeline(settings=LIVE, shopify=shopify, ads=StubAds())
    with pytest.raises(InvalidAction, match="newest preview"):
        live.dispatch("launch:dd:P-1", actor=TG)
    assert shopify.created == 0
    live.flush_notifications()
    assert notifier.sent[-1][1][0].action == "launch:ll:P-1"


def test_budget_cap_covers_all_campaigns(make_pipeline):
    pipeline = ready(make_pipeline(settings={"max_daily_budget": 25}), "A", "B", "C")
    pipeline.launch("A", actor=TG)
    pipeline.launch("B", actor=TG)
    with pytest.raises(GuardrailViolation, match="MAX_DAILY_BUDGET"):
        pipeline.launch("C", actor=TG)
    assert status(pipeline, "C") == Status.DRAFT_READY
    pipeline.retire("A", actor=TG)
    pipeline.launch("C", actor=TG)


def test_cap_lowered_after_drafting_still_applies(make_pipeline):
    ready(make_pipeline())
    with pytest.raises(GuardrailViolation):
        make_pipeline(settings={"max_daily_budget": 5}).launch("P-1", actor=TG)


def test_kill_switch_blocks_launch_and_pauses_everything(make_pipeline, notifier):
    switch = {"on": True}
    shopify, ads = StubShopify(), StubAds()
    pipeline = ready(make_pipeline(settings=LIVE, shopify=shopify, ads=ads, kill_switch=lambda: switch["on"]))
    with pytest.raises(GuardrailViolation, match="Kill switch"):
        pipeline.launch("P-1", actor=TG)
    assert shopify.created == 0
    switch["on"] = False
    pipeline.launch("P-1", actor=TG)
    switch["on"] = True
    pipeline.check_ads()
    assert ads.paused == ["P-1"] and "auto-paused" in notifier.sent[-1][0]


def test_kill_switch_file_is_reread(make_pipeline, tmp_path):
    pipeline = ready(make_pipeline())
    (tmp_path / ".env").write_text("KILL_SWITCH_ACTIVE=yes-please\n")  # unreadable counts as on
    with pytest.raises(GuardrailViolation):
        pipeline.launch("P-1", actor=TG)
    (tmp_path / ".env").write_text("KILL_SWITCH_ACTIVE=false\n")
    pipeline.launch("P-1", actor=TG)


def test_retry_after_partial_failure_does_not_duplicate_product(make_pipeline):
    shopify, ads = StubShopify(), StubAds()
    pipeline = ready(make_pipeline(settings=LIVE, shopify=shopify, ads=ads))
    ads.fail = True
    with pytest.raises(ExternalApiError):
        pipeline.launch("P-1", actor=TG)
    assert status(pipeline) == Status.DRAFT_READY
    ads.fail = False
    pipeline.launch("P-1", actor=TG)
    assert shopify.created == 1 and status(pipeline) == Status.LIVE_PAUSED


def test_concurrent_launch_is_refused(make_pipeline):
    pipeline = ready(make_pipeline())
    assert pipeline.storage.claim_launch("P-1")
    with pytest.raises(InvalidAction, match="already being launched"):
        pipeline.launch("P-1", actor=TG)


def test_auto_pause_rules(make_pipeline, notifier):
    ads = StubAds()
    pipeline = ready(make_pipeline(settings=LIVE, shopify=StubShopify(), ads=ads), "ok", "none", "cpa", "err", "bug")
    for pid in ("ok", "none", "cpa", "err", "bug"):
        pipeline.launch(pid, actor=TG)
    # Break-even is 30-4-3-0.9 = 22.10, under MAX_CPA, so it is the limit.
    ads.metrics = {
        "ok": AdMetrics(spend="29.99", conversions=0),
        "none": AdMetrics(spend="30", conversions=0),
        "cpa": AdMetrics(spend="44.22", conversions=2),
        "err": ExternalApiError("timeout"),
        "bug": KeyError("x"),
    }
    sent = len(notifier.sent)
    checks = {c.product_id: c for c in pipeline.check_ads()}
    assert sorted(ads.paused) == ["cpa", "none"]
    assert checks["err"].error == "timeout" and "KeyError" in checks["bug"].error
    assert not checks["ok"].paused and not checks["ok"].error
    pipeline.check_ads()  # pauses again in case it was re-enabled, but tells the operator once
    assert len(ads.paused) == 4 and len(notifier.sent) == sent + 2


def test_live_campaign_is_not_silently_unmonitored(make_pipeline):
    live = ready(make_pipeline(settings=LIVE, shopify=StubShopify(), ads=StubAds()))
    live.launch("P-1", actor=TG)
    dry = make_pipeline()
    assert "not monitored" in dry.check_ads()[0].error
    with pytest.raises(InvalidAction):
        dry.retire("P-1", actor="cli")


def test_live_flags_default_off():
    assert not Settings().any_live and Settings().mode == "dd"
