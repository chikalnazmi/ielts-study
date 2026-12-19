# Rancangan Tahap 2: Grammar Learning Center (`English Reading & Writing Studio`)

Dokumen ini berisi hasil audit fondasi Tahap 1, audit faktual seluruh file PDF referensi di `/references`, pemetaan kurikulum grammar A1–B2 berbasis *Pattern Recognition & Chunking*, rancangan skema database PostgreSQL + GORM, rancangan REST API Gin, rancangan UI/UX Next.js, analisis risiko teknis, serta rencana implementasi bertahap.

> **Status Dokumen:** Tahap Perencanaan & Audit (belum ada `AutoMigrate`, seeder, atau perubahan kode aplikasi).

---

## 1. Hasil Audit Struktur Project yang Sudah Ada

Audit dilakukan terhadap seluruh file di workspace `c:\Apps\ielts-study` pada struktur `/backend`, `/frontend`, serta root workspace.

### 1.1 Struktur Folder & File

- **Root Workspace**:
  - `references/` (berisi 5 file PDF referensi; sebelumnya bernama `bahan/` pada awal inisialisasi dan kini sudah berada di `/references`).
  - `.gitignore`, `.neon`, `neon.ts`, `package.json`, `package-lock.json`, `.env.local` (dibuat oleh `neon init`).
- **Backend (`/backend`)** — pola *Clean/Layered Architecture* yang rapi dan mudah dipelajari pemula:
  - `config/config.go` (`Config`, `Load`) & `config/database.go` (`ConnectDB`)
  - `models/health.go` (`HealthResponse`, `DatabaseHealth`)
  - `services/health_service.go` (`HealthService`, `NewHealthService`, `CheckHealth`)
  - `handlers/health_handler.go` (`HealthHandler`, `NewHealthHandler`, `GetHealth`)
  - `routes/routes.go` (`SetupRouter`)
  - `main.go`, `go.mod` (`english-rw-backend`, Go `1.27.4`), `go.sum`, `.env.example`
- **Frontend (`/frontend`)** — Next.js `16.5.2` (App Router, TypeScript, Tailwind CSS v4):
  - `src/app/layout.tsx`, `src/app/globals.css`, `src/app/page.tsx`
  - `src/app/grammar/page.tsx`, `src/app/errors/page.tsx`, `src/app/vocab/page.tsx`
  - `src/components/AppShell.tsx`, `src/components/HealthStatusCard.tsx`, `src/components/ModulePlaceholder.tsx`
  - `next.config.ts`, `package.json`, `.env.local`, `.env.local.example`, `.gitignore`

### 1.2 Audit Koneksi PostgreSQL & Konfigurasi GORM

Pada `backend/config/database.go`:
- `ConnectDB(dsn string)` menggunakan `postgres.New(postgres.Config{DSN: dsn, PreferSimpleProtocol: true})`. Opsi `PreferSimpleProtocol: true` sangat tepat untuk koneksi aplikasi ke **Neon Pooled Connection (`-pooler`)** karena menonaktifkan *implicit prepared statements* yang sering bentrok di PgBouncer *transaction mode*.
- Pengaturan pool `*sql.DB` sudah sehat untuk aplikasi personal (`MaxIdleConns=2`, `MaxOpenConns=10`, `ConnMaxLifetime=30m`, `ConnMaxIdleTime=5m`), dan verifikasi awal memakai `sqlDB.PingContext` dengan timeout 5 detik.
- **Temuan 1 (Penting untuk Tahap 2):** Saat nanti menjalankan migrasi skema (`AutoMigrate` / `CREATE INDEX` / DDL) ke Neon, praktik terbaik Neon (`neon-postgres` skill) menyarankan memakai **direct (non-pooled) connection string** (`DATABASE_URL_UNPOOLED` yang sudah tersedia di root `.env.local`), sementara query runtime aplikasi tetap memakai `DATABASE_URL` (pooled).
- **Temuan 2:** `gorm.Open(dialector, &gorm.Config{})` belum mengatur level log GORM secara eksplisit dan `main.go` memakai `router.Run(...)` tanpa *graceful shutdown* (`sqlDB.Close()` saat `SIGINT`/`SIGTERM`). Belum menjadi bug di Tahap 1, tetapi perlu dirapikan seiring bertambahnya query database.

### 1.3 Audit Routing, Handler, Service, dan CORS

Pada `backend/routes/routes.go`:
- Alur *Dependency Injection* (`db` → `services.NewHealthService(db)` → `handlers.NewHealthHandler(service)` → `api.GET("/health", ...)`) sudah idiomatis, jelas, dan tanpa abstraksi berlebihan.
- CORS sudah memakai `github.com/gin-contrib/cors` dengan `AllowOrigins` dari `cfg.FrontendURL` (mendukung multi-origin dipisah koma, default `http://localhost:3000`) dan mengizinkan header `X-App-Pin` untuk autentikasi sederhana di masa depan.
- **Temuan 3:** Belum ada helper format response JSON standar (misalnya envelope `{"data": ..., "meta": ...}` atau `{"error": ...}`) serta error mapping terpusat. Jika tidak distandardisasi sebelum menambah 6+ endpoint baru di Tahap 2, bentuk JSON antar endpoint bisa tidak seragam.
- **Temuan 4:** `gin.Default()` secara bawaan memercayai semua proxy (`[GIN-debug] [WARNING] You trusted all proxies`). Untuk keamanan yang lebih baik saat deploy nanti, sebaiknya set `router.SetTrustedProxies(nil)` untuk lokal/di balik reverse proxy terkontrol.

### 1.4 Audit Environment Variable & Isolasi Secret

- `backend/config/config.go` memuat env berurutan: `[".env", ".env.local", "../.env", "../.env.local"]`. Karena `godotenv.Load()` tidak menimpa variabel yang sudah ada, `backend/.env` menjadi prioritas dan `../.env.local` (file milik Neon CLI di root) menjadi fallback otomatis.
- **Audit Isolasi Secret:**
  - `DATABASE_URL` dan `GEMINI_API_KEY` **hanya** dibaca dan digunakan di `/backend` (`backend/config/config.go`).
  - Hasil pencarian seluruh `frontend/src` memastikan hanya ada 1 referensi environment variable: `process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080"` pada `frontend/src/components/HealthStatusCard.tsx:27`. Tidak ada `DATABASE_URL`, `GEMINI_API_KEY`, atau secret apa pun di frontend.
- **Temuan 5:** `HealthStatusCard.tsx` saat ini mendefinisikan `API_BASE_URL` langsung di dalam komponen. Di Tahap 2, pemanggilan API sebaiknya dipusatkan di `frontend/src/lib/api.ts` agar konsisten untuk semua modul.

### 1.5 Audit `.gitignore` & Status Git

- **Root `.gitignore` (`c:\Apps\ielts-study\.gitignore`)**: Sudah mengabaikan `references/`, `bahan/`, `.env`, `.env.local`, `.env.*.local`, `.neon`, `node_modules/`, `.next/`, dan binary Go (`*.exe`, `backend/main`, `backend/server`, `backend/bin/`, `backend/tmp/`). PDF referensi dan file `.env.local` aman dari Git.
- **Temuan 6 (Penting):** Di `frontend/.gitignore` (bawaan `create-next-app`), terdapat aturan `.env*` **tanpa** pengecualian `!.env.local.example`. Dampaknya, ketika Git diinisialisasi nanti, file template `frontend/.env.local.example` akan ikut terabaikan dan tidak masuk ke GitHub. Solusinya: tambahkan `!.env*.example` atau `!.env.local.example` di `frontend/.gitignore` pada saat mulai Tahap 2A.
- **Temuan 7:** Repository Git (`.git`) belum diinisialisasi di root workspace (`git status` belum aktif). Sebaiknya lakukan `git init` dan verifikasi `git status` sebelum commit pertama agar aturan `.gitignore` teruji langsung.

### 1.6 Audit Konfigurasi Next.js 16

- `frontend/next.config.ts` mengaktifkan `cacheComponents: true` dan `partialPrefetching: true` (fitur Next.js 16).
- **Temuan 8:** Karena `cacheComponents: true` aktif, komponen Server Component yang melakukan fetch data dinamis (seperti progress belajar yang sering berubah) wajib ditangani dengan benar (menggunakan Client Component fetch, `Suspense`, atau `cacheLife`/`connection()`), agar Next.js tidak gagal build saat mendeteksi data dinamis tanpa boundary.

### 1.7 Ringkasan Temuan Audit

| No | Temuan | Dampak | Rekomendasi Perbaikan |
| :--- | :--- | :--- | :--- |
| 1 | `frontend/.gitignore` memakai `.env*` tanpa pengecualian | `frontend/.env.local.example` tidak akan ter-track di Git | Tambahkan `!.env.local.example` di `frontend/.gitignore` (Tahap 2A) |
| 2 | Belum ada pemisahan `DATABASE_URL` (pooled) vs `DATABASE_URL_UNPOOLED` (direct) untuk migrasi | `AutoMigrate`/DDL lewat PgBouncer pooler berisiko lambat atau terkendala lock/session | Tambahkan `DatabaseDirectURL` opsional di `config.go` khusus untuk runner migrasi |
| 3 | `cacheComponents: true` aktif di `next.config.ts` | Server Component yang membaca data user dinamis tanpa `Suspense` bisa error saat `next build` | Gunakan client fetch untuk data dinamis/interaktif atau bungkus `Suspense` dengan rapi |
| 4 | Belum ada helper response JSON standar di backend | Endpoint baru berisiko punya struktur error/data yang berbeda-beda | Buat `backend/utils/response.go` (sederhana) untuk envelope `data`/`error`/`meta` |
| 5 | `API_BASE_URL` masih hardcoded di `HealthStatusCard.tsx` | Duplikasi logika `fetch` & error parsing saat halaman Grammar/Vocab/Errors ditambah | Ekstrak `frontend/src/lib/api.ts` di Tahap 2 |
| 6 | `.git` belum diinisialisasi & `backend/config/database.go` belum punya graceful shutdown | Belum bisa mengecek diff Git; koneksi DB belum ditutup rapi saat server berhenti | Jalankan `git init` (user) dan tambahkan `defer sqlDB.Close()` / signal handler di `main.go` saat Tahap 2 |

