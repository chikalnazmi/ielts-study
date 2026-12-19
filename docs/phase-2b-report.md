# Laporan Tahap 2B: Idempotent Seeder 8 Topik Grammar A1

Tahap 2B mengimplementasikan *seeder* awal yang hanya mengisi **8 topik Grammar level A1** (beserta 4 kategorinya) ke PostgreSQL Neon menggunakan pendekatan *Pattern Recognition & Chunking*, struktur 15 blok pembelajaran, serta validasi silang antara buku referensi di `/references` dan halaman terverifikasi di *Cambridge English Grammar Today*.

> **Ruang Lingkup Tahap 2B:** Belum ada implementasi AI, API endpoint baru, atau perubahan frontend — berhenti di sini untuk evaluasi kualitas materi A1 sebelum lanjut ke Tahap 2C.

---

## 1. Perubahan Kode & Struktur File Baru

Seluruh seeder ditempatkan pada package `main` terpisah di `backend/cmd/seed/` dan dipecah menjadi 3 file agar rapi dan mudah dibaca pemula:

1. [`backend/cmd/seed/main.go`](file:///c:/Apps/ielts-study/backend/cmd/seed/main.go) — *Runner* seeder yang membuka koneksi direct Neon (`DATABASE_URL_UNPOOLED`), menjalankan seluruh *upsert* dalam **satu transaksi database (`db.Transaction`)**, menjaga `user_grammar_progress` tidak tersentuh, dan mencetak ringkasan jumlah baris.
2. [`backend/cmd/seed/a1_part1.go`](file:///c:/Apps/ielts-study/backend/cmd/seed/a1_part1.go) — Mendefinisikan `a1Categories()` (4 kategori A1) dan `a1TopicsPart1()` (Topik A1 #1 sampai #4).
3. [`backend/cmd/seed/a1_part2.go`](file:///c:/Apps/ielts-study/backend/cmd/seed/a1_part2.go) — Mendefinisikan `a1TopicsPart2()` (Topik A1 #5 sampai #8).

### Catatan Perbaikan Teknis Selama Implementasi (Zero-Value Boolean GORM)
Saat memverifikasi query SQL pertama kali, ditemukan bahwa field `IsCorrect bool` pada `GrammarExample` memiliki tag GORM `default:true`. Di Golang, nilai `false` adalah *zero-value* untuk `bool`, sehingga saat memakai `Create(&struct)`, GORM mengganti `IsCorrect: false` menjadi `true` sesuai nilai `default`. Masalah ini langsung diatasi di `backend/cmd/seed/main.go` dengan mengirimkan `map[string]any` saat *upsert* `GrammarTopic` dan `GrammarExample`, sehingga ke-16 contoh kalimat salah (`is_correct = false`) tersimpan persis sesuai aslinya.

---

## 2. Daftar 8 Topik Grammar A1 yang Berhasil Di-seed

Setiap topik memiliki **15 blok pembelajaran** (*judul, CEFR, sumber, penjelasan sederhana, fungsi, pola inti, panduan pattern recognition & chunking, contoh benar + terjemahan, contoh salah + alasan, perbandingan pola mirip, common mistakes, tips IELTS Reading, tips IELTS Writing, latihan, dan pembahasan*):

| # | Slug | Judul Topik | Kategori | Sumber Utama (`source_type`) | Contoh (Benar/Salah) | Common Mistakes | Quiz |
| :---: | :--- | :--- | :--- | :--- | :---: | :---: | :---: |
| 1 | `word-phrase-clause-parts-of-speech` | Word, Phrase, Clause & Parts of Speech | `sentence-structure` | Pauzan BAB 1 (`local_book`) | 5 (3 / 2) | 2 | 3 |
| 2 | `nominal-sentences-to-be-there-is-are` | Kalimat Nominal (To Be) & There is/are | `sentence-structure` | Pauzan BAB 2, 6, 27 (`local_book`) | 5 (3 / 2) | 2 | 3 |
| 3 | `nouns-plurals-and-pronouns` | Kata Benda (Countable/Uncountable), Plural & Pronouns | `nouns-determiners` | Oxford Guide Ch. 17, 20, 22 (`oxford_grammar`) | 5 (3 / 2) | 2 | 3 |
| 4 | `articles-and-demonstratives` | Articles (a, an, the, Zero Article) & Demonstratives | `nouns-determiners` | Oxford Guide Ch. 19–20 (`oxford_grammar`) | 5 (3 / 2) | 2 | 3 |
| 5 | `basic-quantifiers-many-much-some-any` | Basic Quantifiers (many, much, a lot of, some, any) | `nouns-determiners` | Oxford Guide Ch. 21 (`oxford_grammar`) | 5 (3 / 2) | 2 | 3 |
| 6 | `simple-present-and-adverbs-of-frequency` | Simple Present & Adverbs of Frequency | `tenses-time` | Oxford Guide Ch. 9 §64, Ch. 25 (`oxford_grammar`) | 5 (3 / 2) | 2 | 3 |
| 7 | `present-continuous-and-basic-prepositions` | Present Continuous & Prepositions Dasar (in, on, at) | `tenses-time` | Oxford Guide Ch. 9 §64, Ch. 27 (`oxford_grammar`) | 5 (3 / 2) | 2 | 3 |
| 8 | `basic-word-order-and-conjunctions` | Urutan Kata Dasar (SVO-MPT) & Conjunctions | `clauses-connectors` | Oxford Guide Ch. 2, Ch. 30 (`oxford_grammar`) | 5 (3 / 2) | 2 | 3 |

*(Catatan: Level `A1` pada seluruh 8 topik ditandai `cefr_is_estimated = true` karena kedua buku PDF grammar tidak mencantumkan label CEFR eksplisit).*

---

## 3. Daftar Sumber yang Digunakan & Diverifikasi (`2026-12-17`)

Seluruh penjelasan ditulis ulang secara orisinal dalam Bahasa Indonesia (parafrase, tanpa menyalin isi buku atau situs) dan divalidasi dengan sumber-sumber berikut:

### A. Referensi Buku Lokal (`/references`)
- **Oxford Guide to English Grammar** (John Eastwood — Oxford University Press, 1994/2002): Ch. 1–2, Ch. 9 §64, Ch. 11, Ch. 17, Ch. 19–22, Ch. 25, Ch. 27, Ch. 30.
- **Complete English Grammar (Tata bahasa Inggris Lengkap)** (Dr. H. Pauzan, 2021): BAB 1, BAB 2, BAB 5, BAB 6, BAB 7, BAB 14, BAB 19, BAB 26, BAB 27, BAB 28, BAB 33, BAB 35, BAB 40, BAB 69, BAB 100, BAB 113–114, BAB 118.

### B. Referensi Eksternal Terverifikasi (`Cambridge Dictionary — English Grammar Today`)
Seluruh **17 URL spesifik** di bawah ini telah diakses dan diverifikasi mengembalikan **`HTTP 200 OK`** pada `2026-12-17`:
1. Topik 1: `https://dictionary.cambridge.org/grammar/british-grammar/word-classes-and-phrase-classes` & `https://dictionary.cambridge.org/grammar/british-grammar/clauses`
2. Topik 2: `https://dictionary.cambridge.org/grammar/british-grammar/be` & `https://dictionary.cambridge.org/grammar/british-grammar/there-is-there-s-and-there-are`
3. Topik 3: `https://dictionary.cambridge.org/grammar/british-grammar/nouns-countable-and-uncountable` & `https://dictionary.cambridge.org/grammar/british-grammar/pronouns-personal-i-me-you-him-it-they-etc`
4. Topik 4: `https://dictionary.cambridge.org/grammar/british-grammar/a-an-and-the` & `https://dictionary.cambridge.org/grammar/british-grammar/this-that-these-those`
5. Topik 5: `https://dictionary.cambridge.org/grammar/british-grammar/much-many-a-lot-of-lots-of-quantifiers` & `https://dictionary.cambridge.org/grammar/british-grammar/some-and-any`
6. Topik 6: `https://dictionary.cambridge.org/grammar/british-grammar/present-simple-i-work` & `https://dictionary.cambridge.org/grammar/british-grammar/adverbs-and-adverb-phrases-position`
7. Topik 7: `https://dictionary.cambridge.org/grammar/british-grammar/present-continuous-i-am-working`, `https://dictionary.cambridge.org/grammar/british-grammar/at-on-and-in-time` *(termasuk pencatatan perbedaan British `at the weekend` vs American `on the weekend`)*, & `https://dictionary.cambridge.org/grammar/british-grammar/at-on-and-in-place`
8. Topik 8: `https://dictionary.cambridge.org/grammar/british-grammar/word-order-and-focus` & `https://dictionary.cambridge.org/grammar/british-grammar/conjunctions`

> **Laporan Keterbatasan Sumber:** Halaman British Council LearnEnglish (`/free-resources/grammar`, `/a1-a2`, `/b1-b2`) mengalami `TimeoutError` saat diakses dari lingkungan lokal, sehingga tidak dikutip sebagai sumber terverifikasi pada batch A1 ini dan sepenuhnya digantikan oleh URL spesifik Cambridge Dictionary di atas yang berhasil diverifikasi langsung.

---

## 4. Hasil Verifikasi

1. **Pengecekan Statis & Kompilasi**:
   - `go vet ./...` → exit code `0`.
   - `go build ./...` → exit code `0`.
2. **Eksekusi Seeder Run #1 (`go run ./cmd/seed`)** → exit code `0`:
   - `grammar_categories`: **`4`**
   - `grammar_topics`: **`8`**
   - `grammar_examples`: **`40`** (**`24 benar, 16 salah`**)
   - `grammar_common_mistakes`: **`16`**
   - `grammar_practice_questions`: **`24`**
   - `user_grammar_progress`: **`0`** *(tidak tersentuh)*
3. **Eksekusi Seeder Run #2 (`go run ./cmd/seed`)** → exit code `0`:
   - Seluruh hitungan tetap identik (**`4 / 8 / 40 (24 benar, 16 salah) / 16 / 24 / 0`**), membuktikan seeder bersifat **idempotent** tanpa duplikasi baris dan aman terhadap `user_grammar_progress`.

---

## 5. Cara Menjalankan Seeder Secara Lokal

Jika suatu saat Anda memperbarui teks penjelasan/contoh di `a1_part1.go` atau `a1_part2.go`, jalankan ulang seeder dengan perintah:

```powershell
cd c:\Apps\ielts-study\backend
go run ./cmd/seed
```

Pastikan `DATABASE_URL_UNPOOLED` (atau `DATABASE_URL`) tersedia di `.env.local` root atau `backend/.env`.

---

## 6. Bedah Kode 5 Menit (Alur Kode Seeder dengan Bahasa Sederhana + Istilah Teknis)

1. **`db.Transaction(...)` = Prinsip "Semua Masuk atau Batal Semua"**
   - Bayangkan Anda memindahkan 80 buku ke rak baru. Jika di buku ke-45 tiba-tiba internet putus, kita tidak mau raknya terisi setengah lalu berantakan.
   - **`Transaction`** membungkus seluruh proses simpan dalam satu paket: kalau semua 8 topik + 80 baris anak berhasil, baru di-`COMMIT` permanen; kalau ada 1 error saja, semuanya otomatis di-`ROLLBACK` (dibatalkan).

2. **`clause.OnConflict` (*Upsert* = *Update or Insert*) & *Idempotent***
   - Seeder biasa yang memakai `Create()` akan error atau menggandakan data jika dijalankan dua kali.
   - Kita memakai **`clause.OnConflict`**: *"Coba masukkan data. Kalau `slug` (untuk kategori/topik) atau pasangan `(topic_id, sort_order)` (untuk contoh/kesalahan/soal) ternyata sudah ada di database, jangan bikin baris baru—cukup `UPDATE` isinya!"*
   - Sifat inilah yang disebut **Idempotent**: mau dijalankan 1 kali, 2 kali, atau 10 kali, hasil akhirnya tetap rapi 8 topik tanpa duplikat.

3. **Lookup *Foreign Key* (`categoryIDBySlug` & `savedTopic.ID`)**
   - Sebelum menyimpan topik, seeder menyimpan 4 kategori dulu lalu membaca kembali `ID`-nya ke dalam `map[string]uint` (`categoryIDBySlug["tenses-time"] = 3`). Ini dilakukan karena ID otomatis (`SERIAL`) di PostgreSQL baru ketahuan setelah data disimpan, dan bisa berbeda antara laptop A dan database server.

4. **Proteksi *Zero-Value* `bool` (`map[string]any`)**
   - Di Golang, setiap tipe data punya nilai bawaan jika tidak diisi (*zero-value*): angka `0`, string `""`, dan boolean `false`. Karena kolom `is_correct` punya tag `default:true`, GORM mengira `false` itu "lupa diisi" jika kita mengirim struct. Mengirim **`map[string]any`** memastikan nilai `false` dikirim eksplisit ke PostgreSQL.
