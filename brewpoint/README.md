# BrewPoint

A point of sale for an Israeli coffee shop: register, order history,
recipe-based inventory and a live sales dashboard. The interface, menu, receipts
and messages are in Hebrew, laid out right to left. Prices are in shekels, dates
are dd.mm.yyyy and business days follow Asia/Jerusalem.

## Run it

Needs Node 22.13 or newer. The database is SQLite, built into Node.

```bash
cd brewpoint
npm install
npm start          # builds the front end, then serves http://localhost:3000
```

The first start creates `data/brewpoint-il.db` with 38 products, their recipes, 45
stock items and two weeks of sample orders. Delete that file to start again.

| Account | Username | Password |
|---|---|---|
| Admin | `admin` | `brewpoint-admin` |
| Cashier | `cashier` | `brewpoint-cashier` |

The sign-in page offers these accounts until their passwords are changed
(profile menu, Change password). **Change both before real use.**

| Can | Admin | Cashier |
|---|---|---|
| Take orders, see history and stock, print, export CSV | yes | yes |
| Void orders; add, edit, restock and delete stock items | yes | no |

`npm run dev` runs the API and the front end with live reload.

## Settings

| Variable | Default | |
|---|---|---|
| `PORT` | `3000` | |
| `DATABASE_PATH` | `data/brewpoint-il.db` | |
| `SHOP_TZ` | `Asia/Jerusalem` | Decides when a business day starts |
| `DEMO_ORDERS` | `true` | `false` seeds the menu and stock without sample orders |
| `SECURE_COOKIES` | `false` | Set to `true` when served over HTTPS |

## How it works

```
shared/pos.js      pricing, option and recipe rules, used by server and register
server/core/       API, SQL schema, seed data; no Node-only imports
server/http.js     HTTP, cookies, live updates, static files
server/db.js       SQLite adapter
src/               React front end
```

- **The server decides.** The register shows prices instantly, but the server
  recalculates them from the database and refuses an order whose total differs.
- **An order is one transaction.** Order, items, payment, stock deductions and
  the stock log are all saved, or none are. Stock can't go below zero, and a retried
  checkout returns the first order instead of charging again.
- **Tips** have no upper limit: any amount, or 10, 12 or 15 percent rounded to a
  whole shekel. They count as income in every sales figure, and the part
  that goes to the staff is also shown on its own.
- **Recipes.** Small, medium and large use 1, 1.25 and 1.5 times the liquid
  ingredients. Hot and iced use different cups. Soy and oat replace whole milk.
- **Voiding** refunds the simulated payment and puts the ingredients back.
- Money is stored in whole agorot (`*_cents` columns hold hundredths of a shekel).

Prices are in `server/core/seed.js` and apply when a database is first created.

The earlier English edition kept dollar amounts in `data/brewpoint.db`. This
edition doesn't read or change that file, and refuses to open it.

Payments (cash, Bit, card) are simulated: every charge is approved and no money moves. A real
gateway goes in `server/core/payments.js`.

The receipt is a sales summary, not a tax invoice: it has no business number, VAT
line or allocation number.

Not included yet: screens to manage staff accounts, products or recipes.

## Tests

```bash
npm test                              # API and business rules
npm run build && npm run test:e2e     # the whole workflow in a browser, needs Playwright
```

`npm run build:preview` makes a static copy in `dist-preview/` that runs the same
`server/core` code on SQLite inside the browser. It is for demos: each visitor
gets their own data, kept in their browser.