---

## 2. Daftar Seluruh PDF Referensi di `/references`

Hasil pemeriksaan langsung terhadap seluruh file di `c:\Apps\ielts-study\references` menggunakan `PyMuPDF` (`fitz`) dan `pdftotext`:

| No | Nama File | Halaman | Penerbit / Penulis | Jenis Materi | Status CEFR Eksplisit |
| :--- | :--- | :---: | :--- | :--- | :--- |
| 1 | `A1 The_Oxford_3000_by_CEFR_level.pdf` | 12 | Oxford University Press | **Vocabulary** (3000 kata inti, British English, dikelompokkan per level CEFR) | **Ada**: A1 (hal. 1–3), A2 (hal. 4–6), B1 (hal. 7–9), B2 (hal. 10–12) |
| 2 | `A1-B2.pdf` | 11 | Oxford University Press | **Vocabulary** (*The Oxford 3000™ American English*, urut A–Z dengan label CEFR di tiap kata) | **Ada**: Label A1, A2, B1, B2 tertulis di samping setiap kata |
| 3 | `B2 The_Oxford_5000_by_CEFR_level.pdf` | 8 | Oxford University Press | **Vocabulary** (2000 kata tambahan tingkat lanjut di atas Oxford 3000) | **Ada**: B2 (hal. 1–2), C1 (hal. 3–8) |
| 4 | `B2-C1.pdf` | 8 | Oxford University Press | **Vocabulary** (*The Oxford 5000™*, urut A–Z dengan label CEFR di tiap kata) | **Ada**: Label B2 dan C1 tertulis di samping setiap kata |
| 5 | `Oxford-Guide-to-English-Grammar.pdf` | 453 | John Eastwood — Oxford University Press (1994, 7th impr. 2002, ISBN `0 19 431351 4`) | **Grammar** (40 Bab sistematis membahas bentuk tata bahasa, makna, pola kalimat, serta perbedaan spoken vs written English) | **Tidak ada** (`0` kemunculan label CEFR / A1–C1; buku ditujukan bagi pembelajar intermediate–advanced dan rujukan umum) |
| 6 | `The Book Of Complete English Grammar (Tata bahasa Inggris Lengkap).pdf` | 1092 | Dr. H. Pauzan, S.Pd, S.IPI, M.Hum, M.Pd. (PT Cipta Gadhing Artha, Juni 2021, ISBN `978-623-6518-68-7`) | **Grammar** (120 BAB pembahasan tata bahasa Inggris lengkap dengan terjemahan Bahasa Indonesia) | **Tidak ada** (`0` kemunculan label CEFR / A1 / A2 / B1 / B2 / C1 di seluruh 1092 halaman) |

### Analisis Perbandingan & Strategi Kolaborasi 2 Buku Grammar

Kini di `/references` tersedia **2 buku grammar** dengan karakter yang saling melengkapi:

| Aspek | `Oxford-Guide-to-English-Grammar.pdf` | `Complete English Grammar` (Pauzan, 2021) |
| :--- | :--- | :--- |
| **Kekuatan Utama** | Penjelasan **makna & pola kalimat** sangat presisi (*meaning-driven grammar*), contoh autentik natural British English, membedakan **written vs spoken register**, sangat kuat pada **Verb Phrase, Modal, Passive, Gerund/Infinitive/Participles, Noun Phrase, Clauses, & Information/Emphasis**. | Berbahasa Indonesia dengan terjemahan kalimat lengkap, sangat ramah untuk **jembatan konsep pemula A1** (misalnya *Kalimat Verbal vs Nominal*, *To Be*, *There is/are*), serta memiliki bab khusus **Punctuation (BAB 77)**, **Parallelism (BAB 87)**, dan **Prepositional Collocation (BAB 85)**. |
| **Kelemahan / Celah** | Berbahasa Inggris penuh & padat (ditujukan untuk *intermediate–advanced*), tidak membahas tanda baca (*punctuation*) secara khusus, dan terbit sebelum standar CEFR 2001. | Beberapa topik terpecah berulang (misal `-ing` tersebar di BAB 3, 43, 56), terkadang kurang menekankan nuansa akademik/register tertulis, dan tidak memiliki label CEFR. |
| **Peran dalam Kurikulum** | **Referensi Utama (Primary)** untuk topik **A2–B2**, khususnya struktur kalimat, tenses & aspek, modals, passive, gerund/infinitive/participle, klausa, dan penekanan informasi. | **Referensi Utama** untuk jembatan fondasi **A1** (*To Be*, *Verbal vs Nominal*, *Basic Quantifiers*) & topik **Punctuation / Parallelism**, serta **Referensi Pendamping** untuk contoh terjemahan Indonesia pada topik lainnya. |

> **Catatan Kejujuran Sumber & CEFR:** Kedua buku grammar di `/references` sama-sama memiliki **`0` label CEFR eksplisit**. Oleh karena itu, seluruh penempatan level A1–B2 pada topik grammar tetap ditandai **`[Estimasi CEFR]`**, sedangkan materi khusus kebutuhan ujian IELTS ditandai **`[Kurasi IELTS]`**.

---

## 3. Hasil Ekstraksi Daftar Isi & Topik Grammar (2 Buku Referensi)

### 3.1 Daftar Isi Lengkap `Oxford-Guide-to-English-Grammar.pdf` (40 Bab)

> Catatan nomor halaman: Nomor di bawah adalah **halaman cetak buku** (halaman isi `1–404`). Di file PDF, posisi halaman fisik berada sekitar **halaman buku + 7** (misal Bab 9 hal. `82` ada di PDF hal. `89`).

#### Sentence and Text
- **Ch. 1**: English grammar — *hal. 1*
- **Ch. 2**: The simple sentence — *hal. 6* (pola klausa dasar: S+V, S+V+O, linking verbs, transitive/intransitive)
- **Ch. 3**: Statements, questions, imperatives and exclamations — *hal. 15*
- **Ch. 4**: Questions and answers — *hal. 25*
- **Ch. 5**: Leaving out and replacing words — *hal. 42* (ellipsis & substitution untuk kohesi teks)
- **Ch. 6**: Information and emphasis — *hal. 52* (urutan informasi, cleft sentences, inversion, fronting)
- **Ch. 7**: Spoken English and written English — *hal. 64*

#### Verb Forms
- **Ch. 8**: The verb phrase — *hal. 75*
- **Ch. 9**: Verb tenses and aspects — *hal. 82* (§63–69: present simple/continuous, present perfect, past simple/continuous, present perfect continuous, past perfect)
- **Ch. 10**: The future — *hal. 95*
- **Ch. 11**: Be, have and do — *hal. 104*
- **Ch. 12**: Modal verbs — *hal. 113*
- **Ch. 13**: The passive — *hal. 130*

#### Infinitive, Gerund and Participles
- **Ch. 14**: The infinitive — *hal. 144*
- **Ch. 15**: The gerund — *hal. 159* (§128–133, termasuk **§132 Preposition + gerund**)
- **Ch. 16**: Participles — *hal. 167*

#### The Noun Phrase
- **Ch. 17**: Nouns and noun phrases — *hal. 175*
- **Ch. 18**: Agreement — *hal. 191*
- **Ch. 19**: The articles: a/an and the — *hal. 198*
- **Ch. 20**: Possessives and demonstratives — *hal. 213*
- **Ch. 21**: Quantifiers — *hal. 219*
- **Ch. 22**: Pronouns — *hal. 233*
- **Ch. 23**: Numbers and measurements — *hal. 245*

#### Adjectives, Adverbs and Prepositions
- **Ch. 24**: Adjectives — *hal. 251*
- **Ch. 25**: Adverbials — *hal. 260*
- **Ch. 26**: Comparison — *hal. 278*
- **Ch. 27**: Prepositions — *hal. 286*
- **Ch. 28**: Phrasal verbs and patterns with prepositions — *hal. 302*

#### Main Clauses and Sub Clauses
- **Ch. 29**: Sentences with more than one clause — *hal. 317*
- **Ch. 30**: And, or, but, so etc — *hal. 323*
- **Ch. 31**: Adverbial clauses — *hal. 327*
- **Ch. 32**: Conditional clauses — *hal. 333*
- **Ch. 33**: Noun clauses — *hal. 341*
- **Ch. 34**: Direct and indirect speech — *hal. 346*
- **Ch. 35**: Relative clauses — *hal. 356*

#### Word Forms & Appendix
- **Ch. 36**: Word-building — *hal. 367*
- **Ch. 37**: Word endings: pronunciation and spelling — *hal. 376*
- **Ch. 38**: Irregular noun plurals — *hal. 380*
- **Ch. 39**: Irregular verb forms — *hal. 382*
- **Ch. 40**: American English — *hal. 389*
- **Glossary & Index** — *hal. 397, 404*

---

### 3.2 Daftar Isi Lengkap `Complete English Grammar` (Pauzan, 2021 — 120 BAB)

