# `avidscan` — authorized web security scanner

Give it a website, and it checks that site for common security problems and
prints a **receipt**: what was found, exactly where, the evidence, and how to
fix it. No dependencies — Python standard library only.

## The one rule: you must prove the site is yours to scan

Scanning a host you do not own, without the owner's permission, is a crime in
most of the world (in Israel, the Computers Law 5755-1995; in the US, the
CFAA). `avidscan` will not touch a target until the owner's control of it has
been proven — the same way Google Search Console and certificate authorities
verify ownership: by publishing a token only the server's operator could place.

There is no bypass flag. That is the product, not a limitation.

## Workflow

```bash
# 1. Issue a verification token for the target
avidscan authorize example.com

#    It prints a path and a token. Publish that file on the server, e.g.:
#        mkdir -p .well-known/avid-verify
#        echo '<token>' > .well-known/avid-verify/<token>.txt

# 2. Prove ownership — avidscan fetches the token back
avidscan confirm example.com

# 3. Scan. Refused unless step 2 succeeded.
avidscan scan example.com
avidscan scan example.com --format json -o receipt.json
```

`avidscan status example.com` shows whether a target is authorized.
`avidscan revoke example.com` forgets an authorization.

Consent expires after a week, so every scan rests on a fresh act of
authorization, not a click from a year ago.

## What it checks today

All checks are **read-only and non-destructive** — they observe configuration,
they do not try to break anything.

| Check | Finds |
|-------|-------|
| `sensitive-files` | Publicly served `.env`, `.git/`, backups, `phpinfo`, `server-status` |
| `security-headers` | Missing CSP, HSTS, `X-Content-Type-Options`, clickjacking and referrer protection |
| `cookie-flags` | Session cookies without `HttpOnly` / `Secure` / `SameSite` |
| `version-disclosure` | Software versions leaked in `Server` / `X-Powered-By` |
| `https-redirect` | Plain HTTP not redirected to HTTPS |
| `tls-certificate` | Expired, soon-to-expire or invalid TLS certificates |
| `directory-listing` | Web server listing directory contents |

## Roadmap (next phases)

Active testing — injection (SQLi, XSS), authentication and access-control
checks — rides on the **same** authorization gate. These are more intrusive, so
they come after the read-only baseline, behind an explicit opt-in per scan.

## Exit codes

`scan` exits `1` when a finding at or above `--fail-on` (default `high`) exists,
`0` when clean, and `3` when the target is not authorized — so it drops straight
into CI.
