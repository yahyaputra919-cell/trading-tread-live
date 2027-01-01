// Live mode: real-money trading through Connect with Tread (official kit).
//
// Safeguards this file keeps:
// - Paper mode is the default; live mode shows only after its tab is chosen.
// - An order is sent only from a user click + confirmation screen + understanding checkbox.
// - No order on page load or when the user connects an account.
// - A maximum per order (default 50) is checked before confirmation.
// - One clientOrderId per order, kept while the outcome is uncertain
//   (unknown / order_outcome_unknown / rate_limited / maintenance) so an
//   order is never sent twice.
// - Price and quantity are checked against the pair rules (checkOrder) first.
// - All outside text goes in as textContent, never HTML.

import { settings } from '/settings.js';

const $ = (id) => document.getElementById(id);
const CAP_KEY = 'trading-tread-live-cap';

// --- Mode tabs ---
const badge = $('mode-badge');
function setMode(live) {
  $('paper-mode').hidden = live;
  $('live-mode').hidden = !live;
  $('tab-paper').setAttribute('aria-pressed', String(!live));
  $('tab-live').setAttribute('aria-pressed', String(live));
  badge.textContent = live ? 'LIVE MODE — REAL MONEY' : 'PAPER MODE — VIRTUAL BALANCE';
  badge.className = 'badge' + (live ? ' live' : '');
}
$('tab-paper').addEventListener('click', () => setMode(false));
$('tab-live').addEventListener('click', () => setMode(true));

function say(text, ok = true) {
  $('r-msg').textContent = text;
  $('r-msg').className = 'msg ' + (ok ? 'up' : 'down');
}
function line(parent, text, cls = '') {
  const p = document.createElement('p');
  p.className = 'sub ' + cls;
  p.textContent = text;
  parent.append(p);
  return p;
}

// The per-order cap is stored in the user's browser.
try {
  const savedCap = localStorage.getItem(CAP_KEY);
  if (savedCap) $('r-cap').value = savedCap;
} catch { /* ignore */ }
$('r-cap').addEventListener('change', () => {
  try { localStorage.setItem(CAP_KEY, $('r-cap').value.trim()); } catch { /* ignore */ }
});

if (!settings.appId || !settings.kitReady) {
  $('r-status').textContent =
    'Live mode is not active at this address yet. The app must be deployed to deployontread.com ' +
    '(the platform provides the app id and installs the official kit) before an account can connect. ' +
    'Paper mode still works.';
} else {
  startLive().catch((error) => {
    $('r-status').textContent = 'Live mode failed to load: ' + (error?.message ?? String(error));
  });
}

