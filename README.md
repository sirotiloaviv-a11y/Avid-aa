# Avid-aa

Two independent security projects, plus a trading journal.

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

## [`trading_journal/`](trading_journal/README.md) — יומן מסחר

A trading journal in Hebrew, built as a single HTML file. It shows daily P&L, an equity curve, a P&L calendar, performance statistics and a breakdown by strategy. Open `trading_journal/index.html` in a browser.
