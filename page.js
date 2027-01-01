// Paper crypto trading: live prices from the public Binance API, virtual balance in the browser.
// No connection to Tread or any exchange, and no real order can be placed from here.

const COINS = [
  { symbol: 'BTCUSDT', name: 'Bitcoin', short: 'BTC' },
  { symbol: 'ETHUSDT', name: 'Ethereum', short: 'ETH' },
  { symbol: 'SOLUSDT', name: 'Solana', short: 'SOL' },
  { symbol: 'BNBUSDT', name: 'BNB', short: 'BNB' },
  { symbol: 'XRPUSDT', name: 'XRP', short: 'XRP' },
  { symbol: 'DOGEUSDT', name: 'Dogecoin', short: 'DOGE' },
];
const START_CASH = 10000;
const FEE = 0.001; // 0.1%
const HOSTS = ['https://api.binance.com', 'https://data-api.binance.vision'];
const STORE_KEY = 'paper-trading-tread-v1';

const $ = (id) => document.getElementById(id);
const prices = new Map(); // symbol -> {price, change24}
let selected = 'BTCUSDT';
let chartPoints = [];

let state = load();
function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed.cash === 'number' && parsed.holdings && Array.isArray(parsed.history)) return parsed;
    }
  } catch { /* start fresh */ }
  return { cash: START_CASH, holdings: {}, history: [] };
}
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch { /* ignore */ }
}

const usd = (n, digits = 2) =>
  '$' + n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const priceFmt = (n) => {
  if (n >= 1000) return usd(n, 2);
  if (n >= 1) return usd(n, 3);
  return usd(n, 5);
};
const qtyFmt = (n) => n.toLocaleString('en-US', { maximumFractionDigits: 8 });
const signed = (n) => (n >= 0 ? '+' : '−') + usd(Math.abs(n)).slice(0);
const cls = (n) => (n >= 0 ? 'up' : 'down');

async function fetchJson(path) {
  let lastError;
  for (const host of HOSTS) {
    try {
      const res = await fetch(host + path);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } catch (e) { lastError = e; }
  }
  throw lastError ?? new Error('Could not load prices');
}

async function refreshPrices() {
  const symbols = encodeURIComponent(JSON.stringify(COINS.map((c) => c.symbol)));
  const rows = await fetchJson(`/api/v3/ticker/24hr?symbols=${symbols}`);
  for (const row of rows) {
    prices.set(row.symbol, {
      price: Number(row.lastPrice),
      change24: Number(row.priceChangePercent),
    });
  }
}

async function refreshChart() {
  const rows = await fetchJson(`/api/v3/klines?symbol=${selected}&interval=1h&limit=24`);
  chartPoints = rows.map((r) => Number(r[4])); // closing price
}

function drawChart() {
  const canvas = $('chart');
  const ctx = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  ctx.clearRect(0, 0, w, h);
  if (chartPoints.length < 2) return;
  const min = Math.min(...chartPoints);
  const max = Math.max(...chartPoints);
  const pad = (max - min) * 0.08 || max * 0.001;
  const x = (i) => (i / (chartPoints.length - 1)) * (w - 20) + 10;
  const y = (v) => h - 16 - ((v - (min - pad)) / ((max + pad) - (min - pad))) * (h - 32);
  const rising = chartPoints[chartPoints.length - 1] >= chartPoints[0];
  ctx.beginPath();
  chartPoints.forEach((v, i) => (i === 0 ? ctx.moveTo(x(i), y(v)) : ctx.lineTo(x(i), y(v))));
  ctx.strokeStyle = rising ? '#16c784' : '#ea3943';
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.lineTo(x(chartPoints.length - 1), h - 8);
  ctx.lineTo(x(0), h - 8);
  ctx.closePath();
  ctx.fillStyle = rising ? 'rgba(22,199,132,.14)' : 'rgba(234,57,67,.14)';
  ctx.fill();
}

function equity() {
  let total = state.cash;
  for (const [symbol, holding] of Object.entries(state.holdings)) {
    const p = prices.get(symbol)?.price;
    if (p) total += holding.qty * p;
  }
  return total;
}

