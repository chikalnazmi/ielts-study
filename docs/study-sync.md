# Sinkronisasi beranda

## Aktivasi di Vercel dan Neon

1. Pastikan cabang Neon yang dipilih sama dengan tujuan DATABASE_URL backend dan sudah memiliki tabel users. Terapkan backend/study_state.sql di Neon SQL Editor. SQL ini hanya menambah tabel study_states bila belum ada. Instalasi baru juga dapat memakai migrasi lengkap proyek.
2. Deploy backend Go dengan rute POST /api/study/sync. Pastikan FRONTEND_URL mencakup origin frontend.
3. Deploy frontend dengan NEXT_PUBLIC_API_URL mengarah ke backend Vercel. Uji memakai akun pengujian di dua profil browser.
4. Buka beranda di perangkat lama terlebih dahulu. Tunggu status tersinkron sebelum menutupnya. Pada perangkat kedua, buka beranda dan periksa langkah sesi serta posisi kuis. Untuk memuat ulang data, buka bagian penyimpanan dan pilih Sinkronkan sekarang.

## Perilaku

- Identitas pemilik berasal dari JWT. Server menolak userId yang tidak cocok. Satu baris JSONB per akun digabung dalam transaksi dengan kunci baris.
- Perubahan dikirim saat beranda dibuka, mendapat fokus, terhubung kembali, atau saat progres berubah. Kegagalan dicoba lagi setelah satu menit jika beranda masih terbuka. Hasil sinkronisasi diterapkan ke tampilan setelah latihan yang aktif ditutup.
- Langkah dalam nomor sesi yang sama digabung. Sesi dengan nomor lebih besar menggantikan langkah lama. Variasi kuis terbaru dan posisi terjauh pada variasi yang sama dipertahankan. Untuk posisi seri, hasil pertama di server dipertahankan. Pilihan durasi, topik dan tanggal review mengikuti waktu perubahan pada perangkat. Data lama tanpa waktu perubahan tetap dapat diimpor.
- Draf, audio, isi soal dan token tidak termasuk dalam payload progres. Teks draf disimpan lokal sampai berhasil disimpan. Riwayat jurnal dan aktivitas tetap memakai endpoint progress yang sudah ada. Jika Simpan gagal, pengguna perlu mengulangi Simpan. Sinkronisasi otomatis hanya berlaku untuk progres beranda dan review.
- Batas permintaan sinkronisasi 2 MiB. Semua hari dan kartu milik pengguna saat ini dikirim sebagai satu snapshot. Bila volume berkembang besar, gunakan sinkronisasi inkremental.
- Bila perlu rollback, kembalikan deployment frontend dahulu. Pertahankan tabel dan penyimpanan browser agar progres tidak hilang.

## Vocabulary

Halaman Vocabulary dan beranda memakai endpoint yang sama. Jadwal kosakata berada di properti vocab pada JSONB study_states. Tidak ada tabel tambahan setelah migrasi Tahap 2B. Deploy backend baru lebih dahulu. Hanya ID catatan, tanggal review, level, dan waktu perubahan yang ikut disinkronkan untuk kosakata. Nilai Baru, Sedang dipelajari, dan Dikuasai berasal dari penilaian mandiri.

Uji dengan dua catatan berbeda. Pilih Belum ingat untuk kartu pertama dan Sudah ingat untuk yang kedua. Setelah sinkronisasi, buka Vocabulary di perangkat kedua. Hanya kartu pertama yang seharusnya jatuh tempo saat ini. Jadwal Bedah Soal dengan ID yang sama harus tetap utuh.

## Grammar A1

Data review Latihan 3 langkah disimpan di properti grammar pada study_states. Kuncinya ID topik referensi. Tidak perlu tabel tambahan. Deploy backend yang mengenali properti grammar sebelum frontend. Topik yang terakhir dibuka tersimpan di browser per akun.

Setiap sesi menilai tiga jawaban pertama. Jawaban yang perlu dikoreksi mengembalikan topik ke antrean hari ini setelah sesi selesai. Jika seluruh jawaban pertama benar, jarak review naik bertahap menjadi 1, 3, 7, 14, dan 30 hari. Latihan ekstra sebelum jadwal tidak menaikkan level. Status Dikuasai muncul pada level 3. Kuis dasar, kuis harian AI, dan catatan pribadi tetap memiliki alur masing-masing.

Kartu dari Bedah Soal dipilih berdasarkan kata kunci kategori dan target_pattern serta tanggal review. Ini perkiraan relevansi topik. Sumber soal tidak diasumsikan khusus Estudyme. Penilaian kartunya mengikuti jadwal Bedah Soal.
