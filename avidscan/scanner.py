"""The scan orchestrator.

``scan`` is the only way findings get produced, and its very first act is to
call :func:`authorization.require`. If the target has not been proven
authorized, the function raises before a single request is made toward the
target's application. There is no bypass flag — that is the point.
"""

from __future__ import annotations

import datetime as _dt
from urllib.parse import urlparse

from . import authorization
from .checks import Context, all_checks
from .http import HttpError, fetch
from .models import Report


def _now() -> str:
    return _dt.datetime.now(_dt.timezone.utc).isoformat(timespec="seconds")


def _origin(target: str) -> str:
    parsed = urlparse(target if "://" in target else f"https://{target}")
    scheme = parsed.scheme or "https"
    netloc = parsed.netloc or parsed.path
    return f"{scheme}://{netloc}"


def scan(target: str) -> Report:
    """Run every registered check against an *authorized* target.

    Raises :class:`authorization.AuthorizationError` if the target has not been
    verified. Individual check failures are captured as report errors rather
    than aborting the whole scan.
    """

    # --- The gate. Nothing below runs until this passes. ---------------------
    auth = authorization.require(target)

    origin = _origin(target)
    report = Report(target=origin, started_at=_now())

    ctx = Context(origin=origin, host=auth.host)
    try:
        ctx.home = fetch(origin + "/")
    except HttpError as exc:
        report.errors.append(f"could not fetch home page: {exc}")

    for check in all_checks():
        report.checks_run.append(check.id)
        try:
            for finding in check.run(ctx):
                report.add(finding)
        except Exception as exc:  # a broken check must not sink the scan
            report.errors.append(f"check {check.id} failed: {exc}")

    report.finished_at = _now()
    return report