async function startLive() {
  const { TreadApps, TreadConnection, checkOrder, connectButton, roundPrice, roundQuantity } =
    await import('/kit/index.js');

  // Made once when the page loads; when Tread sends the user back, the
  // connection finishes on its own. This places no order.
  const connection = new TreadConnection({ treadUrl: 'https://app.tread.fi', appId: settings.appId });
  const tread = new TreadApps({ gatewayUrl: settings.gatewayUrl, token: connection.token });

  $('r-connect').append(connectButton(connection));
  $('r-change').addEventListener('click', () => connection.connect());
  $('r-disconnect').addEventListener('click', () => connection.disconnect());

  let accounts = [];
  let rules = null;
  let book = null;
  let pending = null; // order awaiting confirmation / uncertain outcome
  let timer = null;

  const account = () => accounts.find((a) => a.id === $('r-account').value) ?? accounts[0];
  const quote = () => (account()?.exchange === 'Hyperliquid' ? 'USDC' : 'USDT');
  const pair = () => {
    const coin = $('r-coin').value;
    return $('r-market').value === 'perp' ? `${coin}:PERP-${quote()}` : `${coin}-${quote()}`;
  };
  const num = (id) => Number($(id).value.replace(',', '.'));

  connection.onChange((status) => {
    const connected = status.state === 'connected';
    $('r-connect').hidden = connected;
    $('r-change').hidden = !connected;
    $('r-disconnect').hidden = !connected;
    $('r-trade-card').hidden = !connected;
    $('r-account-card').hidden = !connected;
    $('r-status').textContent =
      status.error?.message ??
      (connected
        ? 'Connected. Choose an account, check the price, and an order is sent only after you confirm.'
        : status.state === 'connecting'
          ? 'Connecting to Tread…'
          : 'Connect your Tread account. In Tread you choose which exchange accounts this app may use.');

    const changed = JSON.stringify(accounts) !== JSON.stringify(status.accounts ?? []);
    accounts = status.accounts ?? [];
    if (connected && changed) {
      $('r-account').replaceChildren(
        ...accounts.map((a) => new Option(`Account ${a.id} on ${a.exchange}`, a.id))
      );
      void refreshMarket();
      void refreshAccount();
      void refreshOrders();
    }
    if (!connected) clearTimeout(timer);
  });

  async function refreshMarket() {
    clearTimeout(timer);
    const acc = account();
    if (!acc) return;
    try {
      const [newBook, newRules] = await Promise.all([
        tread.getOrderBook({ exchange: acc.exchange, pair: pair(), depth: 1 }),
        tread.getPairRules({ exchange: acc.exchange, pair: pair() }),
      ]);
      if (account()?.id !== acc.id) return;
      book = newBook;
      rules = newRules;
      const bid = book.bestBid?.price ?? '-';
      const ask = book.bestAsk?.price ?? '-';
      $('r-price').textContent =
        `Price ${pair()} on ${acc.exchange}: bid ${bid} / ask ${ask} ${quote()}` +
        (rules.trading ? '' : ' — this pair is halted at the exchange.');
      if (!$('r-limit').value && book.bestBid) $('r-limit').value = book.bestBid.price;
      estimate();
    } catch (error) {
      $('r-price').textContent = 'Price could not be loaded: ' + error.message;
    }
    if (!document.hidden && !$('live-mode').hidden) timer = setTimeout(refreshMarket, 5000);
  }

  function referencePrice() {
    if ($('r-type').value === 'limit') return num('r-limit');
    const bid = Number(book?.bestBid?.price);
    const ask = Number(book?.bestAsk?.price);
    return Number.isFinite(ask) && ask > 0 ? ask : bid;
  }

  function estimate() {
    const amount = num('r-amount');
    const price = referencePrice();
    $('r-estimate').textContent =
      amount > 0 && price > 0
        ? `Estimated amount: ${(amount / price).toLocaleString('en-US', { maximumFractionDigits: 8 })} ${$('r-coin').value} ` +
          `for ${amount.toLocaleString('en-US')} ${quote()} at a price of ${price.toLocaleString('en-US')}. ` +
          'The final amount is rounded down to the pair rules.'
        : 'Estimated coin amount: —';
  }

  for (const id of ['r-account', 'r-market', 'r-coin']) {
    $(id).addEventListener('change', () => {
      $('r-limit').value = '';
      $('r-reduce-wrap').hidden = $('r-market').value !== 'perp';
      void refreshMarket();
      if (id === 'r-account') { void refreshAccount(); void refreshOrders(); }
    });
  }
  $('r-type').addEventListener('change', () => {
    $('r-limit-wrap').hidden = $('r-type').value !== 'limit';
    estimate();
  });
  for (const id of ['r-amount', 'r-limit']) $(id).addEventListener('input', estimate);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && accounts.length > 0) void refreshMarket();
  });

  async function refreshAccount() {
    const acc = account();
    if (!acc) return;
    const balancesBox = $('r-balances');
    const positionsBox = $('r-positions');
    balancesBox.replaceChildren();
    positionsBox.replaceChildren();
    try {
      const { balances } = await tread.getBalances(acc.id);
      line(balancesBox, `Balances on ${acc.exchange}:`);
      if (balances.length === 0) line(balancesBox, 'No balances reported.');
      for (const b of balances) {
        line(balancesBox,
          `${b.asset} (${b.wallet}): total ${b.total ?? '-'}` +
          (b.available != null ? `, available ${b.available}` : '') +
          (b.equity != null ? `, equity ${b.equity}` : ''));
      }
    } catch (error) {
      line(balancesBox, 'Balances could not be read: ' + error.message, 'down');
    }
    try {
      const { positions } = await tread.getPositions(acc.id);
      line(positionsBox, 'Open perpetual positions:');
      if (positions.length === 0) line(positionsBox, 'No open positions.');
      for (const p of positions) {
        line(positionsBox,
          `${p.pair} ${p.side} ${p.size}` +
          (p.entryPrice != null ? ` @ ${p.entryPrice}` : '') +
          (p.leverage != null ? `, leverage ${p.leverage}x` : '') +
          (p.unrealizedPnl != null ? `, unrealized PnL ${p.unrealizedPnl}` : ''));
      }
    } catch (error) {
      line(positionsBox, 'Positions could not be read: ' + error.message, 'down');
    }
  }

  async function refreshOrders() {
    const acc = account();
    if (!acc) return;
    try {
      const orders = await tread.listOrders({ account: acc.id, status: 'open', limit: 50 });
      $('r-orders-empty').hidden = orders.length > 0;
      $('r-orders').replaceChildren(...orders.map((order) => {
        const tr = document.createElement('tr');
        const cells = [
          order.pair,
          order.side === 'buy' ? 'BUY' : 'SELL',
          order.status,
          order.quantity ?? '-',
          order.filledQuantity ?? '-',
          order.limitPrice ?? '-',
        ];
        cells.forEach((text, i) => {
          const td = document.createElement('td');
          td.textContent = text;
          if (i === 1) td.className = order.side === 'buy' ? 'up' : 'down';
          tr.append(td);
        });
        const td = document.createElement('td');
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'smallbtn';
        button.textContent = 'Cancel';
        button.addEventListener('click', () => void cancel(order));
        td.append(button);
        tr.append(td);
        return tr;
      }));
    } catch (error) {
      say('Open orders could not be read: ' + error.message, false);
    }
  }

  async function cancel(order) {
    if (!confirm(`Cancel the ${order.side === 'buy' ? 'BUY' : 'SELL'} ${order.quantity} ${order.pair}? ` +
      'The order may already have filled before the cancel arrives.')) return;
    try {
      const result = await tread.cancelOrder(order.id);
      say(`Order ${result.id}: status ${result.status}, filled ${result.filledQuantity ?? '?'} of ${result.quantity}.`,
        result.status === 'canceled');
    } catch (error) {
      say('Cancel is not confirmed yet: ' + error.message + ' Check the open orders list.', false);
    }
    void refreshOrders();
    void refreshAccount();
  }

  $('r-refresh').addEventListener('click', () => {
    void refreshAccount();
    void refreshOrders();
    void refreshMarket();
  });

  // --- Live order: click -> check -> confirm -> send once ---
  function prepare(side) {
    const acc = account();
    if (!acc) return say('Connect an account first.', false);
    if (!rules || !book) return say('Price and pair rules have not loaded yet, please wait a moment.', false);
    if (!rules.trading) return say('This pair is halted at the exchange, the order was not sent.', false);

    const amount = num('r-amount');
    const cap = num('r-cap');
    const type = $('r-type').value;
    const price = referencePrice();
    if (!Number.isFinite(amount) || amount <= 0) return say('Enter a valid amount first.', false);
    if (!Number.isFinite(cap) || cap <= 0) return say('Enter a maximum per order first.', false);
    if (amount > cap) {
      return say(`An amount of ${amount} ${quote()} exceeds your maximum per order (${cap} ${quote()}). ` +
        'The order was not sent. Raise the cap yourself if that is deliberate.', false);
    }
    if (!Number.isFinite(price) || price <= 0) return say('No reference price yet, the order was not sent.', false);

    // Amount and price as decimal text, rounded to the pair rules.
    const quantity = roundQuantity(rules, (amount / price).toFixed(12));
    let limitPrice;
    if (type === 'limit') {
      limitPrice = roundPrice(rules, String(num('r-limit')), side === 'buy' ? 'down' : 'up');
      const broken = checkOrder(rules, limitPrice, quantity);
      if (broken) return say(`Order not sent: it breaks a pair rule (${broken}).`, false);
    } else if (quantity === '0') {
      return say('Order not sent: the amount is below this pair\u2019s smallest step.', false);
    }

    pending = {
      clientOrderId: crypto.randomUUID(),
      account: acc.id,
      exchange: acc.exchange,
      pair: pair(),
      side,
      type,
      quantity,
      limitPrice,
      amount,
      quote: quote(),
      reduceOnly: $('r-market').value === 'perp' && $('r-reduce').checked,
    };

    $('r-modal-detail').textContent =
      `${side === 'buy' ? 'BUY' : 'SELL'} ${quantity} ${$('r-coin').value}\n` +
      `Pair: ${pending.pair} (${type}${type === 'limit' ? ' @ ' + limitPrice : ''})\n` +
      `Account: ${acc.id} on ${acc.exchange}\n` +
      `Estimated value: ${amount.toLocaleString('en-US')} ${pending.quote}` +
      (pending.reduceOnly ? '\nReduce-only: only reduces a position.' : '') +
      '\nThis is real money. A market order fills at the market price at that moment, which can differ from the estimate.';
    $('r-modal-check').checked = false;
    $('r-send').disabled = true;
    $('r-modal').hidden = false;
  }

  $('r-buy').addEventListener('click', () => prepare('buy'));
  $('r-sell').addEventListener('click', () => prepare('sell'));
  $('r-cancel-confirm').addEventListener('click', () => {
    $('r-modal').hidden = true;
    pending = null;
    say('Order cancelled before sending. Nothing was sent.', true);
  });
  $('r-modal-check').addEventListener('change', () => {
    $('r-send').disabled = !$('r-modal-check').checked;
  });
  $('r-send').addEventListener('click', () => void send());

  async function send() {
    if (!pending) return;
    $('r-send').disabled = true;
    $('r-buy').disabled = $('r-sell').disabled = true;
    try {
      const request = {
        account: pending.account,
        clientOrderId: pending.clientOrderId,
        pair: pending.pair,
        side: pending.side,
        type: pending.type,
        quantity: pending.quantity,
      };
      if (pending.type === 'limit') request.limitPrice = pending.limitPrice;
      if (pending.reduceOnly) request.reduceOnly = true;

      const order = await tread.placeOrder(request);
      showOrder(order);
      if (['filled', 'canceled', 'rejected'].includes(order.status)) {
        pending = null;
        $('r-modal').hidden = true;
      }
      // Status open/partially_filled/unknown: the same clientOrderId stays
      // held; never send it again as a new order.
      if (order.status !== 'unknown') $('r-modal').hidden = true;
    } catch (error) {
      await handlePlaceError(error);
    } finally {
      $('r-buy').disabled = $('r-sell').disabled = false;
      void refreshOrders();
      void refreshAccount();
    }
  }

  function showOrder(order) {
    say(
      `Order ${order.id}: ${order.status}, filled ${order.filledQuantity ?? '?'} of ${order.quantity} ${order.pair}.` +
      (order.reason ? ` ${order.reason}` : '') +
      (order.status === 'unknown'
        ? ' The outcome is uncertain and the order may be live. Do not send it again; check the open orders list.'
        : ''),
      order.status !== 'rejected' && order.status !== 'unknown'
    );
  }

  async function handlePlaceError(error) {
    const code = error?.code ?? '';
    if (code === 'order_outcome_unknown' && pending) {
      // The answer was lost: the order may exist. Look it up by the same id first.
      try {
        const [found] = await tread.listOrders({ clientOrderId: pending.clientOrderId });
        if (found) {
          showOrder(found);
          if (['filled', 'canceled', 'rejected'].includes(found.status)) pending = null;
          $('r-modal').hidden = true;
          return;
        }
      } catch { /* lanjut ke pesan di bawah */ }
      say('The order answer was lost and the order was not found. It may be live: ' +
        'do not send the same order again, check the open orders list and your account in Tread or at the exchange.', false);
      $('r-modal').hidden = true;
      return;
    }
    if (code === 'rate_limited' || code === 'maintenance') {
      const wait = error.retryAfterSeconds ?? '?';
      say(`Not sent yet (${code}). Wait ${wait} seconds, then press Send again: ` +
        'the same order id is used, so it cannot double.', false);
      $('r-send').disabled = !$('r-modal-check').checked;
      return;
    }
    if (code === 'order_refused' && error.order) {
      showOrder(error.order);
      pending = null;
      $('r-modal').hidden = true;
      return;
    }
    // Other refusals that clearly were not sent (e.g. outside the user's limits):
    // show them as they are, do not hide them.
    say('Order not sent: ' + (error?.message ?? String(error)), false);
    pending = null;
    $('r-modal').hidden = true;
  }
}
