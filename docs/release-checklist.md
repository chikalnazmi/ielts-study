# Pemeriksaan sebelum rilis

## Verifikasi lokal

- Dari frontend jalankan `node --test tests/*.test.mjs`, `npx eslint .`, lalu `npm run build`.
- Dari backend jalankan `go test ./...`.
- Di Progress pilih Minggu Ini dengan respons ringkasan mingguan gagal. Pastikan Hari Ini tetap bisa dipilih dan menampilkan data harian.
- Coba target Grammar nol dengan target lain aktif. Kartu Grammar harus menampilkan “Tanpa target”. Jika semua nol, tampilkan pilihan target tanpa merayakan pencapaian.
- Biarkan Progress terbuka hingga tanggal lokal berubah atau aktifkan kembali tab keesokan hari. Pastikan permintaan ringkasan memakai tanggal baru dan streak kemarin bertahan sampai hari ini berakhir.

## Vercel dan Neon

- [ ] Cocokkan cabang Neon dengan DATABASE_URL backend. Gunakan DATABASE_URL_UNPOOLED untuk migrasi jika tersedia. Ikuti [panduan sinkronisasi](study-sync.md).
- [ ] Periksa JWT_SECRET, FRONTEND_URL dan kunci penyedia AI di backend. Pastikan NEXT_PUBLIC_API_URL frontend mengarah ke origin backend Vercel sebelum build. Jika kosong, kode memakai localhost:8080.
- [ ] Deploy backend dahulu, lalu frontend. Pastikan izin origin sesuai dengan domain frontend yang diuji.
- [ ] Dengan akun uji, cek login, simpan jurnal, muat ulang dan periksa riwayat. Uji sinkronisasi review dua perangkat sesuai panduan. Pastikan akun lain tidak menampilkan data akun uji.
- [ ] Coba satu soal bergambar untuk OCR, satu koreksi AI, rekaman mikrofon dengan izin diterima dan ditolak, serta pemutaran suara di HP.
- [ ] Periksa ulang tujuh halaman utama di HP dan desktop dengan data akun uji. Pastikan catatan tetap tersedia setelah keluar dan masuk kembali.
