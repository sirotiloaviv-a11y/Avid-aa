"""Live clients, the bot, config and the CLI. No test touches the network."""

import json
import logging
import re
from pathlib import Path

import pytest
import requests
from conftest import LIVE, FakeResponse, FakeSession, ListSource, make_product

from app.ads_manager import LiveMetaAdsClient
from app.cli import main
from app.config import Settings, load_settings
from app.errors import ExternalApiError, PipelineError
from app.models import Status
from app.notifier import TelegramBot, TelegramNotifier
from app.storage import Storage
from app.store_builder import LiveShopifyClient

SAMPLE = str(Path(__file__).parents[1] / "data" / "sample_products.json")


@pytest.fixture
def drafts(make_pipeline):
    pipeline = make_pipeline()
    pipeline.ingest(ListSource(make_product()))
    pipeline.approve("P-1", actor="cli")
    return pipeline.storage.get_store_draft("P-1"), pipeline.storage.get_ad_draft("P-1")


# --- Shopify ---------------------------------------------------------------


def shopify_with(result):
    def respond(method, url, kwargs):
        return {"access_token": "tok"} if url.endswith("/oauth/access_token") else result

    session = FakeSession(respond)
    return LiveShopifyClient(Settings(**LIVE), session), session


def test_shopify_creates_draft(drafts):
    product = {"id": "gid://shopify/Product/1", "handle": "h", "status": "DRAFT"}
    client, session = shopify_with({"data": {"productSet": {"product": product, "userErrors": []}}})
    assert client.create_draft_product(drafts[0]) == {"mode": "live", "id": product["id"], "handle": "h"}
    request = session.calls[-1][2]
    assert request["headers"]["X-Shopify-Access-Token"] == "tok"
    assert request["json"]["variables"]["input"]["status"] == "DRAFT"


@pytest.mark.parametrize(
    "body",
    [
        {"data": {"productSet": {"product": None, "userErrors": [{"message": "bad handle"}]}}},
        {"errors": [{"message": "access denied"}]},
        {"data": None},
    ],
)
def test_shopify_errors_are_raised(drafts, body):
    with pytest.raises(ExternalApiError):
        shopify_with(body)[0].create_draft_product(drafts[0])


# --- Meta --------------------------------------------------------------------


def test_meta_creates_everything_paused_and_resumes(drafts):
    fail_on = {"edge": "ads"}
    ids = iter(range(100, 200))

    def respond(method, url, kwargs):
        if method == "GET":
            return {"currency": "USD"}
        if url.rsplit("/", 1)[1] == fail_on["edge"]:
            return FakeResponse({"error": {"code": 1, "message": "nope"}}, 400)
        return {"id": str(next(ids))}

    session = FakeSession(respond)
    client = LiveMetaAdsClient(Settings(**LIVE), session)
    saved = {}
    with pytest.raises(ExternalApiError, match="nope"):
        client.create_paused_campaign(drafts[1], {}, lambda r: saved.update(r))
    assert set(saved) == {"mode", "campaign_id", "ad_set_id", "creative_A"}

    fail_on["edge"] = None
    refs = client.create_paused_campaign(drafts[1], dict(saved), lambda r: None)
    assert refs["campaign_id"] == saved["campaign_id"]
    edges = [url.rsplit("/", 1)[1] for method, url, _ in session.calls if method == "POST"]
    assert edges.count("campaigns") == edges.count("adsets") == 1 and edges.count("adcreatives") == 3
    for _, url, kwargs in session.calls:
        assert "meta-secret" not in url
        if url.endswith(("campaigns", "adsets", "/ads")):
            assert kwargs["data"]["status"] == "PAUSED"


def test_meta_refuses_currency_mismatch(drafts):
    session = FakeSession(lambda *_: {"currency": "ILS"})
    with pytest.raises(ExternalApiError, match="ILS"):
        LiveMetaAdsClient(Settings(**LIVE), session).create_paused_campaign(drafts[1], {}, lambda r: None)
    assert len(session.calls) == 1


def test_meta_metrics_do_not_double_count_purchases():
    row = {"spend": "12.34", "actions": [{"action_type": "purchase", "value": "2"}, {"action_type": "omni_purchase", "value": "3"}]}
    client = LiveMetaAdsClient(Settings(**LIVE), FakeSession(lambda *_: {"data": [row]}))
    metrics = client.fetch_metrics({"campaign_id": "1"})
    assert (str(metrics.spend), metrics.conversions) == ("12.34", 3)
    empty = LiveMetaAdsClient(Settings(**LIVE), FakeSession(lambda *_: {"data": []}))
    assert empty.fetch_metrics({"campaign_id": "1"}).spend == 0


# --- Telegram ------------------------------------------------------------------


@pytest.fixture
def bot(make_pipeline, storage, tmp_path):
    from app.pipeline import Pipeline

    settings = Settings(telegram_bot_token="123:SECRET", telegram_chat_id=42, output_dir=tmp_path / "out")
    session = FakeSession(lambda *_: {"ok": True, "result": []})
    telegram = TelegramNotifier(settings, session)
    pipeline = Pipeline(settings, storage, telegram)
    pipeline.ingest(ListSource(make_product()))
    return TelegramBot(pipeline, telegram), session, storage