Buku *The Book Of Complete English Grammar (Tata bahasa Inggris Lengkap)* memiliki **120 BAB** (Daftar Isi pada PDF halaman 4–9; isi materi dimulai halaman 10 hingga 1083). Tidak ada embedded PDF bookmark (`get_toc() == 0`), sehingga daftar isi diekstrak langsung dari halaman 4–9 dan diverifikasi silang dengan halaman isi (termasuk **BAB 83** yang judulnya kosong tercetak di daftar isi halaman 7, setelah dicek di halaman 646 ternyata berjudul **The Use of "It" (Penggunaan Kata "It")**).

Berikut daftar lengkap seluruh **120 BAB** beserta nomor halamannya, dikelompokkan per rumpun topik agar mudah dipetakan:

### A. Fondasi Kalimat, Jenis Kata, & Struktur Dasar
- **BAB 1**: Word, Phrase, Clause, and Sentence (Kata, Frase, Klausa, dan Kalimat) — *hal. 10*
- **BAB 2**: To Be (Ada, Adalah) — *hal. 37*
- **BAB 6**: Verbal and Nominal Sentences (Kalimat Verbal dan Nominal) — *hal. 133*
- **BAB 27**: There (Ada) — *hal. 376*
- **BAB 37**: Was, Were (Ada/Adalah) — *hal. 428*
- **BAB 80**: Syntax (Sintaksis) — *hal. 611*
- **BAB 83**: The Use of "It" (Penggunaan Kata "It") — *hal. 646* *(judul diverifikasi langsung dari halaman 646)*
- **BAB 89**: Imperative and Interrogative Sentences (Kalimat Bentuk Perintah dan Tanya) — *hal. 681*
- **BAB 100**: Word Order (Urutan Kata) — *hal. 750*
- **BAB 102**: Positive, Negative, and Interrogative Sentences (Kalimat Positif, Negatif, dan Interogatif) — *hal. 760*
- **BAB 103**: Expletive (Kata Pengisi) — *hal. 767*
- **BAB 105**: Verb and Direct/Indirect Objects (Kata Kerja dan Obyek Langsung / Tak Langsung) — *hal. 773*
- **BAB 107**: Types of Sentences (Jenis-jenis Kalimat) — *hal. 781*

### B. Part of Speech (Kelas Kata Inti)
- **BAB 113**: Noun (Kata Benda) — *hal. 798*
- **BAB 13**: Foreign Plural Nouns (Kata Benda Jamak Asing) — *hal. 277*
- **BAB 110**: The Use of Noun-Noun Joined Together (Kata Benda digabung Bersama) — *hal. 787*
- **BAB 114**: Pronoun (Kata Ganti) — *hal. 850*
- **BAB 33**: Object Form of Personal Pronoun (Bentuk Obyek Kata Ganti Orang) — *hal. 403*
- **BAB 35**: Possessive Pronoun (Kata Ganti Posesif) — *hal. 415*
- **BAB 49**: Other, Others, Each Other, One Another, etc. — *hal. 478*
- **BAB 68**: Using One as Substitute for a Noun — *hal. 543*
- **BAB 109**: The Use of the One and the Ones — *hal. 786*
- **BAB 115**: Adjective (Kata Sifat) — *hal. 876*
- **BAB 16**: The Two Uses of Adjectives (Dua Cara Pemakaian Kata Sifat) — *hal. 294*
- **BAB 17**: Substitutes for Adjectives (Pengganti Kata Sifat) — *hal. 297*
- **BAB 20**: The Degrees of Comparison (Tingkat Perbandingan) — *hal. 314*
- **BAB 21**: Adjectives used as Nouns (Kata Sifat sebagai Kata Benda) — *hal. 332*
- **BAB 34**: Descriptive Adjective (Kata Sifat Deskriptif) — *hal. 408*
- **BAB 70**: Using Adjective and Noun to Modify Noun — *hal. 548*
- **BAB 112**: Adjective Phrase (Frase Kata Sifat) — *hal. 795*
- **BAB 116**: Adverb (Kata Keterangan) — *hal. 923*
- **BAB 67**: Adverb of Manner (Kata Keterangan Cara) — *hal. 541*
- **BAB 69**: Single-Word Adverbs of Frequency — *hal. 545*
- **BAB 81**: Relation Adjective with Adverb — *hal. 634*
- **BAB 117**: Verb (Kata Kerja) — *hal. 963*
- **BAB 24**: The Conjugation of Verbs: Regular and Irregular Verbs — *hal. 360*
- **BAB 98**: Confused Verbs (Kata Kerja yang Membingungkan) — *hal. 741*
- **BAB 118**: Preposition (Kata Depan) — *hal. 1023*
- **BAB 119**: Conjunction (Kata Penghubung) — *hal. 1065*
- **BAB 120**: Interjection (Kata Seru) — *hal. 1078*

### C. Determiners, Articles, Quantifiers, & Numerals
- **BAB 5**: Article (Kata Sandang: *a, an, the*) — *hal. 84*
- **BAB 111**: Determiners (Kata Penjelas/Penentu) — *hal. 790*
- **BAB 14**: Many, Much, and a Lot of (Banyak) — *hal. 283*
- **BAB 15**: Few and a Few, Little and a Little — *hal. 290*
- **BAB 18**: Numerals (Bilangan-bilangan) — *hal. 300*
- **BAB 19**: Some and Any — *hal. 309*
- **BAB 22**: Every, Each, One/Ones, All, Both, None, Else, etc. — *hal. 342*
- **BAB 26**: This/These, That/Those (Ini, Itu) — *hal. 371*
- **BAB 29**: How Many, How Much (Berapa Banyak) — *hal. 383*
- **BAB 32**: Prepositional Phrase without Article — *hal. 401*

### D. Tenses & Kesesuaian Waktu
- **BAB 7**: Tenses (Bentuk-Bentuk Waktu) — *hal. 145–226*, mencakup 16 tenses:
  - *Present*: Simple Present (hal. 146), Present Continuous (hal. 153), Present Perfect (hal. 162), Present Perfect Continuous (hal. 168)
  - *Past*: Simple Past (hal. 171), Past Continuous (hal. 175), Past Perfect (hal. 179), Past Perfect Continuous (hal. 183)
  - *Future*: Simple Future (hal. 186), Future Continuous (hal. 191), Future Perfect (hal. 194), Future Perfect Continuous (hal. 197)
  - *Past Future*: Simple Past Future (hal. 200), Past Future Continuous (hal. 202), Past Future Perfect, Past Future Perfect Continuous (hal. 206), plus tabel ringkasan (hal. 209–226)
- **BAB 36**: It + Adverb of Definite Time in Sentences — *hal. 418*
- **BAB 79**: Sequences of Tense (Urutan Bentuk Kata Kerja menurut Waktu) — *hal. 608*
- **BAB 104**: To Be + Going to (Future Tense) — *hal. 771*

### E. Modals, Auxiliaries, & Preference
- **BAB 23**: Shall, Should, Will, Would, Do, Did, Can, Could, etc. — *hal. 351*
- **BAB 31**: Want to, Like to, Have to + Verb 1 vs + Noun — *hal. 397*
- **BAB 44**: The Auxiliary Verbs "Used to and Be Used to" — *hal. 459*
- **BAB 45**: Command, Request, and Offering — *hal. 463*
- **BAB 51**: Must Have, Might Have, Should Have, Could Have, etc. (Past Modals) — *hal. 487*
- **BAB 86**: Preference (Preferensi/Pilihan) — *hal. 664*

### F. Gerund, Infinitive, & Participle
- **BAB 3**: Gerunds (Kata Kerja sebagai Kata Benda) — *hal. 54*
- **BAB 43**: Verb + Verb in the Ing Form — *hal. 457*
- **BAB 54**: The Use of To + a Verb (Infinitive) — *hal. 499*
- **BAB 55**: Past Participles as Modifiers — *hal. 501*
- **BAB 56**: Verb Expression in Ing Form as Noun Phrases and Subordinate Clauses — *hal. 503*
- **BAB 57**: The Use of To + a Verb with WH-Expression — *hal. 506*
- **BAB 63**: Noun, Adjective, Noun (Ing Form) Used as Complement after Direct Object — *hal. 529*
- **BAB 72**: The Participles (Partisip) — *hal. 554*
- **BAB 101**: Present and Past Participle Forms (Active & Passive Participle) — *hal. 754*

### G. Clauses, Complex Sentences, Connectors, & Reduction
- **BAB 28**: Or, And, But (Atau, Dan, Tetapi) — *hal. 379*
- **BAB 40**: Why, Because — *hal. 449*
- **BAB 41**: Coordinate and Subordinate Clauses — *hal. 453*
- **BAB 48**: Both...and, Either...or, Neither...nor — *hal. 475*
- **BAB 50**: Because of, in Spite of, and Regardless of — *hal. 485*
- **BAB 53**: Adverbials of Purpose and Adverbial Expressions — *hal. 496*
- **BAB 58**: Embedded Statements and WH-Clauses — *hal. 508*
- **BAB 59**: Relative Clauses (Klausa Relatif) — *hal. 516*
- **BAB 60**: For, During, When, While, etc. — *hal. 522*
- **BAB 62**: Statement of "So That" and "Such That" — *hal. 527*
- **BAB 76**: Synthesis of Sentences (Penggabungan Kalimat) — *hal. 576*
- **BAB 90**: Noun, Adjective, and Adverb Clauses — *hal. 690*
- **BAB 91**: Shorted Forms of Adjective/Adverbial Clauses & Object Complement — *hal. 700*
- **BAB 106**: Statement Connected with "And...Too, and...Either, and But..." — *hal. 777*

