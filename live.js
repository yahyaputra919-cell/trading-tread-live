// Mode asli: trading uang sungguhan lewat Connect with Tread (kit resmi).
//
// Pengaman yang dijaga file ini:
// - Mode paper adalah bawaan; mode asli hanya tampil setelah tab-nya dipilih.
// - Order hanya dikirim dari klik pengguna + layar konfirmasi + centang paham.
// - Tidak ada order saat halaman dimuat atau saat pengguna menghubungkan akun.
// - Batas maksimum per order (bawaan 50) diperiksa sebelum konfirmasi.
// - Satu clientOrderId untuk satu order; dipertahankan saat hasil belum pasti
//   (unknown / order_outcome_unknown / rate_limited / maintenance) supaya
//   order tidak pernah terkirim dobel.
// - Harga dan jumlah diperiksa terhadap aturan pasangan (checkOrder) dulu.
// - Semua teks dari luar dimasukkan sebagai textContent, tidak pernah HTML.

import { settings } from '/settings.js';

const $ = (id) => document.getElementById(id);
const CAP_KEY = 'trading-tread-live-cap';

// --- Tab mode ---
const badge = $('mode-badge');
function setMode(live) {
  $('paper-mode').hidden = live;
  $('live-mode').hidden = !live;
  $('tab-paper').setAttribute('aria-pressed', String(!live));
  $('tab-live').setAttribute('aria-pressed', String(live));
  badge.textContent = live ? 'MODE ASLI — UANG SUNGGUHAN' : 'MODE PAPER — SALDO VIRTUAL';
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

// Batas per order tersimpan di browser pengguna.
try {
  const savedCap = localStorage.getItem(CAP_KEY);
  if (savedCap) $('r-cap').value = savedCap;
} catch { /* abaikan */ }
$('r-cap').addEventListener('change', () => {
  try { localStorage.setItem(CAP_KEY, $('r-cap').value.trim()); } catch { /* abaikan */ }
});

if (!settings.appId || !settings.kitReady) {
  $('r-status').textContent =
    'Mode asli belum aktif di alamat ini. Aplikasi harus di-deploy ke deployontread.com ' +
    '(platform memberi id aplikasi dan memasang kit resmi) sebelum akun bisa dihubungkan. ' +
    'Mode paper tetap bisa dipakai.';
} else {
  startLive().catch((error) => {
    $('r-status').textContent = 'Mode asli gagal dimuat: ' + (error?.message ?? String(error));
  });
}

async function startLive() {
  const { TreadApps, TreadConnection, checkOrder, connectButton, roundPrice, roundQuantity } =
    await import('/kit/index.js');

  // Dibuat sekali saat halaman dimuat; kalau Tread mengirim pengguna kembali,
  // koneksi selesai dengan sendirinya. Ini tidak memasang order apa pun.
  const connection = new TreadConnection({ treadUrl: 'https://app.tread.fi', appId: settings.appId });
  const tread = new TreadApps({ gatewayUrl: settings.gatewayUrl, token: connection.token });

  $('r-connect').append(connectButton(connection));
  $('r-change').addEventListener('click', () => connection.connect());
  $('r-disconnect').addEventListener('click', () => connection.disconnect());

  let accounts = [];
  let rules = null;
  let book = null;
  let pending = null; // order yang menunggu konfirmasi / hasil belum pasti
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
        ? 'Terhubung. Pilih akun, periksa harga, lalu order hanya terkirim setelah kamu konfirmasi.'
        : status.state === 'connecting'
          ? 'Menghubungkan ke Tread…'
          : 'Hubungkan akun Tread kamu. Di Tread kamu memilih akun exchange mana yang boleh dipakai aplikasi ini.');

    const changed = JSON.stringify(accounts) !== JSON.stringify(status.accounts ?? []);
    accounts = status.accounts ?? [];
    if (connected && changed) {
      $('r-account').replaceChildren(
        ...accounts.map((a) => new Option(`Akun ${a.id} di ${a.exchange}`, a.id))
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
        `Harga ${pair()} di ${acc.exchange}: bid ${bid} / ask ${ask} ${quote()}` +
        (rules.trading ? '' : ' — pasangan ini sedang dihentikan exchange.');
      if (!$('r-limit').value && book.bestBid) $('r-limit').value = book.bestBid.price;
      estimate();
    } catch (error) {
      $('r-price').textContent = 'Harga belum bisa diambil: ' + error.message;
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
        ? `Perkiraan jumlah: ${(amount / price).toLocaleString('id-ID', { maximumFractionDigits: 8 })} ${$('r-coin').value} ` +
          `untuk ${amount.toLocaleString('id-ID')} ${quote()} pada harga ${price.toLocaleString('id-ID')}. ` +
          'Jumlah akhir dibulatkan ke bawah mengikuti aturan pasangan.'
        : 'Perkiraan jumlah koin: —';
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
      line(balancesBox, `Saldo di ${acc.exchange}:`);
      if (balances.length === 0) line(balancesBox, 'Tidak ada saldo yang dilaporkan.');
      for (const b of balances) {
        line(balancesBox,
          `${b.asset} (${b.wallet}): total ${b.total ?? '-'}` +
          (b.available != null ? `, tersedia ${b.available}` : '') +
          (b.equity != null ? `, ekuitas ${b.equity}` : ''));
      }
    } catch (error) {
      line(balancesBox, 'Saldo belum bisa dibaca: ' + error.message, 'down');
    }
    try {
      const { positions } = await tread.getPositions(acc.id);
      line(positionsBox, 'Posisi perpetual terbuka:');
      if (positions.length === 0) line(positionsBox, 'Tidak ada posisi terbuka.');
      for (const p of positions) {
        line(positionsBox,
          `${p.pair} ${p.side} ${p.size}` +
          (p.entryPrice != null ? ` @ ${p.entryPrice}` : '') +
          (p.leverage != null ? `, leverage ${p.leverage}x` : '') +
          (p.unrealizedPnl != null ? `, PnL belum terealisasi ${p.unrealizedPnl}` : ''));
      }
    } catch (error) {
      line(positionsBox, 'Posisi belum bisa dibaca: ' + error.message, 'down');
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
          order.side === 'buy' ? 'BELI' : 'JUAL',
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
        button.textContent = 'Batalkan';
        button.addEventListener('click', () => void cancel(order));
        td.append(button);
        tr.append(td);
        return tr;
      }));
    } catch (error) {
      say('Order terbuka belum bisa dibaca: ' + error.message, false);
    }
  }

  async function cancel(order) {
    if (!confirm(`Batalkan order ${order.side === 'buy' ? 'BELI' : 'JUAL'} ${order.quantity} ${order.pair}? ` +
      'Order bisa saja sudah terisi sebelum pembatalan sampai.')) return;
    try {
      const result = await tread.cancelOrder(order.id);
      say(`Order ${result.id}: status ${result.status}, terisi ${result.filledQuantity ?? '?'} dari ${result.quantity}.`,
        result.status === 'canceled');
    } catch (error) {
      say('Pembatalan belum pasti: ' + error.message + ' Periksa daftar order terbuka.', false);
    }
    void refreshOrders();
    void refreshAccount();
  }

  $('r-refresh').addEventListener('click', () => {
    void refreshAccount();
    void refreshOrders();
    void refreshMarket();
  });

  // --- Order asli: klik -> periksa -> konfirmasi -> kirim sekali ---
  function prepare(side) {
    const acc = account();
    if (!acc) return say('Hubungkan akun dulu.', false);
    if (!rules || !book) return say('Harga dan aturan pasangan belum termuat, tunggu sebentar.', false);
    if (!rules.trading) return say('Pasangan ini sedang dihentikan exchange, order tidak dikirim.', false);

    const amount = num('r-amount');
    const cap = num('r-cap');
    const type = $('r-type').value;
    const price = referencePrice();
    if (!Number.isFinite(amount) || amount <= 0) return say('Isi jumlah yang benar dulu.', false);
    if (!Number.isFinite(cap) || cap <= 0) return say('Isi batas maksimum per order dulu.', false);
    if (amount > cap) {
      return say(`Jumlah ${amount} ${quote()} melewati batas maksimum per order kamu (${cap} ${quote()}). ` +
        'Order tidak dikirim. Naikkan batasnya sendiri kalau memang disengaja.', false);
    }
    if (!Number.isFinite(price) || price <= 0) return say('Harga acuan belum ada, order tidak dikirim.', false);

    // Jumlah dan harga sebagai teks desimal, dibulatkan mengikuti aturan pasangan.
    const quantity = roundQuantity(rules, (amount / price).toFixed(12));
    let limitPrice;
    if (type === 'limit') {
      limitPrice = roundPrice(rules, String(num('r-limit')), side === 'buy' ? 'down' : 'up');
      const broken = checkOrder(rules, limitPrice, quantity);
      if (broken) return say(`Order tidak dikirim: melanggar aturan pasangan (${broken}).`, false);
    } else if (quantity === '0') {
      return say('Order tidak dikirim: jumlahnya di bawah langkah terkecil pasangan ini.', false);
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
      `${side === 'buy' ? 'BELI' : 'JUAL'} ${quantity} ${$('r-coin').value}\n` +
      `Pasangan: ${pending.pair} (${type}${type === 'limit' ? ' @ ' + limitPrice : ''})\n` +
      `Akun: ${acc.id} di ${acc.exchange}\n` +
      `Perkiraan nilai: ${amount.toLocaleString('id-ID')} ${pending.quote}` +
      (pending.reduceOnly ? '\nReduce-only: hanya mengurangi posisi.' : '') +
      '\nIni uang asli. Order market terisi pada harga pasar saat itu, bisa berbeda dari perkiraan.';
    $('r-modal-check').checked = false;
    $('r-send').disabled = true;
    $('r-modal').hidden = false;
  }

  $('r-buy').addEventListener('click', () => prepare('buy'));
  $('r-sell').addEventListener('click', () => prepare('sell'));
  $('r-cancel-confirm').addEventListener('click', () => {
    $('r-modal').hidden = true;
    pending = null;
    say('Order dibatalkan sebelum terkirim. Tidak ada yang dikirim.', true);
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
      // Status open/partially_filled/unknown: clientOrderId yang sama tetap
      // dipegang; jangan pernah mengirim ulang sebagai order baru.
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
      `Order ${order.id}: ${order.status}, terisi ${order.filledQuantity ?? '?'} dari ${order.quantity} ${order.pair}.` +
      (order.reason ? ` ${order.reason}` : '') +
      (order.status === 'unknown'
        ? ' Hasilnya belum pasti dan order bisa saja hidup. Jangan kirim ulang; periksa daftar order terbuka.'
        : ''),
      order.status !== 'rejected' && order.status !== 'unknown'
    );
  }

  async function handlePlaceError(error) {
    const code = error?.code ?? '';
    if (code === 'order_outcome_unknown' && pending) {
      // Jawaban hilang: order bisa saja ada. Cari dengan id yang sama dulu.
      try {
        const [found] = await tread.listOrders({ clientOrderId: pending.clientOrderId });
        if (found) {
          showOrder(found);
          if (['filled', 'canceled', 'rejected'].includes(found.status)) pending = null;
          $('r-modal').hidden = true;
          return;
        }
      } catch { /* lanjut ke pesan di bawah */ }
      say('Jawaban order hilang dan order belum ditemukan. Order bisa saja hidup: ' +
        'jangan kirim order baru yang sama, periksa daftar order terbuka dan akunmu di Tread/exchange.', false);
      $('r-modal').hidden = true;
      return;
    }
    if (code === 'rate_limited' || code === 'maintenance') {
      const wait = error.retryAfterSeconds ?? '?';
      say(`Belum terkirim (${code}). Tunggu ${wait} detik, lalu tekan Kirim lagi: ` +
        'id order yang sama dipakai, jadi tidak akan dobel.', false);
      $('r-send').disabled = !$('r-modal-check').checked;
      return;
    }
    if (code === 'order_refused' && error.order) {
      showOrder(error.order);
      pending = null;
      $('r-modal').hidden = true;
      return;
    }
    // Penolakan lain yang jelas tidak terkirim (mis. di luar batas pengguna):
    // tampilkan apa adanya, jangan sembunyikan.
    say('Order tidak terkirim: ' + (error?.message ?? String(error)), false);
    pending = null;
    $('r-modal').hidden = true;
  }
}
