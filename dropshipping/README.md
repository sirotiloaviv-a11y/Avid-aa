# Dropshipping pipeline

Takes candidate products from a feed to a reviewed store draft and a paused ad
campaign. You approve each product in Telegram, twice: once to build the
drafts, once to mark them ready.

**The code cannot publish a product or start ad spend.** Even with every live
flag on, it creates Shopify products as `DRAFT` and campaigns as `PAUSED`.
Publishing and switching ads on are things you do yourself in Shopify and Ads
Manager.

## Quick start

Needs Python 3.11+. No accounts or keys. Run everything from this folder.

```bash
cd dropshipping
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env

python -m app run-pipeline --input data/sample_products.json
```

This qualifies 13 of the 20 sample products, rejects 7 with reasons, and prints
the approval cards to the console. Carry on with one product:

```bash
python -m app approve DS-005     # builds drafts into output/DS-005/
python -m app launch DS-005      # simulated: becomes LIVE_PAUSED
python -m app check-ads --metrics data/sample_ad_metrics.json   # auto-pauses it
python -m app audit DS-005       # everything that happened
```

`run-pipeline --auto-approve` approves every qualified product at once, for
local testing. It is refused when a live flag is on. To start over, delete
`data/pipeline.db`.

| Command | What it does |
|---|---|
| `run-pipeline --input FILE` | Ingest a `.json` or `.csv` feed and send cards for new products |
| `approve` / `skip ID` | Decide on a product |
| `launch` / `reject ID` | Decide on its drafts (`launch` is dry-run only here) |
| `retire ID` | Pause a launched campaign and release its budget |
| `status [--status NEW]`, `audit [ID]` | Inspect state |
| `export ID` | Write the draft files again |
| `check-ads [--metrics FILE]` | Apply the kill switch and auto-pause rules |
| `bot` | Run the Telegram control panel |

Tests: `python -m pytest`. They never touch the network.

## How it works

```
feed -> ingest -> filters -> scoring -> storage -> notifier: product card
                                                     | Approve Product
              store_builder + creative_studio + ads_manager (drafts)
                                                     | notifier: preview card
                                                     | Mark Ready to Launch
                 guardrails -> Shopify DRAFT product -> PAUSED campaign
```

| Module | Role |
|---|---|
| `app/ingest` | Feed adapters and row validation |
| `app/filters`, `app/scoring` | Hard filters and the 0-100 score |
| `app/storage` | SQLite: products, scores, drafts, sent cards, audit log |
| `app/store_builder` | Store draft; dry-run and live Shopify clients |
| `app/creative_studio` | Three ad variations and creative briefs |
| `app/ads_manager` | Campaign draft, guardrails; dry-run and live Meta clients |
| `app/notifier` | Cards, console output, Telegram client and bot |
| `app/pipeline.py` | The only place a product changes status |

**Statuses.** `NEW` → `APPROVED` → `DRAFT_READY` → `LIVE_PAUSED`. `SKIPPED` covers
filtered out, skipped, rejected and retired; the reason is stored with it.

**Hard filters.** Rejected if fragile, over 2 kg, or if net margin before ads is
under 45% of the price. Net margin is
`est_price - supplier_cost - shipping_cost - 3% payment fee`.

**Score.** 40 points for ad longevity (full at 60 days), 35 for margin (ratio and
absolute amount), 25 for low risk (weight, shipping share, regulated
categories). The weights are starting guesses, not fitted to sales data; they
are constants at the top of `app/scoring/__init__.py`. The score ranks products
and does not reject any.

**Deduplication.** A `product_id` is processed once, even if its price later
changes in the feed.

### Feed format

Fields: `product_id, title, supplier_url, supplier_cost, shipping_cost, est_price,
ad_days_running, weight_kg, fragile, category, image_url, notes`. Only `image_url`
and `notes` are optional. Invalid rows are reported and skipped.

Write selling points in `notes` as `Features: first; second; third | anything else`.
Only the features part is used in customer-facing copy. The rest stays internal.

To add an API source, write a class whose `fetch()` yields dicts with these
fields and pass it to `Pipeline.ingest`.

### Copy is templated

