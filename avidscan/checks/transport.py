"""Transport-layer checks: HTTPS enforcement and TLS certificate health."""

from __future__ import annotations

import datetime as _dt
import socket
import ssl
from typing import Iterable
from urllib.parse import urlparse

from ..http import HttpError, fetch
from ..models import Finding, Severity
from .base import Context, register


@register
class HttpsRedirect:
    id = "https-redirect"
    name = "Plain HTTP is not redirected to HTTPS"

    def run(self, ctx: Context) -> Iterable[Finding]:
        parsed = urlparse(ctx.origin)
        host = parsed.hostname or ctx.host
        port = parsed.port
        http_url = f"http://{host}" + (f":{port}" if port and port != 443 else "")
        try:
            resp = fetch(http_url, follow_redirects=False)
        except HttpError:
            return  # No HTTP listener at all is fine — nothing to downgrade.

        location = resp.header("Location") or ""
        if resp.status in (301, 302, 307, 308) and location.lower().startswith("https://"):
            return
        yield Finding(
            check=self.id,
            title="HTTP traffic is served without redirecting to HTTPS",
            severity=Severity.MEDIUM,
            location=http_url,
            evidence=(
                f"GET {http_url} returned HTTP {resp.status}"
                + (f" with Location: {location}" if location else " and did not redirect to HTTPS")
            ),
            remediation=(
                "Force HTTPS: return a 301 redirect from every HTTP URL to its "
                "https:// equivalent, and add HSTS once that is stable."
            ),
            references=("https://owasp.org/www-project-secure-headers/#strict-transport-security",),
        )


@register
class TlsCertificate:
    id = "tls-certificate"
    name = "TLS certificate is expired or near expiry"

    def run(self, ctx: Context) -> Iterable[Finding]:
        parsed = urlparse(ctx.origin)
        if parsed.scheme != "https":
            return
        host = parsed.hostname or ctx.host
        port = parsed.port or 443
        ctxssl = ssl.create_default_context()
        try:
            with socket.create_connection((host, port), timeout=10) as sock:
                with ctxssl.wrap_socket(sock, server_hostname=host) as ssock:
                    cert = ssock.getpeercert()
        except (ssl.SSLError, ssl.CertificateError) as exc:
            yield Finding(
                check=self.id,
                title="TLS certificate failed validation",
                severity=Severity.HIGH,
                location=f"{host}:{port}",
                evidence=f"TLS handshake/validation error: {exc}",
                remediation="Install a valid certificate chain from a trusted CA that matches the hostname.",
            )
            return
        except (OSError, socket.timeout) as exc:
            return  # Connectivity problem, not a finding we can stand behind.

        not_after = cert.get("notAfter")
        if not not_after:
            return
        expires = _dt.datetime.strptime(not_after, "%b %d %H:%M:%S %Y %Z").replace(
            tzinfo=_dt.timezone.utc
        )
        now = _dt.datetime.now(_dt.timezone.utc)
        days = (expires - now).days
        if days < 0:
            yield Finding(
                check=self.id,
                title="TLS certificate has expired",
                severity=Severity.CRITICAL,
                location=f"{host}:{port}",
                evidence=f"Certificate expired on {not_after} ({-days} days ago).",
                remediation="Renew the certificate immediately and automate renewal (e.g. ACME/Let's Encrypt).",
            )
        elif days < 14:
            yield Finding(
                check=self.id,
                title="TLS certificate expires soon",
                severity=Severity.MEDIUM,
                location=f"{host}:{port}",
                evidence=f"Certificate expires on {not_after} (in {days} days).",
                remediation="Renew the certificate and automate renewal so it cannot lapse.",
            )
