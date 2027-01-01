# Trading Crypto untuk Deploy on Tread (Paper + Asli)

Aplikasi trading dua mode untuk https://deployontread.com:

- **Mode paper (bawaan):** saldo virtual $10.000, harga live dari API publik
  Binance, beli/jual virtual BTC, ETH, SOL, BNB, XRP, DOGE, kepemilikan,
  untung/rugi, riwayat. Tanpa uang asli.
- **Mode asli:** pengguna menghubungkan akunnya lewat **Connect with Tread**,
  memilih akun exchange mana yang boleh dipakai aplikasi, lalu bisa order
  spot/perpetual (limit/market) dengan uang sungguhan di akunnya sendiri.
  Aplikasi tidak pernah melihat kunci exchange dan tidak bisa menarik dana.

Pengaman mode asli: order hanya dari klik pengguna, layar konfirmasi berisi
akun/exchange/pasangan/jumlah/perkiraan nilai plus centang paham, batas
maksimum per order (bawaan 50, diatur pengguna), pemeriksaan aturan pasangan
sebelum kirim, satu `clientOrderId` per order yang dipertahankan saat hasil
belum pasti supaya tidak dobel, daftar order terbuka dengan tombol batalkan,
saldo dan posisi dibaca dari exchange. Leverage tidak diubah aplikasi.

## Isi folder

- `tread.json` — manifest Deploy on Tread (`runtime: node`, `web: true`)
- `server.mjs` — server Node, listen di `0.0.0.0:$PORT`, menyajikan halaman
  dan kit resmi; tidak memegang data pengguna
- `index.html` — halaman aplikasi (dua mode)
- `page.js` — mode paper
- `live.js` — mode asli lewat kit resmi `tread-apps`
- `package.json` — dependensi kit resmi dari
  https://deployontread.com/kits/tread-apps-0.7.0.tgz (bukan dari npm)
- `AGENTS.md` — aturan yang tidak boleh dilanggar saat mengubah aplikasi

## Deploy ke deployontread.com

Menurut https://deployontread.com/docs/start.html dan
https://deployontread.com/docs/deploy.html:

1. Buat akun di https://app.tread.fi, buka Apps, tekan **New app**, beri nama.
2. Push folder ini ke repo GitHub (publik atau privat).
3. Di halaman aplikasi di Tread, tekan **Connect GitHub**, pilih repo dan
   branch-nya, lalu **Save and deploy**. Setiap push berikutnya otomatis
   men-deploy ulang.
4. Aplikasi hidup di `https://<app-id>.deployontread.com`. Di halaman
   aplikasinya kamu bisa memilih nama alamat, misalnya
   `https://namaapp.deployontread.com`, setelah aplikasi terbuka.

Syarat diakses banyak orang:

- Siapa pun yang punya akun Tread bisa deploy, tetapi aplikasi **terkunci**
  (hanya builder yang bisa membuka lewat Open preview dan trading) sampai
  builder punya undangan dari Tread atau memegang minimal **1.000 TREAD**
  (staking dihitung). Aplikasi terkunci dibatasi 1 aplikasi, dan orang lain
  melihat 404. Itu keadaan platform, bukan bug.
- Setelah terbuka, builder juga harus mengklaim public handle sebelum
  pengguna lain bisa menghubungkan akunnya.
- Kalau saldo TREAD turun di bawah 1.000 dan tidak ada undangan, aplikasi
  terkunci lagi; order terbuka pengguna tetap di exchange mereka.

## Pengujian mode asli

Tidak ada testnet untuk builder luar dan menghubungkan akun dari localhost
belum bekerja, jadi mode asli diuji di alamat aplikasi yang sudah terdeploy.
Order pengujian adalah order sungguhan: pakai **sub-account kecil**, bukan
akun utama, dan mulai dari jumlah terkecil yang diterima pasangan.

## Jalan lokal (mode paper)

```bash
node server.mjs
# buka http://localhost:8080
```

Tanpa `npm install` dan tanpa id aplikasi dari platform, mode asli tampil
nonaktif dengan penjelasan; mode paper tetap jalan penuh.
