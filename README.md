# Crypto Trading for Deploy on Tread (Paper + Live)

A two-mode trading app for https://deployontread.com:

- **Paper mode (default):** $10,000 virtual balance, live prices from the
  public Binance API, paper buy/sell for BTC, ETH, SOL, BNB, XRP, and DOGE,
  holdings, profit/loss, and trade history. No real money.
- **Live mode:** the user connects through **Connect with Tread**, chooses
  which exchange accounts the app may use, and can place spot/perpetual
  orders (limit/market) with real money in their own account. The app never
  sees exchange keys and cannot withdraw funds.

Live-mode safeguards: orders only from a user click, a confirmation screen
showing account, exchange, pair, amount, and estimated value plus an
understanding checkbox, a maximum per order (default 50, set by the user),
pair-rule checks before sending, one `clientOrderId` per order kept while
the outcome is uncertain so it cannot double, an open-orders list with
cancel buttons, and balances/positions read from the exchange. The app does
not change leverage.

## Files

- `tread.json` — Deploy on Tread manifest (`runtime: node`, `web: true`)
- `server.mjs` — Node server listening on `0.0.0.0:$PORT`, serving the page
  and the official kit; it holds no user data
- `index.html` — the app page (both modes)
- `page.js` — paper mode
- `live.js` — live mode through the official `tread-apps` kit
- `package.json` — official kit dependency from
  https://deployontread.com/kits/tread-apps-0.7.0.tgz (not from npm)
- `AGENTS.md` — rules that must not be broken when changing the app

## Deploy to deployontread.com

Per https://deployontread.com/docs/start.html and
https://deployontread.com/docs/deploy.html:

1. Create an account at https://app.tread.fi, open Apps, press **New app**,
   and name it.
2. Push this folder to a GitHub repository (public or private).
3. On the app's page in Tread, press **Connect GitHub**, pick the repository
   and branch, then **Save and deploy**. Every later push redeploys.
4. The app lives at `https://<app-id>.deployontread.com`. On its page you can
   choose a named address, such as `https://myapp.deployontread.com`, once
   the app is open.

Requirements for other people to use it:

- Anyone with a Tread account can deploy, but the app is **locked** (only the
  builder can open it through Open preview and trade) until the builder has
  an invite from Tread or holds at least **1,000 TREAD** (staked counts).
  A locked builder is limited to 1 app, and everyone else sees a 404. That
  is the platform's state, not a bug.
- Once open, the builder must also claim a public handle before other users
  can connect their accounts.
- If the TREAD balance falls below 1,000 with no invite, the app locks
  again; users' open orders stay at their exchanges.

## Testing live mode

There is no testnet for outside builders and connecting an account from
localhost does not work yet, so live mode is tested at the deployed app's
address. A test order is a real order: use a **small sub-account**, not your
main account, and start with the smallest amount the pair accepts.

## Run locally (paper mode)

```bash
node server.mjs
# open http://localhost:8080
```

Without `npm install` and without an app id from the platform, live mode
shows as inactive with an explanation; paper mode works in full.
