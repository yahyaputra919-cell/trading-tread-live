# Aturan aplikasi ini

Aplikasi trading yang di-host Tread (deployontread.com). Mode paper memakai
saldo virtual; mode asli memasang order sungguhan di akun exchange milik
pengguna yang menghubungkannya lewat Connect with Tread.

Dokumentasi resmi (Markdown): https://deployontread.com/docs/start.md,
https://deployontread.com/docs/kit-typescript.md,
https://deployontread.com/docs/connect.md,
https://deployontread.com/docs/deploy.md,
https://deployontread.com/docs/gateway.md. Baca sebelum mengubah kode;
jangan menebak nama panggilan atau field.

Aturan yang tidak boleh dilanggar:

- Order asli hanya dari klik pengguna setelah konfirmasi. Tidak pernah karena
  halaman dimuat, pengguna terhubung, atau timer berjalan.
- Satu `clientOrderId` untuk satu order. Pertahankan saat status `unknown`,
  error `order_outcome_unknown`, `rate_limited`, atau `maintenance`; jangan
  pernah mengirim ulang sebagai order baru.
- Jumlah dan harga adalah teks desimal. Periksa aturan pasangan
  (`getPairRules`, `roundPrice`, `roundQuantity`, `checkOrder`) sebelum kirim.
- Setelah batalkan order, lihat status dan jumlah terisinya; order bisa saja
  sudah terisi lebih dulu.
- Jangan pernah meminta kunci exchange, secret, atau password pengguna.
  Tread memegang kunci; aplikasi hanya menerima token berumur pendek.
- Koneksi tiap pengguna tinggal di browser pengguna itu. Jangan menulis token
  atau secret koneksi ke log, halaman, cookie, atau database.
- Teks dari luar masuk halaman sebagai `textContent`, tidak pernah HTML.
- `tread.json` hanya berisi `runtime`, `start`, `web`. Server listen di
  `0.0.0.0:$PORT` dan `/` menjawab cepat di bawah 500.
- Kit `tread-apps` dipasang dari https://deployontread.com/kits/, bukan npm.
- Aplikasi terkunci (hanya builder) sampai ada undangan atau builder memegang
  minimal 1.000 TREAD. Itu keadaan platform, bukan bug kode.
- Tidak ada testnet: pengujian mode asli memakai sub-account kecil.
