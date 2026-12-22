"""A thin, well-behaved HTTP client built on the standard library.

Every outbound request this scanner makes goes through here, which gives us a
single place to enforce the rules that keep the tool a *scanner* and not a
battering ram: a real identifying User-Agent, tight timeouts, a hard cap on
response size, and no automatic credential replay. Redirects are followed only
a few hops and never off to a different host, so a target cannot bounce a scan
onto a third party we were never authorized to touch.
"""

from __future__ import annotations

import ssl
import urllib.error
import urllib.request
from dataclasses import dataclass
from http.client import HTTPResponse
from urllib.parse import urlparse

USER_AGENT = (
    "avidscan/0.1 (+authorized-security-testing; "
    "contact=operator) Python-urllib"
)

DEFAULT_TIMEOUT = 10.0
MAX_BYTES = 2_000_000  # 2 MB is plenty to fingerprint a response; refuse to slurp more.
MAX_REDIRECTS = 4


@dataclass
class Response:
    url: str
    status: int
    headers: dict[str, str]
    body: bytes
    final_url: str

    @property
    def text(self) -> str:
        return self.body.decode("utf-8", errors="replace")

    def header(self, name: str) -> str | None:
        # HTTP header names are case-insensitive.
        low = name.lower()
        for k, v in self.headers.items():
            if k.lower() == low:
                return v
        return None


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    """Hand redirects back to us so we can police them instead of urllib."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):  # noqa: D401
        return None


def _opener() -> urllib.request.OpenerDirector:
    ctx = ssl.create_default_context()
    return urllib.request.build_opener(
        _NoRedirect(),
        urllib.request.HTTPSHandler(context=ctx),
    )


def fetch(
    url: str,
    *,
    method: str = "GET",
    timeout: float = DEFAULT_TIMEOUT,
    headers: dict[str, str] | None = None,
    follow_redirects: bool = True,
) -> Response:
    """Fetch ``url`` once (plus same-host redirect hops).

    Raises :class:`HttpError` on a transport-level failure; an HTTP error
    *status* (404, 500, ...) is returned as a normal :class:`Response` because
    for a scanner the status code is itself the signal.
    """

    opener = _opener()
    start_host = urlparse(url).hostname
    seen = 0
    current = url

    while True:
        req = urllib.request.Request(current, method=method)
        req.add_header("User-Agent", USER_AGENT)
        req.add_header("Accept", "*/*")
        for k, v in (headers or {}).items():
            req.add_header(k, v)

        try:
            raw: HTTPResponse = opener.open(req, timeout=timeout)
            status = raw.status
            resp_headers = {k: v for k, v in raw.getheaders()}
            body = raw.read(MAX_BYTES)
            raw.close()
            final = current
        except urllib.error.HTTPError as exc:
            status = exc.code
            resp_headers = {k: v for k, v in (exc.headers.items() if exc.headers else [])}
            body = exc.read(MAX_BYTES) if hasattr(exc, "read") else b""
            final = current
        except (urllib.error.URLError, ssl.SSLError, OSError) as exc:
            raise HttpError(f"{url}: {exc}") from exc

        location = resp_headers.get("Location") or resp_headers.get("location")
        if follow_redirects and status in (301, 302, 303, 307, 308) and location:
            if seen >= MAX_REDIRECTS:
                break
            nxt = urllib.parse.urljoin(current, location)
            # Refuse to chase a redirect onto a host we were not authorized for.
            if urlparse(nxt).hostname != start_host:
                return Response(url, status, resp_headers, body, current)
            current = nxt
            seen += 1
            continue

        return Response(url, status, resp_headers, body, final)


class HttpError(RuntimeError):
    """A request could not be completed at the transport level."""
