"""Ownership verification — the gate that makes this tool legal to run.

Scanning a host you do not own, without the owner's permission, is a crime in
most of the world regardless of intent (e.g. the Israeli Computers Law, the US
CFAA). This module is the single check that stands between "security product"
and "attack tool": before any scan touches a target, the operator must prove
the target's owner authorized it.

Proof is the same mechanism Google Search Console and CAs use: the owner places
a token we generate at a well-known path on the site. Only someone who controls
the server can do that. We fetch it back and compare. A verification is scoped
to one host, recorded locally with a timestamp, and expires — so a scan always
rests on a *fresh* act of consent, not a one-time click a year ago.
"""

from __future__ import annotations

import json
import secrets
import time
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlparse

from .http import HttpError, fetch

# Where proof must live on the target. Deliberately unambiguous and namespaced.
WELL_KNOWN_DIR = ".well-known/avid-verify"
TOKEN_TTL_SECONDS = 7 * 24 * 3600  # re-prove weekly

_STORE = Path.home() / ".avidscan" / "authorizations.json"


def _normalize_host(target: str) -> str:
    parsed = urlparse(target if "://" in target else f"https://{target}")
    host = parsed.hostname
    if not host:
        raise ValueError(f"could not read a hostname from {target!r}")
    if parsed.port:
        host = f"{host}:{parsed.port}"
    return host.lower()


def _origin(target: str) -> str:
    parsed = urlparse(target if "://" in target else f"https://{target}")
    scheme = parsed.scheme or "https"
    netloc = parsed.netloc or parsed.path
    return f"{scheme}://{netloc}"


@dataclass
class Authorization:
    host: str
    token: str
    verified_at: float = 0.0

    @property
    def verified(self) -> bool:
        return bool(self.verified_at) and not self.expired

    @property
    def expired(self) -> bool:
        if not self.verified_at:
            return False
        return (time.time() - self.verified_at) > TOKEN_TTL_SECONDS

    def well_known_path(self) -> str:
        return f"/{WELL_KNOWN_DIR}/{self.token}.txt"


def _load() -> dict[str, dict]:
    if not _STORE.exists():
        return {}
    try:
        return json.loads(_STORE.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError):
        return {}


def _save(data: dict[str, dict]) -> None:
    _STORE.parent.mkdir(parents=True, exist_ok=True)
    _STORE.write_text(json.dumps(data, indent=2), encoding="utf-8")
    try:
        _STORE.chmod(0o600)
    except OSError:  # pragma: no cover - best effort on odd filesystems
        pass


def begin(target: str) -> Authorization:
    """Issue (or reuse) a verification token for ``target``'s host.

    Returns an :class:`Authorization` whose ``well_known_path`` tells the
    operator exactly what file to publish on the server.
    """

    host = _normalize_host(target)
    data = _load()
    existing = data.get(host)
    if existing and existing.get("token"):
        auth = Authorization(host=host, token=existing["token"],
                             verified_at=existing.get("verified_at", 0.0))
    else:
        auth = Authorization(host=host, token=secrets.token_urlsafe(24))
        data[host] = {"token": auth.token, "verified_at": 0.0}
        _save(data)
    return auth


def confirm(target: str) -> Authorization:
    """Fetch the token back from the target and record consent if it matches.

    Raises :class:`AuthorizationError` if the proof file is missing or wrong,
    i.e. the operator has not demonstrated control of the server.
    """

    host = _normalize_host(target)
    data = _load()
    record = data.get(host)
    if not record or not record.get("token"):
        raise AuthorizationError(
            f"no verification started for {host}; run `avidscan authorize {host}` first"
        )

    auth = Authorization(host=host, token=record["token"])
    url = _origin(target) + auth.well_known_path()
    try:
        resp = fetch(url, follow_redirects=False)
    except HttpError as exc:
        raise AuthorizationError(f"could not retrieve proof file at {url}: {exc}") from exc

    if resp.status != 200:
        raise AuthorizationError(
            f"proof file not found at {url} (HTTP {resp.status}). "
            f"Publish a file there containing exactly:\n  {auth.token}"
        )
    if resp.text.strip() != auth.token:
        raise AuthorizationError(
            f"proof file at {url} does not contain the expected token"
        )

    auth.verified_at = time.time()
    data[host] = {"token": auth.token, "verified_at": auth.verified_at}
    _save(data)
    return auth


def require(target: str) -> Authorization:
    """Return a *verified, unexpired* authorization or refuse.

    This is the function the scanner calls. If it raises, no request toward the
    target's application is ever made.
    """

    host = _normalize_host(target)
    record = _load().get(host)
    if not record or not record.get("verified_at"):
        raise AuthorizationError(
            f"{host} is not authorized for scanning.\n"
            f"Scanning a host without the owner's permission is illegal. "
            f"Prove ownership first:\n"
            f"  1. avidscan authorize {host}\n"
            f"  2. publish the token file it tells you to\n"
            f"  3. avidscan confirm {host}"
        )
    auth = Authorization(host=host, token=record["token"],
                         verified_at=record["verified_at"])
    if auth.expired:
        raise AuthorizationError(
            f"authorization for {host} has expired; re-run `avidscan confirm {host}`"
        )
    return auth


def status(target: str) -> Authorization | None:
    host = _normalize_host(target)
    record = _load().get(host)
    if not record:
        return None
    return Authorization(host=host, token=record.get("token", ""),
                         verified_at=record.get("verified_at", 0.0))


def revoke(target: str) -> bool:
    host = _normalize_host(target)
    data = _load()
    if host in data:
        del data[host]
        _save(data)
        return True
    return False


class AuthorizationError(RuntimeError):
    """The target has not been proven authorized for scanning."""