Store and ad copy comes from templates, not a language model. It is a
consistent starting point that needs your edit. It makes no claims beyond the
feed and your settings, so make sure `SHIPPING_DAYS_*` and `RETURNS_DAYS` are true,
and have the policy text checked for the countries you sell to.

The compare-at price is a suggestion (`COMPARE_AT_MARKUP`). Many countries
prohibit showing a former price the product was never sold at. Set the markup to
`1` to leave it out.

## Guardrails

| Guardrail | Behaviour |
|---|---|
| Live flags | Off by default. With either on, `launch` works only from the Telegram button |
| Who can press | Only allowed user ids, in the configured chat |
| Mode binding | A preview sent in dry-run cannot authorise a live launch; a new preview is sent |
| `MAX_DAILY_BUDGET` | Caps the **sum** of daily budgets over all launched campaigns, checked at launch |
| `KILL_SWITCH_ACTIVE` | Blocks launches and pauses every campaign at the next check. Turning it on in `.env` needs no restart. If the bot was *started* with it on, restart to turn it off |
| Auto-pause | Pauses when spend reaches `MAX_SPEND_WITHOUT_CONVERSION` with no sale, or CPA passes the limit: the lower of `MAX_CPA` and the product's break-even |

What they do not cover:

- **Auto-pause only runs while `bot` is running** (every `AD_CHECK_INTERVAL_SECONDS`)
  or when you run `check-ads`. Spend can pass a limit between checks.
- Meta can spend more than the daily budget on a given day and evens it out over the week.
- Budgets you change in Ads Manager are not seen here.

So **set an account spending limit in Meta** too. It is the only cap that holds
if this program is not running.

## Going live, step by step

Do these in order and stay on each one until you trust it. Use a **new
`DATABASE_PATH` for each of steps 2 and 3**: products launched in simulation stay
simulated in the old database.

The live clients were written against the published API docs and tested with fake
responses only. Neither has run against a real account yet, so treat your first
live launch as the test.

### 1. Telegram

1. Create a bot with [@BotFather](https://t.me/BotFather) and send it any message.
2. Get your id from `https://api.telegram.org/bot<TOKEN>/getUpdates` (`message.chat.id`).
3. Set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID`. For a group, also set
   `TELEGRAM_ALLOWED_USER_IDS`.
4. Run `python -m app bot` in one terminal and `run-pipeline` in another. Everything
   behind the buttons is still simulated.

The bot needs its own token: two programs polling the same one conflict.

### 2. Shopify

1. Set up the store, identity checks and payments yourself in Shopify admin. This
   project never touches them; `PAYMENT_PROVIDER_REF` is only a label.
2. Create an app in the Shopify Dev Dashboard with the `write_products` scope and
   install it on your store. Try a development store first.
3. Set `SHOPIFY_STORE_DOMAIN`, `SHOPIFY_CLIENT_ID`, `SHOPIFY_CLIENT_SECRET` and
   `ENABLE_LIVE_SHOPIFY=true`, then restart the bot. The sample image URLs are
   placeholders, so use a real product.
4. Launch it from Telegram and check the draft in Shopify admin.

### 3. Meta ads

1. In Meta, set an **account spending limit**, and check that your pixel records purchases.
2. Set `META_ACCESS_TOKEN` (with `ads_management`), `META_AD_ACCOUNT_ID`, `META_PAGE_ID`
   and `META_PIXEL_ID`. `CURRENCY` must match the ad account, or the launch is refused.
3. Keep `MAX_DAILY_BUDGET` small. Set `ENABLE_LIVE_ADS=true` and restart the bot.
4. Launch one product from Telegram. Review the paused campaign in Ads Manager.
5. Publish the product in Shopify, open its page, and only then switch the
   campaign on yourself. Keep the bot running from here on.
6. Test the kill switch: set `KILL_SWITCH_ACTIVE=true` and confirm that the campaign pauses.

Campaigns launch with broad targeting; the interest keywords in the draft are
suggestions. TikTok is dry-run only, and turning on live ads with
`ADS_PLATFORM=tiktok` is refused.

If a launch fails halfway, press the button again: objects already recorded are
reused. If the error says the outcome is unknown, check Shopify or Ads Manager
first, because the object may exist without being recorded.
