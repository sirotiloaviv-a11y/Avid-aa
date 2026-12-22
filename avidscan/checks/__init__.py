"""Check registry. Importing this package registers every built-in check."""

from __future__ import annotations

from .base import Context, Check, all_checks, register

# Import side-effect: each module registers its checks.
from . import transport  # noqa: F401,E402
from . import headers  # noqa: F401,E402
from . import exposure  # noqa: F401,E402

__all__ = ["Context", "Check", "all_checks", "register"]
