"""Tests for the avidscan web scanner.

These spin up a throwaway, deliberately insecure HTTP server on localhost — a
host the test process controls — exercise the ownership gate against it, and
assert the engine reports the planted weaknesses. No external network is used.
"""

from __future__ import annotations

import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from avidscan import authorization
from avidscan.authorization import AuthorizationError
from avidscan.models import Report, Severity
from avidscan.scanner import scan


class _Handler(BaseHTTPRequestHandler):
    token = ""

    def log_message(self, *a):  # silence
        pass

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path == "/":
            body = b"<html><body>hi</body></html>"
            self.send_response(200)
            self.send_header("Server", "Apache/2.4.29 (Ubuntu)")
            self.send_header("Set-Cookie", "SESSIONID=x; Path=/")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if path == f"/.well-known/avid-verify/{self.token}.txt":
            body = self.token.encode()
            self.send_response(200)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if path == "/.env":
            body = b"SECRET=1\n"
            self.send_response(200)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        self.send_response(404)
        self.end_headers()


class ScannerTestCase(unittest.TestCase):
    def setUp(self) -> None:
        # Isolate the authorization store from the real ~/.avidscan.
        self.tmp = Path(tempfile.mkdtemp(prefix="avid-test-"))
        self._orig_store = authorization._STORE
        authorization._STORE = self.tmp / "authorizations.json"
        self.addCleanup(setattr, authorization, "_STORE", self._orig_store)

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), _Handler)
        self.port = self.server.server_address[1]
        self.target = f"http://127.0.0.1:{self.port}"
        thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        thread.start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)

    def _publish_token(self) -> None:
        auth = authorization.begin(self.target)
        _Handler.token = auth.token

    # --- the gate ------------------------------------------------------------

    def test_scan_refuses_unauthorized_target(self):
        with self.assertRaises(AuthorizationError):
            scan(self.target)

    def test_confirm_fails_without_published_token(self):
        authorization.begin(self.target)  # issued but not published
        _Handler.token = "not-the-real-token"
        with self.assertRaises(AuthorizationError):
            authorization.confirm(self.target)

    def test_confirm_succeeds_when_token_published(self):
        self._publish_token()
        auth = authorization.confirm(self.target)
        self.assertTrue(auth.verified)

    def test_revoke_removes_authorization(self):
        self._publish_token()
        authorization.confirm(self.target)
        self.assertTrue(authorization.revoke(self.target))
        with self.assertRaises(AuthorizationError):
            scan(self.target)

    def test_expired_authorization_is_refused(self):
        self._publish_token()
        authorization.confirm(self.target)
        # Backdate the recorded consent beyond the TTL.
        data = authorization._load()
        host = authorization._normalize_host(self.target)
        data[host]["verified_at"] = 1.0
        authorization._save(data)
        with self.assertRaises(AuthorizationError):
            authorization.require(self.target)

    # --- the engine ----------------------------------------------------------

    def test_scan_reports_planted_weaknesses(self):
        self._publish_token()
        authorization.confirm(self.target)
        report = scan(self.target)
        checks = {f.check for f in report.findings}
        self.assertIn("sensitive-files", checks)   # /.env exposed
        self.assertIn("security-headers", checks)   # missing CSP/HSTS/...
        self.assertIn("cookie-flags", checks)       # cookie without flags
        self.assertIn("version-disclosure", checks)  # Server banner
        # The .env exposure must be critical.
        env = [f for f in report.findings if f.check == "sensitive-files"]
        self.assertTrue(any(f.severity is Severity.CRITICAL for f in env))

    def test_report_serializes_and_sorts_by_severity(self):
        self._publish_token()
        authorization.confirm(self.target)
        report = scan(self.target)
        data = report.to_dict()
        sevs = [Severity.parse(f["severity"]) for f in data["findings"]]
        self.assertEqual(sevs, sorted(sevs, reverse=True))


class ModelTestCase(unittest.TestCase):
    def test_severity_parse_roundtrip(self):
        for sev in Severity:
            self.assertIs(Severity.parse(sev.name.lower()), sev)

    def test_severity_parse_rejects_garbage(self):
        with self.assertRaises(ValueError):
            Severity.parse("nope")

    def test_empty_report_is_clean(self):
        report = Report(target="https://x", started_at="t")
        self.assertIs(report.highest_severity(), Severity.INFO)
        self.assertEqual(sum(report.counts().values()), 0)


if __name__ == "__main__":
    unittest.main()
