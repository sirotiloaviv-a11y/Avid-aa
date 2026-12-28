from decimal import Decimal
from pathlib import Path

import pytest
from conftest import make_product

from app.errors import PipelineError
from app.filters import apply_hard_filters
from app.ingest import load_candidates, open_source
from app.scoring import qualify, score_product

SAMPLE = Path(__file__).parents[1] / "data" / "sample_products.json"


def test_net_margin_formula():
    product = make_product(est_price="100", supplier_cost="20", shipping_cost="10")
    assert product.net_margin_before_ads == Decimal("67")


@pytest.mark.parametrize(("cost", "passed"), [("52.00", True), ("52.01", False)])
def test_margin_boundary_is_exact(cost, passed):
    # 100 - 52 - 0 - 3 = 45, exactly 45%, which is not below the limit.
    product = make_product(est_price="100", supplier_cost=cost, shipping_cost="0")
    assert apply_hard_filters(product).passed is passed


@pytest.mark.parametrize(("weight", "passed"), [(2.0, True), (2.01, False)])
def test_weight_boundary(weight, passed):
    assert apply_hard_filters(make_product(weight_kg=weight)).passed is passed


def test_every_failure_is_reported():
    result = qualify(make_product(fragile=True, weight_kg=5, supplier_cost="25"))
    assert not result.passed and result.score is None
    assert [r.split(":")[0] for r in result.reasons] == ["Fragile", "Too heavy", "Margin too thin"]


def test_score_bounds_and_direction():
    best = make_product(ad_days_running=9999, est_price="200", supplier_cost="1", shipping_cost="0", weight_kg=0.001)
    worst = make_product(
        ad_days_running=0, est_price="1", supplier_cost="0.27", shipping_cost="0.25", weight_kg=2, category="toys"
    )
    assert score_product(best).score == 100
    assert score_product(worst).score <= 1
    base = score_product(make_product(ad_days_running=20)).score
    assert score_product(make_product(ad_days_running=40)).score > base
    assert score_product(make_product(ad_days_running=20, supplier_cost="8")).score < base
    assert score_product(make_product(ad_days_running=20, category="health")).score < base


def test_sample_dataset():
    report = load_candidates(open_source(SAMPLE))
    assert len(report.products) == 20 and not report.errors
    assert sum(qualify(p).passed for p in report.products) == 13


def test_csv_reports_bad_rows_and_keeps_good_ones(tmp_path):
    header = "product_id,title,supplier_url,supplier_cost,shipping_cost,est_price,ad_days_running,weight_kg,fragile,category,image_url,notes"
    path = tmp_path / "feed.csv"
    path.write_text(
        "\ufeff" + header + "\n"
        "A,Good item,https://x.example.com,1.10,1,10,5,0.2,FALSE,Pets,,\n"
        "B,No fragile flag,https://x.example.com,1,1,10,5,0.2,,pets,,\n"
        "C,Zero price,https://x.example.com,1,1,0,5,0.2,false,pets,,\n"
        "../evil,Bad id,https://x.example.com,1,1,10,5,0.2,false,pets,,\n",
        encoding="utf-8",
    )
    report = load_candidates(open_source(path))
    assert [p.product_id for p in report.products] == ["A"]
    assert report.products[0].supplier_cost == Decimal("1.10") and report.products[0].category == "pets"
    assert ["fragile" in report.errors[0], "est_price" in report.errors[1], "product_id" in report.errors[2]] == [True] * 3


def test_unusable_feeds(tmp_path):
    with pytest.raises(PipelineError, match="not found"):
        open_source(tmp_path / "missing.json")
    (tmp_path / "x.json").write_text("{oops")
    with pytest.raises(PipelineError, match="not valid JSON"):
        load_candidates(open_source(tmp_path / "x.json"))
