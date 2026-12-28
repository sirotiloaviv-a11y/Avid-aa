from __future__ import annotations

from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True)
class Button:
    label: str
    action: str  # "approve:<id>", "skip:<id>", "launch:<mode>:<id>", "reject:<id>"


class Notifier(Protocol):
    channel: str

    def send(self, html: str, buttons: list[Button] | None = None) -> None: ...
