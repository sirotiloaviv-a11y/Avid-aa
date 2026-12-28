# Avid-aa

Three independent projects: two for security, one for e-commerce.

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

## [`dropshipping/`](dropshipping/README.md) — human-in-the-loop dropshipping pipeline

Qualifies candidate products, then drafts a Shopify listing, ad creatives and a
paused campaign for each one you approve in Telegram. Dry-run by default, and
it never publishes or starts ad spend on its own.

```bash
cd dropshipping && pip install -r requirements.txt
python -m app run-pipeline --input data/sample_products.json
```