function render() {
  // Coin picker buttons
  const pairs = $('pairs');
  pairs.replaceChildren(...COINS.map((coin) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pair';
    button.setAttribute('aria-pressed', String(coin.symbol === selected));
    const p = prices.get(coin.symbol);
    const title = document.createElement('span');
    title.className = 's';
    title.textContent = coin.short + '/USDT';
    const sub = document.createElement('span');
    sub.className = 'p ' + (p ? cls(p.change24) : '');
    sub.textContent = p ? `${priceFmt(p.price)} (${p.change24 >= 0 ? '+' : ''}${p.change24.toFixed(2)}%)` : '…';
    button.append(title, sub);
    button.addEventListener('click', () => {
      selected = coin.symbol;
      chartPoints = [];
      render();
      refreshChart().then(drawChart).catch(() => {});
    });
    return button;
  }));

  const coin = COINS.find((c) => c.symbol === selected);
  const p = prices.get(selected);
  $('bigprice').textContent = p ? priceFmt(p.price) : '—';
  $('chg24').textContent = p ? `${p.change24 >= 0 ? '▲ +' : '▼ '}${p.change24.toFixed(2)}% (24h)` : '—';
  $('chg24').className = 'chg ' + (p ? cls(p.change24) : '');
  $('pairname').textContent = `${coin.name} (${coin.short}/USDT)`;

  $('cash').textContent = usd(state.cash);
  const eq = equity();
  $('equity').textContent = usd(eq);
  const pnl = eq - START_CASH;
  $('pnl').textContent = `${pnl >= 0 ? '+' : '−'}${usd(Math.abs(pnl))} (${((pnl / START_CASH) * 100).toFixed(2)}%)`;
  $('pnl').className = 'v ' + cls(pnl);

  const amount = Number($('amount').value.replace(',', '.'));
  const holding = state.holdings[selected];
  if (p && amount > 0) {
    $('estimate').textContent =
      `Buying ${usd(amount)} ≈ ${qtyFmt((amount * (1 - FEE)) / p.price)} ${coin.short}. ` +
      `You hold ${qtyFmt(holding?.qty ?? 0)} ${coin.short} (${usd((holding?.qty ?? 0) * p.price)}).`;
  } else {
    $('estimate').textContent = 'Estimated receive: —';
  }
  $('buy').disabled = !p;
  $('sell').disabled = !p || !(holding?.qty > 0);

  // Holdings
  const rows = Object.entries(state.holdings).filter(([, h]) => h.qty > 0);
  $('holdings-empty').hidden = rows.length > 0;
  $('holdings').replaceChildren(...rows.map(([symbol, h]) => {
    const c = COINS.find((x) => x.symbol === symbol);
    const now = prices.get(symbol)?.price ?? 0;
    const value = h.qty * now;
    const gain = value - h.qty * h.avgCost;
    const tr = document.createElement('tr');
    const cells = [
      `${c?.short ?? symbol}`,
      qtyFmt(h.qty),
      priceFmt(h.avgCost),
      now ? priceFmt(now) : '—',
      usd(value),
      `${gain >= 0 ? '+' : '−'}${usd(Math.abs(gain))}`,
    ];
    cells.forEach((text, i) => {
      const td = document.createElement('td');
      td.textContent = text;
      if (i === 5) td.className = cls(gain);
      tr.append(td);
    });
    return tr;
  }));

  // History (newest first, at most 50 shown)
  $('history-empty').hidden = state.history.length > 0;
  $('history').replaceChildren(...state.history.slice(0, 50).map((t) => {
    const tr = document.createElement('tr');
    const cells = [
      new Date(t.time).toLocaleString('en-US', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }),
      t.side === 'buy' ? 'BUY' : 'SELL',
      COINS.find((c) => c.symbol === t.symbol)?.short ?? t.symbol,
      priceFmt(t.price),
      qtyFmt(t.qty),
      usd(t.total),
    ];
    cells.forEach((text, i) => {
      const td = document.createElement('td');
      td.textContent = text;
      if (i === 1) td.className = t.side === 'buy' ? 'up' : 'down';
      tr.append(td);
    });
    return tr;
  }));

  drawChart();
}

function say(text, ok = true) {
  $('msg').textContent = text;
  $('msg').className = 'msg ' + (ok ? 'up' : 'down');
}

function trade(side) {
  const coin = COINS.find((c) => c.symbol === selected);
  const p = prices.get(selected)?.price;
  const amount = Number($('amount').value.replace(',', '.'));
  if (!p) return say('Prices have not loaded yet, please wait a moment.', false);
  if (!Number.isFinite(amount) || amount <= 0) return say('Enter a valid USDT amount first.', false);

  if (side === 'buy') {
    if (amount > state.cash) return say(`Not enough virtual balance. You have ${usd(state.cash)} left.`, false);
    const qty = (amount * (1 - FEE)) / p;
    const h = state.holdings[selected] ?? { qty: 0, avgCost: 0 };
    h.avgCost = (h.qty * h.avgCost + amount) / (h.qty + qty);
    h.qty += qty;
    state.holdings[selected] = h;
    state.cash -= amount;
    state.history.unshift({ time: Date.now(), side, symbol: selected, price: p, qty, total: amount });
    say(`Paper-bought ${qtyFmt(qty)} ${coin.short} at ${priceFmt(p)}.`);
  } else {
    const h = state.holdings[selected];
    const ownedValue = (h?.qty ?? 0) * p;
    if (!h || h.qty <= 0) return say(`You do not hold any paper ${coin.short} yet.`, false);
    if (amount > ownedValue) return say(`Your ${coin.short} is only worth ${usd(ownedValue)}.`, false);
    const qty = amount / p;
    const received = amount * (1 - FEE);
    h.qty -= qty;
    if (h.qty < 1e-12) delete state.holdings[selected];
    state.cash += received;
    state.history.unshift({ time: Date.now(), side, symbol: selected, price: p, qty, total: received });
    say(`Paper-sold ${qtyFmt(qty)} ${coin.short}, ${usd(received)} added to your virtual balance.`);
  }
  save();
  render();
}

$('buy').addEventListener('click', () => trade('buy'));
$('sell').addEventListener('click', () => trade('sell'));
$('amount').addEventListener('input', render);
document.querySelectorAll('[data-pct]').forEach((button) => {
  button.addEventListener('click', () => {
    $('amount').value = String(Math.floor((state.cash * Number(button.dataset.pct)) / 100));
    render();
  });
});
$('reset').addEventListener('click', () => {
  if (!confirm('Reset the virtual balance to $10,000 and delete all holdings and history?')) return;
  state = { cash: START_CASH, holdings: {}, history: [] };
  save();
  render();
  say('Virtual balance reset to $10,000.');
});

async function tick(first = false) {
  try {
    await refreshPrices();
    if (first || chartPoints.length === 0) await refreshChart();
    $('dot').className = 'dot';
    $('status').textContent =
      'Live prices · updated ' +
      new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' local time';
  } catch {
    $('dot').className = 'dot off';
    $('status').textContent = 'Live prices could not be loaded, retrying…';
  }
  render();
}

render();
tick(true);
setInterval(() => { if (!document.hidden) tick(); }, 5000);
setInterval(() => { if (!document.hidden) refreshChart().then(drawChart).catch(() => {}); }, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
