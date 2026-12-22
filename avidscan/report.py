"""Render a scan report as a human-readable receipt."""

from __future__ import annotations

from .models import Report, Severity

_MARK = {
    Severity.CRITICAL: "[CRIT]",
    Severity.HIGH: "[HIGH]",
    Severity.MEDIUM: "[MED ]",
    Severity.LOW: "[LOW ]",
    Severity.INFO: "[INFO]",
}


def render_text(report: Report) -> str:
    lines: list[str] = []
    lines.append("=" * 68)
    lines.append(f"  AVID SECURITY RECEIPT  —  {report.target}")
    lines.append(f"  scanned {report.started_at}  →  {report.finished_at}")
    lines.append("=" * 68)

    counts = report.counts()
    summary = "  ".join(
        f"{sev.label()}: {counts[sev.name.lower()]}"
        for sev in reversed(Severity)
        if counts[sev.name.lower()]
    )
    lines.append("")
    lines.append(f"  Findings: {len(report.findings)}" + (f"   ({summary})" if summary else ""))
    lines.append(f"  Checks run: {len(report.checks_run)}")
    lines.append("")

    if not report.findings:
        lines.append("  No issues found by the checks that ran. Clean receipt.")
    else:
        ordered = sorted(report.findings, key=lambda f: (-int(f.severity), f.check))
        for i, f in enumerate(ordered, 1):
            lines.append("-" * 68)
            lines.append(f"  {i}. {_MARK[f.severity]}  {f.title}")
            lines.append(f"       where : {f.location}")
            lines.append(f"       found : {f.evidence}")
            lines.append(f"       fix   : {f.remediation}")
            for ref in f.references:
                lines.append(f"       ref   : {ref}")

    if report.errors:
        lines.append("-" * 68)
        lines.append("  Notes:")
        for e in report.errors:
            lines.append(f"    - {e}")

    lines.append("=" * 68)
    return "\n".join(lines)
