"""Command line entry point: ``python -m app <command>``."""

from __future__ import annotations

import argparse
import logging
import sys
from pathlib import Path

from pydantic import TypeAdapter, ValidationError

from .config import Settings, load_settings
from .errors import ApprovalRequired, PipelineError
from .ingest import open_source
from .models import AdMetrics, Status
from .notifier import ConsoleNotifier, TelegramBot, TelegramNotifier
from .pipeline import Pipeline, RunReport
from .storage import Storage

ACTOR = "cli"


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="python -m app", description="Human-in-the-loop dropshipping pipeline")
    sub = parser.add_subparsers(dest="command", required=True)

    run = sub.add_parser("run-pipeline", help="ingest a feed, qualify products and send approval cards")
    run.add_argument("--input", type=Path, required=True, help=".json or .csv feed")
    run.add_argument(
        "--auto-approve",
        action="store_true",
        help="local testing: approve every qualified product and build its drafts (refused when a live flag is on)",
    )

    for name, text in (
        ("approve", "approve a product and build its drafts"),
        ("skip", "skip a product"),
        ("launch", "mark drafts ready to launch (dry-run only; live launches need Telegram)"),
        ("reject", "reject a product's drafts"),
        ("retire", "pause a launched campaign and release its budget"),
        ("export", "write a product's drafts to the output folder again"),
    ):
        sub.add_parser(name, help=text).add_argument("product_id")

    status = sub.add_parser("status", help="list products")
    status.add_argument("--status", type=Status, choices=list(Status), metavar="STATUS")
    sub.add_parser("audit", help="show the audit log").add_argument("product_id", nargs="?")
    check = sub.add_parser("check-ads", help="apply the auto-pause rules to launched campaigns")
    check.add_argument("--metrics", type=Path, help='dry-run metrics: {"<id>": {"spend": 31, "conversions": 0}}')
    sub.add_parser("bot", help="run the Telegram control panel")
    return parser


def _print_report(report: RunReport) -> None:
    print(f"\nQualified ({len(report.qualified)})")
    for r in report.qualified:
        print(f"  {r.qualification.score.score:>3}/100  {r.product.product_id:<8} {r.product.title[:60]}")
    print(f"\nRejected ({len(report.rejected)})")
    for r in report.rejected:
        print(f"  {r.product.product_id:<8} {r.product.title[:60]}")
        for reason in r.qualification.reasons:
            print(f"           - {reason}")
    if report.duplicates:
        print(f"\nAlready processed, ignored ({len(report.duplicates)}): {', '.join(report.duplicates)}")
    if report.errors:
        print(f"\nInvalid rows ({len(report.errors)})")
        for error in report.errors:
            print(f"  {error}")


def _load_metrics(path: Path) -> dict[str, AdMetrics]:
    try:
        return TypeAdapter(dict[str, AdMetrics]).validate_json(path.read_bytes())
    except (OSError, ValidationError) as exc:
        raise PipelineError(f"Could not read metrics from {path}: {exc}") from exc


def _check_ads(pipeline: Pipeline, settings: Settings, path: Path | None) -> int:
    if path and settings.enable_live_ads:
        raise PipelineError("--metrics is for dry-run; live campaigns use real metrics")
    checks = pipeline.check_ads(_load_metrics(path) if path else None)
    for check in checks:
        print(f"  {check.product_id:<8} " + (f"ERROR {check.error}" if check.error else check.paused or "ok"))
    if not checks:
        print("No launched campaigns.")
    return 1 if any(c.error for c in checks) else 0


def _run(args: argparse.Namespace, settings: Settings, storage: Storage) -> int:
    auto_approve = getattr(args, "auto_approve", False)
    if auto_approve and settings.any_live:
        raise ApprovalRequired("--auto-approve is for dry-run only; turn the live flags off or approve in Telegram")
    # A simulated run should not fill the real chat with cards.
    use_telegram = settings.telegram_configured and not auto_approve
    notifier = TelegramNotifier(settings) if use_telegram else ConsoleNotifier()
    pipeline = Pipeline(settings, storage, notifier)

    match args.command:
        case "run-pipeline":
            report = pipeline.ingest(open_source(args.input))
            if auto_approve:
                for record in report.qualified:
                    pipeline.approve(record.product.product_id, actor=f"{ACTOR}:auto-approve")
                pipeline.flush_notifications()
                print(f"\nDrafts written to {settings.output_dir}/")
            _print_report(report)
        case "approve" | "skip" | "launch" | "reject" | "retire" as action:
            print(getattr(pipeline, action)(args.product_id, actor=ACTOR))
            pipeline.flush_notifications()
        case "export":
            print(f"Wrote {pipeline.export(args.product_id)}/")
        case "status":
            for r in storage.list_products(args.status):
                score = r.qualification.score.score if r.qualification.score else "-"
                print(f"{r.product.product_id:<8} {r.status:<12} {score:>3}  {r.product.title[:44]:<44}  {r.status_reason}")
        case "audit":
            for e in storage.audit_entries(args.product_id):
                print(f"{e['at']}  {e['product_id'] or '-':<8} {e['actor']:<18} {e['action']:<24} {e['detail']}")
        case "check-ads":
            return _check_ads(pipeline, settings, args.metrics)
        case "bot":
            if not isinstance(notifier, TelegramNotifier):
                raise PipelineError("Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in .env first")
            TelegramBot(pipeline, notifier).run()
    return 0


def main(argv: list[str] | None = None) -> int:
    args = _parser().parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    storage: Storage | None = None
    try:
        settings = load_settings()
        storage = Storage(settings.database_path)
        return _run(args, settings, storage)
    except PipelineError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        return 130
    finally:
        if storage:
            storage.close()
