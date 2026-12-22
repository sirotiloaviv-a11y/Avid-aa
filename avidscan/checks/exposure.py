"""Exposure checks: sensitive files reachable over the web, directory listing.

Every probe here is a plain GET for a specific, well-known path and a check of
the response. Nothing is modified. These are the findings that most often turn
a scan into an urgent phone call: a published ``.git`` directory or ``.env``
file hands an attacker the source code and the secrets in one request.
"""

from __future__ import annotations

from typing import Iterable

from ..http import HttpError
from ..models import Finding, Severity
from .base import Context, register

# path -> (severity, title, signature that must appear in the body, remediation)
_SENSITIVE = [
    (".env", Severity.CRITICAL, "Environment file is publicly served",
     ("=",), "Move .env out of the web root and block it at the server; rotate any exposed secrets."),
    (".git/config", Severity.HIGH, "Git repository is publicly served",
     ("[core]", "repositoryformatversion"),
     "Deny access to the .git directory at the web server; never deploy the working tree."),
    (".git/HEAD", Severity.HIGH, "Git repository is publicly served",
     ("ref:",), "Deny access to the .git directory; deploy built artifacts, not the repo."),
    ("config.php.bak", Severity.HIGH, "Backup of a config file is publicly served",
     (), "Remove editor/backup files (*.bak, *~) from the web root."),
    ("backup.zip", Severity.HIGH, "Site backup archive is publicly served",
     (), "Remove backup archives from the web root; store backups off the public server."),
    (".DS_Store", Severity.LOW, "macOS .DS_Store exposes directory structure",
     (), "Add .DS_Store to deployment ignore rules and block it at the server."),
    ("phpinfo.php", Severity.MEDIUM, "phpinfo() output is publicly served",
     ("phpinfo()", "PHP Version"), "Delete phpinfo scripts; they leak full environment and config."),
    ("server-status", Severity.MEDIUM, "Apache server-status is publicly served",
     ("Apache Server Status",), "Restrict mod_status to localhost or remove it."),
]


@register
class SensitiveFiles:
    id = "sensitive-files"
    name = "Sensitive files reachable over HTTP"

    def run(self, ctx: Context) -> Iterable[Finding]:
        for path, severity, title, signatures, remediation in _SENSITIVE:
            try:
                resp = ctx.get(path, follow_redirects=False)
            except HttpError:
                continue
            if resp.status != 200 or not resp.body:
                continue
            text = resp.text[:4000]
            if signatures and not any(sig in text for sig in signatures):
                continue
            yield Finding(
                check=self.id,
                title=title,
                severity=severity,
                location=ctx.origin.rstrip("/") + "/" + path,
                evidence=f"GET /{path} returned HTTP 200 ({len(resp.body)} bytes)"
                + (f"; body contained {signatures[0]!r}" if signatures else ""),
                remediation=remediation,
            )


@register
class DirectoryListing:
    id = "directory-listing"
    name = "Directory listing is enabled"

    _PROBE_DIRS = ("/", "/uploads/", "/images/", "/static/", "/files/")
    _SIGNS = ("Index of /", "<title>Directory listing for", "Parent Directory")

    def run(self, ctx: Context) -> Iterable[Finding]:
        for path in self._PROBE_DIRS:
            try:
                resp = ctx.get(path, follow_redirects=False)
            except HttpError:
                continue
            if resp.status != 200:
                continue
            text = resp.text[:4000]
            if any(sign in text for sign in self._SIGNS):
                yield Finding(
                    check=self.id,
                    title="Web server is listing directory contents",
                    severity=Severity.MEDIUM,
                    location=ctx.origin.rstrip("/") + path,
                    evidence=f"GET {path} returned an auto-generated directory index.",
                    remediation="Disable automatic directory indexing (e.g. 'Options -Indexes' / autoindex off).",
                )
                return  # One example is enough to make the point.
