// Aplikasi trading untuk Deploy on Tread (deployontread.com).
// Server hanya menyajikan halaman dan kit resmi Tread. Ia tidak memegang
// data pengguna: koneksi Tread tiap pengguna tinggal di browser pengguna itu,
// dan order asli hanya bisa dikirim dari klik pengguna di halamannya sendiri.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';

const HTML = 'text/html; charset=utf-8';
const SCRIPT = 'text/javascript; charset=utf-8';
const here = (file) => new URL(file, import.meta.url);

// Kit resmi Tread dipasang platform saat build (lihat package.json).
// Kalau belum terpasang (mis. jalan lokal tanpa npm install), mode asli
// nonaktif dan halaman tetap jalan untuk mode paper.
let kitFiles = new Map();
try {
  const kit = (file) => new URL(file, import.meta.resolve('tread-apps'));
  kitFiles = new Map([
    ['/kit/index.js', [kit('index.js'), SCRIPT]],
    ['/kit/connect.js', [kit('connect.js'), SCRIPT]],
    ['/kit/errors.js', [kit('errors.js'), SCRIPT]],
    ['/kit/stream.js', [kit('stream.js'), SCRIPT]],
  ]);
} catch {
  console.log('Kit tread-apps belum terpasang: mode asli nonaktif, mode paper tetap jalan.');
}

const files = new Map([
  ['/', [here('index.html'), HTML]],
  ['/index.html', [here('index.html'), HTML]],
  ['/page.js', [here('page.js'), SCRIPT]],
  ['/live.js', [here('live.js'), SCRIPT]],
  ...kitFiles,
]);

const answers = new Map();
for (const [path, [file, type]] of files) {
  answers.set(path, { type, body: await readFile(file) });
}

// Halaman perlu id aplikasi dari platform. Jangan ambil dari alamat:
// alamat bisa memakai nama pilihan, bukan id.
const settings = {
  appId: process.env.TREAD_APP_ID ?? '',
  gatewayUrl: process.env.TREAD_GATEWAY_URL ?? 'https://api.deployontread.com',
  kitReady: kitFiles.size > 0,
};
answers.set('/settings.js', {
  type: SCRIPT,
  body: `export const settings = ${JSON.stringify(settings)};\n`,
});

createServer((request, response) => {
  const path = request.url.split('?')[0];

  response.setHeader('Cache-Control', 'no-cache');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  // Tread menaruh kode sekali pakai di alamat saat pengguna kembali:
  // jangan bocorkan ke situs lain.
  response.setHeader('Referrer-Policy', 'no-referrer');
  // Hanya skrip sendiri yang jalan. Harga paper dari API publik Binance,
  // mode asli bicara ke gateway Tread dan app.tread.fi.
  response.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; connect-src https://api.binance.com https://data-api.binance.vision " +
      'https://api.deployontread.com https://app.tread.fi; ' +
      "style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
  );

  if (path === '/health') {
    return response.writeHead(200, { 'Content-Type': 'application/json' }).end('{"ok":true}\n');
  }

  const answer = answers.get(path);
  if (!answer) {
    return response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found.\n');
  }
  response.writeHead(200, { 'Content-Type': answer.type }).end(answer.body);
}).listen(Number(process.env.PORT ?? 8080), '0.0.0.0', () => {
  console.log(`Aplikasi trading jalan di port ${process.env.PORT ?? 8080}`);
});
