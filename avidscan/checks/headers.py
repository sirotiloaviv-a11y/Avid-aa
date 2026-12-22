"""HTTP response-header checks: missing hardening headers, version leaks, cookies."""

from __future__ import annotations

from typing import Iterable

from ..models import Finding, Severity
from .base import Context, register

# header -> (severity, human title, remediation)
_SECURITY_HEADERS = {
    "Content-Security-Policy": (
        Severity.MEDIUM,
        "No Content-Security-Policy",
        "Add a Content-Security-Policy that restricts script/style/connect sources; "
        "start in report-only mode to tune it without breaking the site.",
    ),
    "Strict-Transport-Security": (
        Severity.MEDIUM,
        "No HTTP Strict-Transport-Security (HSTS)",
        "Send 'Strict-Transport-Security: max-age=31536000; includeSubDomains' over HTTPS "
        "so browsers refuse to downgrade to HTTP.",
    ),
    "X-Content-Type-Options": (
        Severity.LOW,
        "No X-Content-Type-Options: nosniff",
        "Send 'X-Content-Type-Options: nosniff' to stop browsers MIME-sniffing responses.",
    ),
    "X-Frame-Options": (
        Severity.LOW,
        "No clickjacking protection (X-Frame-Options / frame-ancestors)",
        "Send 'X-Frame-Options: DENY' or a CSP 'frame-ancestors' directive to prevent framing.",
    ),
    "Referrer-Policy": (
        Severity.LOW,
        "No Referrer-Policy",
        "Send 'Referrer-Policy: strict-origin-when-cross-origin' to avoid leaking URLs to other sites.",
    ),
}


@register
class SecurityHeaders:
    id = "security-headers"
    name = "Missing HTTP security headers"

    def run(self, ctx: Context) -> Iterable[Finding]:
        resp = ctx.home
        if resp is None:
            return
        present = {k.lower() for k in resp.headers}
        # X-Frame-Options is satisfied by a CSP frame-ancestors directive.
        csp = (resp.header("Content-Security-Policy") or "").lower()
        for header, (severity, title, remediation) in _SECURITY_HEADERS.items():
            if header.lower() in present:
                continue
            if header == "X-Frame-Options" and "frame-ancestors" in csp:
                continue
            yield Finding(
                check=self.id,
                title=title,
                severity=severity,
                location=f"{ctx.origin} (response headers)",
                evidence=f"The '{header}' response header was not present on {resp.final_url}.",
                remediation=remediation,
                references=("https://owasp.org/www-project-secure-headers/",),
            )


@register
class VersionDisclosure:
    id = "version-disclosure"
    name = "Server software version disclosed"

    def run(self, ctx: Context) -> Iterable[Finding]:
        resp = ctx.home
        if resp is None:
            return
        for header in ("Server", "X-Powered-By", "X-AspNet-Version", "X-Generator"):
            value = resp.header(header)
            if value and any(ch.isdigit() for ch in value):
                yield Finding(
                    check=self.id,
                    title=f"Software version leaked in '{header}' header",
                    severity=Severity.LOW,
                    location=f"{ctx.origin} (response headers)",
                    evidence=f"{header}: {value}",
                    remediation=(
                        f"Strip or genericize the '{header}' header so it does not advertise "
                        "exact software versions that map to known CVEs."
                    ),
                )


@register
class CookieFlags:
    id = "cookie-flags"
    name = "Cookies missing security flags"

    def run(self, ctx: Context) -> Iterable[Finding]:
        resp = ctx.home
        if resp is None:
            return
        # A response can set several cookies; headers dict collapses duplicates,
        # so read every Set-Cookie line we can see.
        set_cookies = [v for k, v in resp.headers.items() if k.lower() == "set-cookie"]
        for raw in set_cookies:
            name = raw.split("=", 1)[0].strip()
            low = raw.lower()
            missing = []
            if "httponly" not in low:
                missing.append("HttpOnly")
            if "secure" not in low:
                missing.append("Secure")
            if "samesite" not in low:
                missing.append("SameSite")
            if missing:
                yield Finding(
                    check=self.id,
                    title=f"Cookie '{name}' missing {', '.join(missing)}",
                    severity=Severity.MEDIUM if "HttpOnly" in missing or "Secure" in missing else Severity.LOW,
                    location=f"{ctx.origin} (Set-Cookie)",
                    evidence=f"Set-Cookie: {raw[:120]}",
                    remediation=(
                        "Set HttpOnly (block JS access), Secure (HTTPS only) and an explicit "
                        "SameSite attribute on session cookies."
                    ),
                )