### H. Agreement, Voice, Conditionals, Inversion, & Special Constructions
- **BAB 4**: Tag Questions — *hal. 71*
- **BAB 8**: Direct and Indirect Speech — *hal. 227*
- **BAB 9**: Active and Passive Voices (Bentuk Aktif dan Pasif) — *hal. 244*
- **BAB 10**: Elliptical Construction — *hal. 265*
- **BAB 11**: Subjunctive - 1 — *hal. 270*
- **BAB 65**: Wish Sentences in the Past — *hal. 535*
- **BAB 73**: Subject-Verb Agreement — *hal. 560*
- **BAB 74**: Conditional Sentences — *hal. 567*
- **BAB 75**: Transformation of Sentences — *hal. 571*
- **BAB 84**: Causative (Kausatif) — *hal. 648*
- **BAB 87**: Parallelism (Kesejajaran) — *hal. 669*
- **BAB 88**: Cleft Sentences and Inversion — *hal. 675*
- **BAB 108**: Subjunctive - 2 — *hal. 784*

### I. Prepositional Phrases, Collocation, Phrasal Verbs, & Phrase Modifiers
- **BAB 42**: Verb + Adjective — *hal. 455*
- **BAB 46**: Prepositional Phrases — *hal. 466*
- **BAB 52**: Preposition and Particle in Sentences — *hal. 493*
- **BAB 61**: Adjective with Preposition Combination — *hal. 525*
- **BAB 66**: Noun Phrase + Modifier — *hal. 539*
- **BAB 78**: Phrasal Verbs and Idioms — *hal. 592*
- **BAB 85**: Prepositional Collocation — *hal. 651*
- **BAB 93**: Noun and Verb Phrases — *hal. 710*

### J. Questions, Mechanics, Word Formation, Register, & Lainnya
- **BAB 12**: Contractions (Singkatan) — *hal. 274*
- **BAB 25**: What Colour — *hal. 368*
- **BAB 30**: Mathematical Term — *hal. 385*
- **BAB 38**: Miscellaneous Words and Phrases Used in Sentences — *hal. 431*
- **BAB 39**: How — *hal. 443*
- **BAB 47**: Capital Letters — *hal. 472*
- **BAB 64**: Summary Statements — *hal. 533*
- **BAB 71**: Moods (Modus) — *hal. 550*
- **BAB 77**: Punctuation (Tanda Baca) — *hal. 581*
- **BAB 82**: Question Words — *hal. 641*
- **BAB 92**: Derivation and Modifiers — *hal. 706*
- **BAB 94**: Formal and Informal Register — *hal. 716*
- **BAB 95**: Affix: Prefix and Suffix — *hal. 719*
- **BAB 96**: Dividing Words: Syllables and Morphemes — *hal. 729*
- **BAB 97**: The Difference between American English and British English — *hal. 733*
- **BAB 99**: Idioms and Slangs — *hal. 743*

> **Catatan tentang Daftar Isi Pauzan (2021):** Beberapa BAB membahas topik yang beririsan (misalnya `BAB 3` dan `BAB 43` sama-sama membahas bentuk `-ing`; `BAB 59` dan `BAB 90` sama-sama mencakup *Adjective/Relative Clause*; `BAB 5` dan `BAB 111` membahas *Article/Determiner*). Dalam kurikulum aplikasi, BAB-BAB yang beririsan ini dikonsolidasikan menjadi unit belajar yang ringkas dan padat agar tidak membingungkan.

---

## 4. Pemetaan Materi Grammar Berdasarkan Level A1–B2

Kurikulum Tahap 2 dipetakan menjadi **34 topik inti** yang fokus pada kebutuhan **Reading & Writing** dengan mengolaborasikan kedua buku secara selektif (memilih penjelasan terkuat di tiap topik):
- **`[Estimasi CEFR]`**: Level A1–B2 adalah estimasi pedagogis karena kedua buku grammar tidak mencantumkan label CEFR.
- **`[Kurasi IELTS]`**: Topik tambahan yang dikurasi khusus untuk akurasi IELTS Reading & Writing.

### Level A1 — Fondasi Kalimat Sederhana (8 Topik)

| Urutan | Topik | Kategori | Referensi Utama (Dipilih) | Referensi Pendamping | Penanda |
| :---: | :--- | :--- | :--- | :--- | :--- |
| 1 | Word, Phrase, Clause & Parts of Speech | Sentence Structure | **Pauzan (2021)** — BAB 1 (hal. 10–36) *(lebih mudah untuk pengenalan dasar berbahasa Indonesia)* | Oxford Guide — Ch. 1–2 (hal. 1–14) | `[Estimasi CEFR]` |
| 2 | Kalimat Nominal (`To Be`: *am/is/are*, *was/were*) & `There is/are` | Sentence Structure | **Pauzan (2021)** — BAB 2 (hal. 37), BAB 6 (hal. 133), BAB 27 (hal. 376) *(konsep nominal vs verbal sangat membantu penutur Indonesia)* | Oxford Guide — Ch. 2 (§9, hal. 6), Ch. 11 (hal. 104) | `[Estimasi CEFR]` |
| 3 | Kata Benda, Plural, & Pronouns (Subjek, Objek, Posesif) | Nouns & Determiners | **Oxford Guide** — Ch. 17 (hal. 175), Ch. 20 (hal. 213), Ch. 22 (hal. 233) | Pauzan (2021) — BAB 33, 35, 113–114 | `[Estimasi CEFR]` |
| 4 | Articles (`a`, `an`, `the`, Zero Article) & Demonstratives | Nouns & Determiners | **Oxford Guide** — Ch. 19 (hal. 198), Ch. 20 (hal. 213) *(aturan definiteness & generic noun lebih akurat)* | Pauzan (2021) — BAB 5 (hal. 84), BAB 26 (hal. 371) | `[Estimasi CEFR]` |
| 5 | Basic Quantifiers (*many, much, a lot of, some, any*) | Nouns & Determiners | **Oxford Guide** — Ch. 21 (hal. 219) | Pauzan (2021) — BAB 14 (hal. 283), BAB 19 (hal. 309) | `[Estimasi CEFR]` |
| 6 | Simple Present & Adverbs of Frequency (Fakta & Kebiasaan) | Tenses & Time | **Oxford Guide** — Ch. 9 (§64, hal. 82), Ch. 25 (hal. 260) | Pauzan (2021) — BAB 7 (hal. 146), BAB 69 (hal. 545) | `[Estimasi CEFR]` |
| 7 | Present Continuous & Basic Prepositions of Time/Place | Tenses & Time | **Oxford Guide** — Ch. 9 (§64, hal. 82), Ch. 27 (hal. 286) | Pauzan (2021) — BAB 7 (hal. 153), BAB 118 (hal. 1023) | `[Estimasi CEFR]` |
| 8 | Basic Sentence Word Order & Conjunctions (*and, but, or, because*) | Clauses & Connectors | **Oxford Guide** — Ch. 2 (hal. 6), Ch. 30 (hal. 323) | Pauzan (2021) — BAB 28 (hal. 379), BAB 100 (hal. 750) | `[Estimasi CEFR]` |

### Level A2 — Pengembangan Waktu, Perbandingan, & Kalimat Dasar (8 Topik)

| Urutan | Topik | Kategori | Referensi Utama (Dipilih) | Referensi Pendamping | Penanda |
| :---: | :--- | :--- | :--- | :--- | :--- |
| 9 | Simple Past (Regular/Irregular Verbs) & Past Continuous | Tenses & Time | **Oxford Guide** — Ch. 9 (§65–66, hal. 82), Ch. 39 (hal. 382) | Pauzan (2021) — BAB 7 (hal. 171, 175), BAB 24 (hal. 360) | `[Estimasi CEFR]` |
| 10 | Future Expressions (*will* vs *be going to*) | Tenses & Time | **Oxford Guide** — Ch. 10 (hal. 95) *(pembedaan niat, prediksi, & jadwal sangat tajam)* | Pauzan (2021) — BAB 7 (hal. 186), BAB 104 (hal. 771) | `[Estimasi CEFR]` |
| 11 | Present Perfect (Pengalaman, Perubahan, & Dampak Kini) | Tenses & Time | **Oxford Guide** — Ch. 9 (§65, hal. 82) | Pauzan (2021) — BAB 7 (hal. 162), BAB 60 (hal. 522) | `[Estimasi CEFR]` |
| 12 | Modals Dasar (*can, could, should, must, have to*) | Modals & Verb Patterns | **Oxford Guide** — Ch. 12 (hal. 113) *(membedakan ability, obligation, & certainty)* | Pauzan (2021) — BAB 23 (hal. 351), BAB 31 (hal. 397) | `[Estimasi CEFR]` |
| 13 | Adjectives, Adverbs of Manner, & Degrees of Comparison | Modifiers & Comparison | **Oxford Guide** — Ch. 24–26 (hal. 251–285) | Pauzan (2021) — BAB 20 (hal. 314), BAB 67 (hal. 541) | `[Estimasi CEFR]` |
| 14 | Quantifiers Lanjutan (*few/a few, little/a little, each, every, both, all*) | Nouns & Determiners | **Oxford Guide** — Ch. 21 (hal. 219) | Pauzan (2021) — BAB 15 (hal. 290), BAB 22 (hal. 342) | `[Estimasi CEFR]` |
| 15 | Subject-Verb Agreement Inti (Subjek Tunggal vs Jamak & Frasa Preposisi) | Agreement & Mechanics | **Oxford Guide** — Ch. 18 (hal. 191) | Pauzan (2021) — BAB 73 (hal. 560) | `[Estimasi CEFR]` |
| 16 | Punctuation Essentials & Menghindari Comma Splice / Fragment | Agreement & Mechanics | **Pauzan (2021)** — BAB 77 (hal. 581) *(Oxford Guide tidak memiliki bab khusus tanda baca)* | Suplemen akademik `[Kurasi IELTS]` | `[Estimasi CEFR]` + `[Kurasi IELTS]` |

