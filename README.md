# Avid-aa

Independent security projects.

## [`avidscan/`](avidscan/README.md) — authorized web security scanner

Give it a website you own, and it checks the site for common security problems
and prints a receipt: what was found, where, and how to fix it. Scans only
targets whose ownership has been proven (Search-Console-style token), so it is
a security product, not an attack tool.

```bash
avidscan authorize example.com   # publish the token it prints
avidscan confirm   example.com   # prove ownership
avidscan scan      example.com   # refused unless confirmed
```

No dependencies. [Full documentation →](avidscan/README.md)

## [`moat/`](moat/README.md) — security scanner for AI agent configuration

Audits what your AI agents are actually allowed to do. Scans MCP server
definitions, permission allowlists, hooks, subagents and skills for hardcoded
credentials, unreviewed code execution, prompt-injection surface, and
data-exfiltration paths that no single line of config reveals.

```bash
python -m moat .
```

No dependencies. Emits SARIF for GitHub code scanning.
[Full documentation →](moat/README.md)

## [`security_alert_system/`](security_alert_system/README.md) — Hebrew security-alert monitor

Monitors Hebrew-language news and Telegram sources for security events, matches
them against a keyword ruleset that handles Hebrew prefixes, suffixes and
niqqud, and dispatches alerts.
