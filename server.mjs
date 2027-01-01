// Trading app for Deploy on Tread (deployontread.com).
// The server only serves the page and the official Tread kit. It holds no
// user data: each user's Tread connection stays in that user's browser,
// and a live order can only be sent from a click on their own page.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';

const HTML = 'text/html; charset=utf-8';
const SCRIPT = 'text/javascript; charset=utf-8';
const here = (file) => new URL(file, import.meta.url);

// The official Tread kit is installed by the platform at build time (see package.json).
// If it is not installed yet (e.g. running locally without npm install), live
// mode is inactive and the page still works for paper mode.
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
  console.log('tread-apps kit not installed yet: live mode inactive, paper mode still works.');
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

// The page needs the app id from the platform. Do not take it from the address:
// the address may use a chosen name, not the id.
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
  // Tread puts a one-time code in the address when the user returns:
  // do not leak it to other sites.
  response.setHeader('Referrer-Policy', 'no-referrer');
  // Only our own scripts run. Paper prices come from the public Binance API,
  // live mode talks to the Tread gateway and app.tread.fi.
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
  console.log(`Trading app running on port ${process.env.PORT ?? 8080}`);
});