### Level B1 — Klausa, Kalimat Pasif, Gerund/Infinitive, & Kalimat Kompleks (10 Topik)

| Urutan | Topik | Kategori | Referensi Utama (Dipilih) | Referensi Pendamping | Penanda |
| :---: | :--- | :--- | :--- | :--- | :--- |
| 17 | Present Perfect Continuous vs Past Perfect | Tenses & Time | **Oxford Guide** — Ch. 9 (§67–68, hal. 82) | Pauzan (2021) — BAB 7 (hal. 168, 179), BAB 79 (hal. 608) | `[Estimasi CEFR]` |
| 18 | Gerund & Preposition + V-ing (Verb sebagai Noun/Objek Preposisi) | Modals & Verb Patterns | **Oxford Guide** — Ch. 15 (§128–133, hal. 159), Ch. 28 (hal. 302) | Pauzan (2021) — BAB 3 (hal. 54), BAB 43 (hal. 457) | `[Estimasi CEFR]` |
| 19 | Infinitive (`to + V1`) & Perbedaan Verb + Gerund vs Verb + Infinitive | Modals & Verb Patterns | **Oxford Guide** — Ch. 14–15 (hal. 144–166) *(penjelasan beda makna sangat jelas)* | Pauzan (2021) — BAB 54 (hal. 499), BAB 98 (hal. 741) | `[Estimasi CEFR]` |
| 20 | Passive Voice (Kalimat Aktif vs Pasif untuk Proses & Fakta Akademik) | Voice & Conditionals | **Oxford Guide** — Ch. 13 (hal. 130) | Pauzan (2021) — BAB 9 (hal. 244) | `[Estimasi CEFR]` |
| 21 | Relative Clauses (*who, which, that, whose, where* — Defining vs Non-defining) | Clauses & Connectors | **Oxford Guide** — Ch. 35 (hal. 356) | Pauzan (2021) — BAB 59 (hal. 516), BAB 90 (hal. 690) | `[Estimasi CEFR]` |
| 22 | Adverbial Clauses (*although, while, because of, in spite of, so that*) | Clauses & Connectors | **Oxford Guide** — Ch. 31 (hal. 327) | Pauzan (2021) — BAB 50 (hal. 485), BAB 62 (hal. 527) | `[Estimasi CEFR]` |
| 23 | Conditional Sentences Type 0, 1, & 2 | Voice & Conditionals | **Oxford Guide** — Ch. 32 (hal. 333) | Pauzan (2021) — BAB 74 (hal. 567) | `[Estimasi CEFR]` |
| 24 | Reported Speech (Direct vs Indirect Statements untuk Paraphrasing) | Clauses & Connectors | **Oxford Guide** — Ch. 34 (hal. 346) | Pauzan (2021) — BAB 8 (hal. 227) | `[Estimasi CEFR]` |
| 25 | Parallelism (Kesejajaran Struktur dalam Daftar & Perbandingan) | Agreement & Mechanics | **Pauzan (2021)** — BAB 87 (hal. 669), BAB 48 (hal. 475) *(dibahas sebagai topik tersendiri)* | Oxford Guide — Ch. 30 (hal. 323) | `[Estimasi CEFR]` |
| 26 | Used to vs Be Used to & Prepositional Collocations | Modals & Verb Patterns | **Oxford Guide** — Ch. 28 (hal. 302), Ch. 12 (hal. 113) | Pauzan (2021) — BAB 44 (hal. 459), BAB 61 (hal. 525), BAB 85 (hal. 651) | `[Estimasi CEFR]` |

### Level B2 — Presisi Akademik, Reduksi Klausa, & Struktur IELTS Reading/Writing (8 Topik)

| Urutan | Topik | Kategori | Referensi Utama (Dipilih) | Referensi Pendamping | Penanda |
| :---: | :--- | :--- | :--- | :--- | :--- |
| 27 | Noun Clauses & Embedded WH-Clauses (*What the graph shows is...*) | Clauses & Connectors | **Oxford Guide** — Ch. 33 (hal. 341) | Pauzan (2021) — BAB 58 (hal. 508), BAB 90 (hal. 690) | `[Estimasi CEFR]` |
| 28 | Participle Clauses & Reduced Relative/Adverbial Clauses | Clauses & Connectors | **Oxford Guide** — Ch. 16 (hal. 167), Ch. 35 (hal. 356) *(kunci meringkas klausa panjang)* | Pauzan (2021) — BAB 72 (hal. 554), BAB 91 (hal. 700), BAB 101 (hal. 754) | `[Estimasi CEFR]` |
| 29 | Conditional Type 3, Mixed Conditionals, & Past Modals (*must/might/should have*) | Voice & Conditionals | **Oxford Guide** — Ch. 12 (hal. 113), Ch. 32 (hal. 333) | Pauzan (2021) — BAB 51 (hal. 487), BAB 65 (hal. 535) | `[Estimasi CEFR]` |
| 30 | Cleft Sentences, Expletive *It/There*, & Inversion untuk Penekanan | Academic & IELTS | **Oxford Guide** — Ch. 6 (hal. 52: *Information & emphasis*) | Pauzan (2021) — BAB 83 (hal. 646), BAB 88 (hal. 675), BAB 103 (hal. 767) | `[Estimasi CEFR]` |
| 31 | Complex Noun Phrases & Noun-Noun Modifiers (Kunci Membaca Teks Akademik) | Academic & IELTS | **Oxford Guide** — Ch. 17 (hal. 175), Ch. 5 (hal. 42) | Pauzan (2021) — BAB 66 (hal. 539), BAB 110 (hal. 787), BAB 112 (hal. 795) | `[Estimasi CEFR]` |
| 32 | Cohesive Devices & Linking Logic (*However, Nevertheless, Consequently, Whereas*) | Academic & IELTS | Kurasi khusus IELTS Writing & Reading | Oxford Guide — Ch. 7 (hal. 64: *Written English*) | `[Kurasi IELTS]` |
| 33 | Hedging, Modality, & Academic Register (*tend to, appear to, is likely to*) | Academic & IELTS | **Oxford Guide** — Ch. 7 (hal. 64), Ch. 12 (hal. 113) + kurasi IELTS | Pauzan (2021) — BAB 94 (hal. 716) | `[Estimasi CEFR]` + `[Kurasi IELTS]` |
| 34 | Data & Trend Comparison Structures (untuk IELTS Writing Task 1) | Academic & IELTS | Kurasi khusus IELTS Writing Task 1 (perbandingan angka, proporsi, dan tren) | Oxford Guide — Ch. 23 (hal. 245), Ch. 26 (hal. 278) | `[Kurasi IELTS]` |

---

### Pendekatan Pattern Recognition & Chunking (Standar Isi 15 Bagian per Topik)

Setiap topik tidak ditulis sebagai hafalan rumus kering, melainkan menggunakan **15 blok belajar terstruktur** dengan metode *Pattern Recognition* (mengenali pola visual dalam teks) dan *Chunking* (memecah kalimat panjang menjadi blok makna).

**Contoh Implementasi pada Topik 18 — `Preposition + V-ing (Gerund)`:**

1. **Judul Materi**: Gerund Setelah Preposisi (`Preposition + V-ing`)
2. **Level CEFR**: `B1` (`[Estimasi CEFR]`)
3. **Sumber Referensi**: **Utama:** *Oxford Guide to English Grammar* — Ch. 15 (§132 *Preposition + gerund*, hal. 159) & Ch. 28 (hal. 302) | **Pendamping:** *Complete English Grammar* (Pauzan, 2021) — BAB 3 (hal. 54) & BAB 118 (hal. 1023)
4. **Penjelasan Sederhana**: Topik ini membahas mengapa setiap kata kerja yang muncul langsung setelah kata depan (*preposition*) harus berubah bentuk menjadi `V-ing` (*gerund*), bukan kata kerja dasar (`V1`) atau `to + V1`.
5. **Fungsi & Logika Pola**:
   - **Apa itu preposition?** Kata penghubung posisi, waktu, cara, atau relasi seperti `in, on, at, for, by, without, before, after, about, of, instead of, despite`.
   - **Mengapa harus V-ing?** Secara aturan tata bahasa, preposisi **selalu wajib diikuti kata benda (noun/noun phrase)** sebagai *object of preposition* (contoh: *before **dinner***, *without **help***). Jika kita ingin memasukkan aktivitas/kata kerja setelah preposisi, kata kerja tersebut harus "dibendakan" menjadi `V-ing` (*before **eating***, *without **asking***).
6. **Core Pattern (Pola Inti)**:
   `[Preposition] + [V-ing / Gerund Phrase]` — Perlakukan `[Preposition + V-ing ...]` sebagai satu **chunk** keterangan!
7. **Cara Mengenali di Kalimat (*Pattern Recognition*)**:
   - Saat membaca kalimat panjang, tandai kata preposisi (`by`, `through`, `for`, `instead of`, `despite`).
   - Cek kata tepat setelahnya: jika berupa aktivitas, bentuknya hampir pasti `V-ing` (atau `being + V3` untuk makna pasif).
