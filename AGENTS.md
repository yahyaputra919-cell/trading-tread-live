# Rules for this app

A trading app hosted by Tread (deployontread.com). Paper mode uses a virtual
balance; live mode places real orders on the exchange accounts of users who
connect it through Connect with Tread.

Official documentation (Markdown): https://deployontread.com/docs/start.md,
https://deployontread.com/docs/kit-typescript.md,
https://deployontread.com/docs/connect.md,
https://deployontread.com/docs/deploy.md,
https://deployontread.com/docs/gateway.md. Read it before changing code;
do not guess call names or fields.

Rules that must not be broken:

- A live order only from a user click after confirmation. Never because the
  page loaded, a user connected, or a timer ran.
- One `clientOrderId` per order. Keep it through `unknown`,
  `order_outcome_unknown`, `rate_limited`, and `maintenance`; never send it
  again as a new order.
- Amounts and prices are decimal text. Check the pair rules
  (`getPairRules`, `roundPrice`, `roundQuantity`, `checkOrder`) before sending.
- After cancelling an order, look at its status and filled quantity; it may
  already have filled.
- Never ask a user for an exchange key, secret, or password. Tread holds the
  keys; the app only receives short-lived tokens.
- Each user's connection stays in that user's browser. Never write a token
  or connection secret to a log, page, cookie, or database.
- Outside text goes into the page as `textContent`, never HTML.
- `tread.json` holds only `runtime`, `start`, and `web`. The server listens
  on `0.0.0.0:$PORT` and `/` answers quickly, below 500.
- The `tread-apps` kit is installed from https://deployontread.com/kits/,
  not npm.
- The app is locked (builder only) until there is an invite or the builder
  holds at least 1,000 TREAD. That is the platform's state, not a code bug.
- There is no testnet: live-mode testing uses a small sub-account.
