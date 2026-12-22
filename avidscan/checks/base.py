"""Check framework.

A *check* is a small, named unit of security judgement. It is handed a
:class:`Context` (the authorized target plus a shared, cached fetch of the home
page) and yields zero or more :class:`Finding`s. Checks must be read-only and
non-destructive: they observe configuration, they do not try to break anything.
Deeper, active testing (injection, auth bypass) is a later phase that rides on
the same authorization gate.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable, Protocol

from ..http import Response, fetch
from ..models import Finding


@dataclass
class Context:
    origin: str  # e.g. "https://example.com"
    host: str
    home: Response | None = None

    def get(self, path: str = "/", **kw) -> Response:
        url = self.origin.rstrip("/") + "/" + path.lstrip("/")
        return fetch(url, **kw)


class Check(Protocol):
    id: str
    name: str

    def run(self, ctx: Context) -> Iterable[Finding]:
        ...


_REGISTRY: list[Check] = []


def register(check: type) -> type:
    """Class decorator: instantiate the check and add it to the registry.

    Checks take no constructor arguments, so one shared instance per process is
    fine and keeps ``run`` a normal bound method.
    """
    _REGISTRY.append(check())
    return check


def all_checks() -> list[Check]:
    return list(_REGISTRY)