8. **Contoh Kalimat Benar + Terjemahan**:
   - *Students can improve their vocabulary **by reading** academic articles daily.* (Siswa dapat meningkatkan kosakata mereka dengan membaca artikel akademik setiap hari.)
   - *Many people prefer working remotely **instead of commuting** for hours.* (Banyak orang lebih memilih bekerja jarak jauh daripada bepergian pulang-pergi selama berjam-jam.)
9. **Contoh Kalimat Salah + Alasan Kesalahan**:
   - Salah: *Thank you for **help** me yesterday.* / *Thank you for **to help** me.*
   - Alasan: `for` adalah preposisi sehingga tidak boleh diikuti verb dasar (`help`) atau `to + V1` (`to help`). Harus diubah menjadi `helping`.
10. **Perbedaan dengan Pola Mirip (*Confusable Pattern*)**:
    - Hati-hati dengan kata `to`! `to` bisa menjadi penanda infinitive (`want to go`), tetapi pada frasa tertentu seperti `look forward to`, `be used to`, `object to`, dan `be committed to`, `to` berfungsi sebagai **preposisi**, sehingga diikuti `V-ing` (*I look forward to **hearing** from you*).
11. **Common Mistakes**: Menggunakan `to + V1` setelah `before/after/for/without`, serta tertipu `look forward to + V1`.
12. **Penerapan di IELTS Reading**: Membantu memecah kalimat panjang dengan *chunking* frasa preposisi di awal kalimat (misalnya *"By analyzing historical climate data, researchers found..."* → chunk sebab/cara dipisahkan dari klausa utama).
13. **Penerapan di IELTS Writing**: Sangat efektif untuk membuat kalimat Task 2 lebih bervariasi dan ringkas tanpa terlalu banyak kata `that/which` (misalnya mengganti *"If governments invest..."* dengan *"By investing in public transport, governments can..."*).
14. **Mini Practice**: 2–3 soal pilihan ganda / *error spotting* singkat.
15. **Pembahasan Jawaban**: Penjelasan alasan tiap opsi benar/salah dengan mengacu pada *chunk* polanya.

---

## 5. Rekomendasi Urutan Pembelajaran (Learning Sequence)

Urutan belajar tidak mengikuti nomor BAB buku Pauzan (yang melompat dari *To Be* di BAB 2 langsung ke *Gerund* di BAB 3 lalu kembali ke *Article* di BAB 5), melainkan disusun berdasarkan **ketergantungan konsep (dependency order)**:

1. **Fase 1 — Blok Bangunan Kalimat (A1, Topik 1–8)**: Pahami dulu jenis kata, struktur `Subject + Verb`, kalimat nominal vs verbal, kata benda/article, serta *Simple Present* & *Present Continuous* agar bisa membentuk kalimat utuh tanpa terbalik.
2. **Fase 2 — Dimensi Waktu & Akurasi Dasar (A2, Topik 9–16)**: Kuasai *Past*, *Future*, *Present Perfect*, *Modals* dasar, perbandingan (*Comparative/Superlative*), lalu kunci akurasi menulis dasar lewat *Subject-Verb Agreement* dan tanda baca (*Punctuation & Avoiding Comma Splices*).
3. **Fase 3 — Memperkaya Bentuk Kalimat (B1, Topik 17–26)**: Setelah kalimat tunggal kuat, barulah masuk ke *Gerund vs Infinitive*, *Passive Voice* (penting untuk proses & data), *Relative Clauses*, *Adverbial Clauses*, *Conditionals*, *Reported Speech*, dan *Parallelism*.
4. **Fase 4 — Kalimat Akademik & IELTS Reading/Writing (B2, Topik 27–34)**: Menguasai struktur bacaan padat (*Complex Noun Phrases*, *Participle/Reduced Clauses*, *Noun Clauses*) dan teknik menulis akademik (*Cohesive Devices*, *Hedging*, *Cleft/Inversion*, *Task 1 Data Comparisons*).

```mermaid
flowchart TD
    A1["A1 Fondasi: Parts of Speech, To Be, Nominal vs Verbal"] --> A1B["A1 Kalimat Inti: Articles, Pronouns, Simple Present & Continuous"]
    A1B --> A2A["A2 Waktu & Aksi: Simple Past, Future, Present Perfect, Modals"]
    A2A --> A2B["A2 Akurasi Menulis: Comparison, S-V Agreement, Punctuation"]
    A2B --> B1A["B1 Pola Verba & Voice: Gerund vs Infinitive, Passive Voice"]
    A2B --> B1B["B1 Penggabungan Klausa: Relative & Adverbial Clauses, Parallelism"]
    B1A --> B2A["B2 Presisi Akademik: Reduced Clauses, Noun Clauses, Past Modals"]
    B1B --> B2A
    B2A --> B2B["B2 Fokus IELTS R&W: Complex Noun Phrases, Cohesive Devices, Hedging, Task 1 Comparison"]
```

---

## 6. Rancangan Struktur Database (PostgreSQL + GORM)

### Mengapa Tabel Relasional (Bukan 1 Kolom JSON Besar)?

Secara teknis, kita bisa saja menyimpan satu topik dalam 1 kolom `JSONB`, **tetapi** untuk aplikasi belajar ini kita memilih **desain relasional 6 tabel** karena:
1. **Filter & Query Cepat**: Filter berdasarkan `cefr_level`, `category_id`, `source_type`, serta pencarian teks lebih mudah diindeks di kolom PostgreSQL biasa.
2. **Pembaruan Materi & Progress Terpisah**: Data `user_grammar_progress` disimpan di tabel terpisah sehingga ketika seeder dijalankan ulang (*re-seed*) untuk memperbarui penjelasan materi, **progress belajar Anda tidak terhapus**.
3. **Skalabilitas**: Menambah contoh kalimat, kesalahan umum, atau soal latihan baru cukup menambah baris data tanpa menulis ulang satu blok JSON raksasa.

*(Satu-satunya JSONB yang wajar dipakai adalah `options_json` di tabel soal latihan karena pilihan Ganda A/B/C/D selalu dibaca utuh bersama soalnya).*

### Diagram Relasi Tabel

```mermaid
erDiagram
    grammar_categories ||--o{ grammar_topics : "memiliki"
    grammar_topics ||--o{ grammar_examples : "memiliki"
    grammar_topics ||--o{ grammar_common_mistakes : "memiliki"
    grammar_topics ||--o{ grammar_practice_questions : "memiliki"
    grammar_topics ||--o| user_grammar_progress : "dilacak_oleh"

    grammar_categories {
        uint id PK
        string slug UK
        string name
        string description
        int sort_order
    }

    grammar_topics {
        uint id PK
        uint category_id FK
        string slug UK
        string title
        string cefr_level
        bool cefr_is_estimated
        string source_type
        string source_book
        string source_unit
        string source_pages
        string secondary_source_book
        string secondary_source_unit
        string secondary_source_pages
        int learning_order
        text simple_explanation
        text usage_function
        text core_pattern
        text recognition_guide
        text confusable_comparison
        text ielts_reading_tip
        text ielts_writing_tip
        bool is_published
    }

    grammar_examples {
        uint id PK
        uint topic_id FK
        bool is_correct
        text sentence_en
        text translation_id
        string pattern_highlight
        text error_reason
        int sort_order
    }

    grammar_common_mistakes {
        uint id PK
        uint topic_id FK
        string title
        text wrong_pattern
        text right_pattern
        text explanation_id
        int sort_order
    }

    grammar_practice_questions {
        uint id PK
        uint topic_id FK
        string question_type
        text prompt
        jsonb options_json
        string correct_answer
        text explanation_id
        int sort_order
    }

    user_grammar_progress {
        uint id PK
        uint topic_id FK
        string status
        int mastery_score
        text personal_notes
        timestamp last_studied_at
        timestamp completed_at
    }
```

### Detail Skema 6 Tabel, Unique Constraint, & Index

1. **`grammar_categories`**
   - `id` (`BIGSERIAL PRIMARY KEY`)
   - `slug` (`VARCHAR(80) NOT NULL UNIQUE`) — contoh: `"tenses-time"`, `"clauses-connectors"`
   - `name` (`VARCHAR(120) NOT NULL`)
   - `description` (`TEXT`)
   - `sort_order` (`INT NOT NULL DEFAULT 0`)
   - `created_at`, `updated_at` (`TIMESTAMPTZ`)

