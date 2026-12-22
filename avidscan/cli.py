"""Command line interface for the Avid web scanner.

    avidscan authorize <target>   # issue a token; tells you what file to publish
    avidscan confirm   <target>   # verify the published token → records consent
    avidscan status    <target>   # show whether a target is authorized
    avidscan revoke    <target>   # forget an authorization
    avidscan scan      <target>   # run the scan (refuses unless authorized)

The scan command will not touch a target that has not been confirmed.
"""

from __future__ import annotations

import argparse
import sys

from . import authorization
from .authorization import AuthorizationError
from .report import render_text
from .scanner import scan
from .version import __version__

EXIT_OK = 0
EXIT_FINDINGS = 1
EXIT_USAGE = 2
EXIT_DENIED = 3


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        prog="avidscan",
        description=(
            "Authorized web security scanner. Proves the target owner's "
            "consent, then checks the site for common security problems and "
            "prints a receipt of what to fix."
        ),
    )
    p.add_argument("--version", action="version", version=f"avidscan {__version__}")
    sub = p.add_subparsers(dest="command", required=True)

    a = sub.add_parser("authorize", help="issue a verification token for a target")
    a.add_argument("target")

    c = sub.add_parser("confirm", help="verify the published token and record consent")
    c.add_argument("target")

    s = sub.add_parser("status", help="show authorization status for a target")
    s.add_argument("target")

    r = sub.add_parser("revoke", help="forget a stored authorization")
    r.add_argument("target")

    sc = sub.add_parser("scan", help="scan an authorized target")
    sc.add_argument("target")
    sc.add_argument("--format", choices=("text", "json"), default="text")
    sc.add_argument("-o", "--output", metavar="FILE", help="write the report to a file")
    sc.add_argument(
        "--fail-on", default="high", metavar="LEVEL",
        help="exit 1 if a finding at or above LEVEL exists (default: high)",
    )
    return p


def _cmd_authorize(target: str) -> int:
    auth = authorization.begin(target)
    print(f"Verification started for: {auth.host}\n")
    print("To prove you are authorized to scan this host, publish a file:")
    print(f"\n    path    : {auth.well_known_path()}")
    print(f"    content : {auth.token}\n")
    print("For example, on the server:")
    print(f"    mkdir -p .well-known/avid-verify")
    print(f"    echo '{auth.token}' > {auth.well_known_path().lstrip('/')}\n")
    print(f"Then run:  avidscan confirm {auth.host}")
    return EXIT_OK


def _cmd_confirm(target: str) -> int:
    try:
        auth = authorization.confirm(target)
    except AuthorizationError as exc:
        print(f"Not verified: {exc}", file=sys.stderr)
        return EXIT_DENIED
    print(f"Verified. {auth.host} is now authorized for scanning.")
    print(f"Run:  avidscan scan {auth.host}")
    return EXIT_OK


def _cmd_status(target: str) -> int:
    auth = authorization.status(target)
    if auth is None:
        print("No authorization on record for this target.")
        return EXIT_OK
    if auth.verified:
        print(f"{auth.host}: AUTHORIZED (verified, not expired)")
    elif auth.expired:
        print(f"{auth.host}: EXPIRED — re-run confirm")
    else:
        print(f"{auth.host}: PENDING — token issued, not yet confirmed")
    return EXIT_OK


def _cmd_revoke(target: str) -> int:
    ok = authorization.revoke(target)
    print("Authorization removed." if ok else "Nothing on record for that target.")
    return EXIT_OK


def _cmd_scan(args: argparse.Namespace) -> int:
    try:
        report = scan(args.target)
    except AuthorizationError as exc:
        print(f"Refused: {exc}", file=sys.stderr)
        return EXIT_DENIED

    output = report.to_json() if args.format == "json" else render_text(report)
    if args.output:
        with open(args.output, "w", encoding="utf-8") as fh:
            fh.write(output + "\n")
        print(f"Report written to {args.output}")
    else:
        print(output)

    from .models import Severity
    threshold = Severity.parse(args.fail_on)
    if report.highest_severity() >= threshold and report.findings:
        return EXIT_FINDINGS
    return EXIT_OK


def run(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    if args.command == "authorize":
        return _cmd_authorize(args.target)
    if args.command == "confirm":
        return _cmd_confirm(args.target)
    if args.command == "status":
        return _cmd_status(args.target)
    if args.command == "revoke":
        return _cmd_revoke(args.target)
    if args.command == "scan":
        return _cmd_scan(args)
    parser.print_help()
    return EXIT_USAGE


if __name__ == "__main__":
    raise SystemExit(run())