def press(data, user=42, chat=42):
    return {"id": "q", "from": {"id": user}, "message": {"message_id": 1, "chat": {"id": chat}}, "data": data}


def test_bot_buttons_drive_the_flow(bot):
    control, session, storage = bot
    for expected in (Status.DRAFT_READY, Status.LIVE_PAUSED):
        markup = next(k["json"]["reply_markup"] for _, u, k in reversed(session.calls)
                      if u.endswith("sendMessage") and "reply_markup" in k["json"])  # fmt: skip
        data = markup["inline_keyboard"][0][0]["callback_data"]
        assert len(data.encode()) <= 64
        control.handle(press(data))
        assert storage.get("P-1").status == expected


@pytest.mark.parametrize(("user", "chat"), [(666, 42), (42, 666), (None, None)])
def test_bot_ignores_strangers(bot, user, chat):
    control, _, storage = bot
    control.handle(press("approve:P-1", user, chat))
    assert storage.get("P-1").status == Status.NEW


def test_double_tap_is_reported_not_repeated(bot):
    control, session, _ = bot
    control.handle(press("approve:P-1"))
    control.handle(press("approve:P-1"))
    assert "not NEW" in session.calls[-1][2]["json"]["text"]


def test_card_escapes_html(bot, make_pipeline, notifier):
    make_pipeline().ingest(ListSource(make_product(product_id="X", title="<b>Bold</b> & co")))
    assert any("&lt;b&gt;Bold&lt;/b&gt; &amp; co" in text for text, _ in notifier.sent)


def test_longest_product_id_fits_callback_data(make_pipeline, notifier):
    pipeline = make_pipeline()
    pid = "x" * 48
    pipeline.ingest(ListSource(make_product(product_id=pid)))
    pipeline.approve(pid, actor="cli")
    pipeline.flush_notifications()
    assert all(len(b.action.encode()) <= 64 for _, buttons in notifier.sent for b in buttons)


def test_network_errors_do_not_leak_the_token():
    def boom(method, url, kwargs):
        raise requests.ConnectionError(f"failed: {url}")

    telegram = TelegramNotifier(Settings(telegram_bot_token="123:SECRET", telegram_chat_id=42), FakeSession(boom))
    with pytest.raises(ExternalApiError) as caught:
        telegram.send("hi")
    assert "SECRET" not in str(caught.value) and caught.value.__suppress_context__


# --- Config --------------------------------------------------------------------


@pytest.mark.parametrize(
    "env",
    [
        "ENABLE_LIVE_ADS=true",
        "ENABLE_LIVE_SHOPIFY=true\nTELEGRAM_BOT_TOKEN=1:a\nTELEGRAM_CHAT_ID=1",
        "TELEGRAM_BOT_TOKEN=1:a",
        "TELEGRAM_BOT_TOKEN=1:a\nTELEGRAM_CHAT_ID=-100",
        "SHOPIFY_STORE_DOMAIN=evil.example.com",
        "MAX_DAILY_BUDGET=0",
        "ENABLE_LIVE_ADS=perhaps",
    ],
)
def test_unsafe_config_is_refused(tmp_path, env):
    (tmp_path / ".env").write_text(env)
    with pytest.raises(PipelineError, match="Invalid configuration"):
        load_settings()


def test_live_ads_refuse_tiktok():
    with pytest.raises(ValueError, match="Meta only"):
        Settings(**{**LIVE, "ads_platform": "tiktok"})


def test_config_errors_do_not_echo_secrets(tmp_path):
    (tmp_path / ".env").write_text("TELEGRAM_BOT_TOKEN=1:TOPSECRET\n")
    with pytest.raises(PipelineError) as caught:
        load_settings()
    assert "TOPSECRET" not in str(caught.value)


def test_env_example_is_complete_and_safe(monkeypatch):
    path = Path(__file__).parents[1] / ".env.example"
    names = set(re.findall(r"^([A-Z_]+)=", path.read_text(), re.M))
    assert names == {n.upper() for n in Settings.model_fields}
    assert load_settings(path) == Settings()


# --- CLI -----------------------------------------------------------------------


def test_cli_end_to_end(capsys, tmp_path):
    assert main(["run-pipeline", "--input", SAMPLE, "--auto-approve"]) == 0
    assert "Qualified (13)" in capsys.readouterr().out
    assert main(["launch", "DS-005"]) == 0
    (tmp_path / "m.json").write_text(json.dumps({"DS-005": {"spend": 31, "conversions": 0}}))
    assert main(["check-ads", "--metrics", "m.json"]) == 0
    assert "no conversions" in capsys.readouterr().out
    assert main(["run-pipeline", "--input", SAMPLE]) == 0
    assert "ignored (20)" in capsys.readouterr().out
    storage = Storage("data/pipeline.db")
    assert len(storage.list_products(Status.DRAFT_READY)) == 12
    storage.close()


def test_cli_refuses_auto_approve_in_live_mode(monkeypatch, capsys):
    for key, value in LIVE.items():
        monkeypatch.setenv(key.upper(), str(value))
    assert main(["run-pipeline", "--input", SAMPLE, "--auto-approve"]) == 1
    assert "dry-run only" in capsys.readouterr().err
    logging.getLogger().handlers.clear()