2. **`grammar_topics`**
   - `id` (`BIGSERIAL PRIMARY KEY`)
   - `category_id` (`BIGINT NOT NULL REFERENCES grammar_categories(id) ON DELETE RESTRICT`, `idx_topics_category`)
   - `slug` (`VARCHAR(120) NOT NULL UNIQUE`) — contoh: `"gerund-after-preposition"`
   - `title` (`VARCHAR(200) NOT NULL`)
   - `cefr_level` (`VARCHAR(4) NOT NULL`, `idx_topics_cefr`) — `'A1' | 'A2' | 'B1' | 'B2'`
   - `cefr_is_estimated` (`BOOLEAN NOT NULL DEFAULT true`) — menandai apakah CEFR hasil estimasi
   - `source_type` (`VARCHAR(30) NOT NULL`, `idx_topics_source`) — `'oxford_grammar' | 'local_book' | 'ielts_curated'`
   - `source_book` (`VARCHAR(200)`) — referensi utama yang dipilih, contoh: `"Oxford Guide to English Grammar"`
   - `source_unit` (`VARCHAR(120)`) — contoh: `"Ch. 15 (§132)"`
   - `source_pages` (`VARCHAR(80)`) — contoh: `"hal. 159"`
   - `secondary_source_book` (`VARCHAR(200)`) — *(opsional/nullable)* referensi pendamping lintas buku, contoh: `"Complete English Grammar (Pauzan, 2021)"`
   - `secondary_source_unit` (`VARCHAR(120)`) — contoh: `"BAB 3"`
   - `secondary_source_pages` (`VARCHAR(80)`) — contoh: `"hal. 54"`
   - > *Catatan Mentor:* Kita memakai 3 kolom nullable untuk referensi pendamping alih-alih membuat tabel relasi `topic_sources` baru (many-to-many) supaya skema tetap simpel untuk pemula dan query tetap cepat tanpa `JOIN` tambahan.
   - `learning_order` (`INT NOT NULL DEFAULT 0`, `idx_topics_order`)
   - `simple_explanation` (`TEXT NOT NULL`) — Blok 4
   - `usage_function` (`TEXT NOT NULL`) — Blok 5
   - `core_pattern` (`TEXT NOT NULL`) — Blok 6
   - `recognition_guide` (`TEXT NOT NULL`) — Blok 7 (*Pattern Recognition & Chunking*)
   - `confusable_comparison` (`TEXT`) — Blok 10
   - `ielts_reading_tip` (`TEXT`) — Blok 12
   - `ielts_writing_tip` (`TEXT`) — Blok 13
   - `is_published` (`BOOLEAN NOT NULL DEFAULT true`, `idx_topics_published`)
   - `created_at`, `updated_at` (`TIMESTAMPTZ`)
   - **Index pencarian**: indeks B-tree/GIN atau `ILIKE` pada `title`, `simple_explanation`, serta composite index `(cefr_level, learning_order)`.

3. **`grammar_examples`** (mencakup Blok 8 & Blok 9: Kalimat Benar & Salah)
   - `id` (`BIGSERIAL PRIMARY KEY`)
   - `topic_id` (`BIGINT NOT NULL REFERENCES grammar_topics(id) ON DELETE CASCADE`)
   - `is_correct` (`BOOLEAN NOT NULL DEFAULT true`)
   - `sentence_en` (`TEXT NOT NULL`)
   - `translation_id` (`TEXT`)
   - `pattern_highlight` (`VARCHAR(160)`) — potongan *chunk* yang disorot
   - `error_reason` (`TEXT`) — diisi saat `is_correct = false`
   - `sort_order` (`INT NOT NULL DEFAULT 1`)
   - **Unique Constraint**: `UNIQUE (topic_id, sort_order)` agar seeder bersifat *idempotent* (tidak pernah menggandakan contoh).

4. **`grammar_common_mistakes`** (Blok 11)
   - `id` (`BIGSERIAL PRIMARY KEY`)
   - `topic_id` (`BIGINT NOT NULL REFERENCES grammar_topics(id) ON DELETE CASCADE`)
   - `title` (`VARCHAR(180) NOT NULL`)
   - `wrong_pattern` (`TEXT NOT NULL`)
   - `right_pattern` (`TEXT NOT NULL`)
   - `explanation_id` (`TEXT NOT NULL`)
   - `sort_order` (`INT NOT NULL DEFAULT 1`)
   - **Unique Constraint**: `UNIQUE (topic_id, sort_order)`.

5. **`grammar_practice_questions`** (Blok 14 & Blok 15)
   - `id` (`BIGSERIAL PRIMARY KEY`)
   - `topic_id` (`BIGINT NOT NULL REFERENCES grammar_topics(id) ON DELETE CASCADE`)
   - `question_type` (`VARCHAR(30) NOT NULL DEFAULT 'mcq'`) — `'mcq' | 'error_fix'`
   - `prompt` (`TEXT NOT NULL`)
   - `options_json` (`JSONB`) — array pilihan jawaban, misal `["reading", "to read", "read", "reads"]`
   - `correct_answer` (`VARCHAR(200) NOT NULL`)
   - `explanation_id` (`TEXT NOT NULL`)
   - `sort_order` (`INT NOT NULL DEFAULT 1`)
   - **Unique Constraint**: `UNIQUE (topic_id, sort_order)`.

6. **`user_grammar_progress`** (Progress Belajar Independen)
   - `id` (`BIGSERIAL PRIMARY KEY`)
   - `topic_id` (`BIGINT NOT NULL UNIQUE REFERENCES grammar_topics(id) ON DELETE CASCADE`)
   - `status` (`VARCHAR(24) NOT NULL DEFAULT 'not_started'`, `idx_progress_status`) — `'not_started' | 'in_progress' | 'completed'`
   - `mastery_score` (`INT NOT NULL DEFAULT 0`) — skor mini practice `0–100`
   - `personal_notes` (`TEXT`) — catatan pribadi user saat belajar
   - `last_studied_at` (`TIMESTAMPTZ`)
   - `completed_at` (`TIMESTAMPTZ`)
   - `created_at`, `updated_at` (`TIMESTAMPTZ`)

### Blueprint Struct GORM (Referensi Desain — Belum Ditulis ke Kode)

```go
// Catatan: Ini adalah blueprint desain untuk Tahap 2A.
// Struct tag `gorm:"uniqueIndex:idx_topic_example_order"` memastikan kombinasi (topic_id, sort_order) unik.
type GrammarTopic struct {
	ID            uint            `gorm:"primaryKey" json:"id"`
	CategoryID    uint            `gorm:"not null;index" json:"category_id"`
	Category      GrammarCategory `gorm:"foreignKey:CategoryID" json:"category"`
	Slug          string          `gorm:"size:120;uniqueIndex;not null" json:"slug"`
	Title         string          `gorm:"size:200;not null" json:"title"`
	CEFRLevel     string          `gorm:"size:4;not null;index" json:"cefr_level"`
	CEFREstimated bool            `gorm:"column:cefr_is_estimated;not null;default:true" json:"cefr_is_estimated"`
	SourceType    string          `gorm:"size:30;not null;index" json:"source_type"`
	// ... field materi lainnya ...
	Examples      []GrammarExample         `gorm:"foreignKey:TopicID" json:"examples,omitempty"`
	CommonMistakes []GrammarCommonMistake  `gorm:"foreignKey:TopicID" json:"common_mistakes,omitempty"`
	Questions     []GrammarPracticeQuestion `gorm:"foreignKey:TopicID" json:"questions,omitempty"`
	Progress      *UserGrammarProgress     `gorm:"foreignKey:TopicID" json:"progress,omitempty"`
}
```

---

## 7. Rancangan REST API & Alur Arsitektur Golang

### Hubungan Antar-Layer (Dari Request Hingga Database)

1. **`routes/` (`routes.go`)**: Pintu masuk peta URL. Mengelompokkan endpoint `/api/grammar/...`, memasang middleware CORS, dan menghubungkan (`inject`) `Service` → `Handler`.
2. **`handlers/` (`grammar_handler.go`)**: Hanya mengurus HTTP: membaca query param (`c.Query("cefr")`), path param (`c.Param("slug")`), validasi body JSON (`c.ShouldBindJSON(&req)`), lalu memanggil `Service` dan mengembalikan status HTTP (`200`, `400`, `404`, `500`) lewat `c.JSON(...)`. Handler **tidak menulis query GORM**.
3. **`services/` (`grammar_service.go`)**: Otak bisnis aplikasi: menyusun filter GORM, menghitung ringkasan progress per level A1–B2, memvalidasi jawaban Mini Practice, dan meng-upsert `user_grammar_progress`.
4. **`models/` (`grammar.go`)**: Definisi struct Go dengan tag `gorm:"..."` dan `json:"..."` serta DTO (*Data Transfer Object*) untuk request/response agar field sensitif atau tidak perlu tidak ikut terkirim.
5. **PostgreSQL + GORM**: Mengeksekusi query SQL terparameterisasi (aman dari SQL injection) ke Neon PostgreSQL.

### Daftar Endpoint yang Direncanakan

| Method & Path | Query / Body | Kegunaan |
| :--- | :--- | :--- |
| `GET /api/grammar/categories` | — | Daftar kategori grammar beserta jumlah topik per kategori |
| `GET /api/grammar/summary` | — | Ringkasan total topik, jumlah selesai, dan breakdown progress A1/A2/B1/B2 |
| `GET /api/grammar/topics` | `cefr`, `category`, `source_type`, `status`, `q` | Daftar topik (ringkas, **tanpa** load semua contoh/soal agar ringan) |
| `GET /api/grammar/topics/:slug` | — | Detail lengkap 15 bagian materi (beserta contoh, common mistakes, soal tanpa bocoran jawaban atau opsional, dan progress user) |
| `PUT /api/grammar/topics/:slug/progress` | `{ status, personal_notes, mastery_score }` | Memperbarui status belajar (`not_started` / `in_progress` / `completed`) & catatan pribadi |
| `POST /api/grammar/topics/:slug/practice/check` | `{ answers: [{ question_id, answer }] }` | Memeriksa jawaban Mini Practice, menghitung skor, dan mengembalikan pembahasan tiap soal |

### Contoh Kontrak JSON

**`GET /api/grammar/summary` (`200 OK`)**
```json
{
  "data": {
    "total_topics": 34,
    "completed_topics": 4,
    "in_progress_topics": 2,
    "completion_percentage": 11.8,
    "by_cefr": [
      { "level": "A1", "total": 8, "completed": 3 },
      { "level": "A2", "total": 8, "completed": 1 },
      { "level": "B1", "total": 10, "completed": 0 },
      { "level": "B2", "total": 8, "completed": 0 }
    ]
  }
}
```

