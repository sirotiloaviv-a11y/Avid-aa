from __future__ import annotations

import re
from html import unescape

from .base import Button


class ConsoleNotifier:
    """Prints cards and shows each button as the equivalent CLI command."""

    channel = "console"

    def send(self, html: str, buttons: list[Button] | None = None) -> None:
        print("\n" + "-" * 72)
        print(unescape(re.sub(r"<[^>]+>", "", html)))
        for button in buttons or []:
            parts = button.action.split(":")
            print(f"  [{button.label}]  python -m app {parts[0]} {parts[-1]}")
