"""Core data types for the Avid web scanner.

A scan produces a *receipt*: a list of findings, each one stating what was
found, exactly where, the evidence that proves it, and how to fix it. The
vocabulary here is deliberately small and stdlib-only — a security tool that
drags in a dependency tree is arguing against its own supply-chain findings.
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field, asdict
from enum import IntEnum
from typing import Any


class Severity(IntEnum):
    """Ordered so that comparisons (``>=``) and sorting just work."""

    INFO = 0
    LOW = 1
    MEDIUM = 2
    HIGH = 3
    CRITICAL = 4

    @classmethod
    def parse(cls, value: str) -> "Severity":
        try:
            return cls[value.strip().upper()]
        except KeyError as exc:  # pragma: no cover - defensive
            names = ", ".join(s.name.lower() for s in cls)
            raise ValueError(f"unknown severity {value!r}; expected one of {names}") from exc

    def label(self) -> str:
        return self.name.capitalize()


@dataclass(frozen=True)
class Finding:
    """One thing the scanner is confident enough to put its name to.

    ``check`` is the stable id of the check that raised it (useful for
    suppression and triage). ``location`` is where a human should go look —
    usually a URL or a specific HTTP header. ``evidence`` is the observed fact,
    never a guess. ``remediation`` is the fix, phrased as an action.
    """

    check: str
    title: str
    severity: Severity
    location: str
    evidence: str
    remediation: str
    references: tuple[str, ...] = ()

    def to_dict(self) -> dict[str, Any]:
        data = asdict(self)
        data["severity"] = self.severity.name.lower()
        data["references"] = list(self.references)
        return data


@dataclass
class Report:
    """The receipt for a single scan of a single, authorized target."""

    target: str
    started_at: str
    finished_at: str = ""
    findings: list[Finding] = field(default_factory=list)
    checks_run: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)

    def add(self, finding: Finding) -> None:
        self.findings.append(finding)

    def highest_severity(self) -> Severity:
        if not self.findings:
            return Severity.INFO
        return max(f.severity for f in self.findings)

    def counts(self) -> dict[str, int]:
        out = {s.name.lower(): 0 for s in Severity}
        for f in self.findings:
            out[f.severity.name.lower()] += 1
        return out

    def to_dict(self) -> dict[str, Any]:
        return {
            "target": self.target,
            "started_at": self.started_at,
            "finished_at": self.finished_at,
            "checks_run": list(self.checks_run),
            "counts": self.counts(),
            "findings": [f.to_dict() for f in sorted(
                self.findings, key=lambda f: (-int(f.severity), f.check)
            )],
            "errors": list(self.errors),
        }

    def to_json(self, indent: int = 2) -> str:
        return json.dumps(self.to_dict(), indent=indent, ensure_ascii=False)