**`PUT /api/grammar/topics/gerund-after-preposition/progress` (Request & `200 OK`)**
```json
{
  "status": "completed",
  "personal_notes": "Ingat: 'look forward to' pakai V-ing karena 'to' di sini preposisi."
}
```

> **Keputusan Teknis:** Endpoint memakai `:slug` (bukan `:id` angka) agar URL frontend terbaca manusiawi (`/grammar/gerund-after-preposition`), ramah SEO/bookmark, dan tidak berubah meskipun database di-reset dan di-seed ulang dengan ID baru.

---

## 8. Rancangan Halaman & Komponen Frontend (UI/UX)

Desain tetap menggunakan `AppShell` yang sudah ada di Tahap 1 (sidebar desktop + bottom navigation HP, palet `slate-50` / `white` / `indigo` / `emerald`, base font `16px`).

### 8.1 Halaman Daftar Materi (`/grammar`)

1. **Header & Progress Overview Card**: Judul halaman, progress bar keseluruhan (misal `4 / 34 topik selesai`), dan mini breakdown A1–B2.
2. **Filter & Search Bar** (sticky ringan atau rapi di atas daftar):
   - Pill filter **CEFR**: `Semua`, `A1`, `A2`, `B1`, `B2`
   - Dropdown / chip **Kategori**: `Sentence Structure`, `Tenses & Time`, `Modals & Verb Patterns`, `Clauses & Connectors`, `Academic & IELTS`, dll.
   - **Search input**: mencari judul topik atau pola inti.
   - Filter **Status**: `Semua`, `Belum Dipelajari`, `Sedang Dipelajari`, `Selesai`.
3. **Daftar Materi per Level CEFR**:
   - Ditampilkan sebagai **kartu responsif** (1 kolom di HP, 2 kolom di desktop), bukan tabel padat.
   - Setiap kartu menampilkan: nomor urut belajar, judul materi, badge CEFR (`A1`–`B2` + tooltip kecil jika `[Estimasi CEFR]`), badge sumber (`Buku Pauzan BAB ...` atau `Kurasi IELTS`), dan badge status (`Selesai` hijau emerald / `Belum` slate).

### 8.2 Halaman Detail Pembelajaran (`/grammar/[slug]`)

Menggunakan lebar baca optimal `max-w-3xl` agar panjang baris ideal untuk membaca materi panjang, ukuran teks `16px`–`17px` (`leading-relaxed`):
1. **Breadcrumb & Topic Header**: Tombol kembali ke `/grammar`, badge CEFR + Sumber & Halaman, tombol aksi cepat **"Tandai Selesai"**.
2. **Section Inti (4 Kartu Bersih)**:
   - *Penjelasan Sederhana* & *Fungsi Penggunaan*
   - *Core Pattern Box* (kotak monospace lembut berlatar `slate-900` atau `indigo-50/70` dengan highlight *chunk*)
   - *Cara Mengenali Pola (Pattern Recognition)*
3. **Perbandingan Kalimat Benar vs Salah & Pola Mirip**:
   - **Mobile-first**: Menggunakan kartu bertumpuk (Benar beraksen `emerald`, Salah beraksen `rose` lengkap dengan alasan kesalahannya) — **tidak** memaksakan tabel 3–4 kolom yang sempit di layar HP.
4. **IELTS Reading & Writing Application Card**: 2 kotak bersebelahan di desktop (bertumpuk di HP) yang menjelaskan manfaat pola ini saat membaca teks panjang dan menulis Task 1/Task 2.
5. **Mini Practice Interaktif**: Pilihan ganda / koreksi kalimat dengan tombol **"Periksa Jawaban"** yang memanggil `POST /api/grammar/topics/:slug/practice/check` dan langsung menampilkan pembahasan per soal.
6. **Catatan Pribadi (`Personal Notes`)**: Textarea sederhana dengan tombol simpan (`PUT .../progress`) agar user bisa mencatat insight pribadinya.

### 8.3 Rencana File & Komponen Frontend (`/frontend/src`)

- `src/lib/api.ts` — Helper fetch terpusat memakai `NEXT_PUBLIC_API_URL`
- `src/types/grammar.ts` — Interface TypeScript sesuai payload JSON backend
- `src/components/grammar/GrammarProgressHeader.tsx`
- `src/components/grammar/GrammarFilters.tsx`
- `src/components/grammar/TopicCard.tsx`
- `src/components/grammar/ExampleComparison.tsx`
- `src/components/grammar/MiniPracticeSection.tsx`
- `src/components/grammar/ProgressActionBar.tsx`
- `src/app/grammar/page.tsx` — Mengganti placeholder dengan halaman daftar interaktif
- `src/app/grammar/[slug]/page.tsx` — Halaman detail materi

---

## 9. Daftar Potensi Masalah Teknis & Solusinya

| No | Potensi Masalah | Penyebab | Solusi yang Direncanakan |
| :--- | :--- | :--- | :--- |
| 1 | **Kedua buku grammar (`Oxford Guide` & `Pauzan 2021`) tidak memiliki label CEFR** | `Oxford Guide` terbit 1994 sebelum standar CEFR 2001 populer, dan `Pauzan 2021` tidak mencantumkan CEFR (`0` kemunculan di kedua PDF) | Simpan sumber utama (`oxford_grammar` / `local_book`) + pendamping secara eksplisit, dan set `cefr_is_estimated = true` agar pengguna tahu level A1–B2 adalah estimasi pedagogis |
| 2 | **DDL `AutoMigrate` melalui Neon Pooled (`-pooler`)** | PgBouncer transaction mode dapat menimbulkan kendala saat operasi migrasi/lock atau prepared statement | Gunakan `DATABASE_URL_UNPOOLED` (direct connection) saat menjalankan command migrasi/seeder, dan `DATABASE_URL` (pooled) saat runtime API |
| 3 | **Duplikasi data jika seeder dijalankan berulang** | Menjalankan `db.Create()` berulang kali tanpa constraint unik akan menggandakan materi & merusak progress | Pasang `uniqueIndex` pada `slug`, `(topic_id, sort_order)`, dan `user_grammar_progress.topic_id`; gunakan GORM `clause.OnConflict{DoUpdates: ...}` (upsert) |
| 4 | **Payload `GET /api/grammar/topics` terlalu berat & N+1 query** | Jika endpoint daftar melakukan `Preload` pada semua `Examples`, `Mistakes`, dan `Questions`, ratusan baris ikut terkirim sia-sia | Endpoint list hanya melakukan `Joins` ke `Category` & `Progress` (tanpa examples/questions). `Preload` lengkap hanya dilakukan di `GET /api/grammar/topics/:slug` |
| 5 | **Konflik `cacheComponents: true` di Next.js 16** | Fetch data user dinamis di Server Component bisa ditolak build Next.js 16 bila tidak memakai `Suspense` atau dynamic boundary | Pisahkan komponen interaktif/dinamis ke Client Component (`"use client"`) atau bungkus Server Component dengan `<Suspense>` + loading skeleton yang bersih |
| 6 | **`frontend/.env.local.example` terabaikan oleh Git** | `frontend/.gitignore` bawaan Next.js menulis `.env*` | Tambahkan `!.env.local.example` di `frontend/.gitignore` pada Tahap 2A sebelum commit |
| 7 | **Tabel perbandingan grammar terpotong di layar HP** | Tabel HTML multi-kolom memicu horizontal scroll yang melelahkan saat membaca di HP | Gunakan layout kartu bertumpuk (*stacked cards*) di mobile (`grid-cols-1 md:grid-cols-2`) untuk contoh benar vs salah dan tabel perbedaan pola |

---

## 10. Rencana Implementasi Bertahap (Setelah Rancangan Disetujui)

Agar mudah dipelajari dan di-debug di setiap langkah:

- **Tahap 2A — Perapihan Fondasi & Model Database**
  - Perbaiki pengecualian `!.env.local.example` di `frontend/.gitignore`.
  - Tambahkan helper response standar di `backend/utils/response.go` dan dukungan `DatabaseDirectURL` di `backend/config/config.go`.
  - Buat file model GORM di `backend/models/grammar.go`.
  - Buat command/entrypoint migrasi terpisah (`backend/cmd/migrate/main.go`) dan jalankan `AutoMigrate` secara aman.
- **Tahap 2B — Kurasi Konten Awal & Idempotent Seeder**
  - Buat `backend/cmd/seed/main.go` yang bersifat *idempotent* (`OnConflict` upsert).
  - Isi batch pertama materi berkualitas tinggi (misalnya seluruh 8 topik **A1** + 4 topik inti **A2/B1**) lengkap dengan 15 blok materi, contoh, common mistakes, dan mini practice.
- **Tahap 2C — Backend REST API Grammar**
  - Implementasikan `backend/services/grammar_service.go`, `backend/handlers/grammar_handler.go`, dan daftarkan route di `backend/routes/routes.go`.
  - Verifikasi semua endpoint (`/categories`, `/summary`, `/topics`, `/topics/:slug`, `/progress`, `/practice/check`) via HTTP request & cek idempotensi seeder.
- **Tahap 2D — Frontend Grammar Learning Center**
  - Buat `frontend/src/lib/api.ts`, `src/types/grammar.ts`, dan komponen UI di `src/components/grammar/`.
  - Bangun `/grammar` dan `/grammar/[slug]` tanpa mengubah `AppShell`.
  - Verifikasi `npm run build`, uji tampilan desktop & mobile, serta alur *End-to-End* dari checklist progress hingga mini practice.
