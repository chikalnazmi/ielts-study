# Rancangan Sumber Belajar Eksternal & Arsitektur AI Provider-Independent

Dokumen ini melengkapi [grammar-curriculum-plan.md](file:///c:/Apps/ielts-study/docs/grammar-curriculum-plan.md) dengan dua bagian penting:
1. **Audit & tata kelola sumber belajar eksternal terverifikasi** (Cambridge, British Council, IELTS.org, IDP IELTS) sebagai pelengkap referensi PDF lokal di `/references`.
2. **Rancangan arsitektur AI yang independen terhadap provider (*Provider-Independent*)** sehingga backend Golang dapat memakai **Gemini API** maupun **OpenAI API** tanpa mengubah logika fitur pembelajaran.

> **Status Dokumen:** Perencanaan arsitektur saja. Fitur AI **belum** diimplementasikan pada tahap ini dan **tidak** mengubah tabel database Tahap 2A.

---

## Bagian 1: Audit & Verifikasi 8 URL Referensi Eksternal

Seluruh 8 URL diperiksa aksesibilitas dan isinya secara langsung pada tanggal **2026-12-17**. Sesuai aturan kejujuran sumber, URL yang gagal diakses atau mengalami perubahan jalur CDN dilaporkan apa adanya.

### 1.1 Tabel Hasil Verifikasi Akses Aktual

| No | Sumber & Organisasi | URL yang Diberikan | Status Akses (`2026-12-17`) | Hasil Inspeksi Aktual |
| :---: | :--- | :--- | :--- | :--- |
| 1 | **English Grammar Today** — *Cambridge Dictionary / Cambridge University Press* | `https://dictionary.cambridge.org/grammar/british-grammar/` | **HTTP 200 OK** | Terverifikasi berisi 8 rumpun indeks utama: `adjectives-and-adverbs`, `common-mistakes-in-english`, `easily-confused-words`, `nouns-pronouns-and-determiners`, `prepositions-and-particles`, `using-english`, `verbs`, `words-sentences-and-clauses`. |
| 2 | **A1–A2 Grammar** — *British Council LearnEnglish* | `https://learnenglish.britishcouncil.org/free-resources/grammar/a1-a2` | **TimeoutError** *(read timeout 15s)* | Halaman tidak merespons saat diakses langsung oleh klien HTTP; **tidak diklaim telah dibaca penuh**. |
| 3 | **B1–B2 Grammar** — *British Council LearnEnglish* | `https://learnenglish.britishcouncil.org/free-resources/grammar/b1-b2` | **TimeoutError** *(read timeout 15s)* | Halaman tidak merespons saat diakses langsung oleh klien HTTP; **tidak diklaim telah dibaca penuh**. |
| 4 | **Grammar Reference** — *British Council LearnEnglish* | `https://learnenglish.britishcouncil.org/free-resources/grammar` | **TimeoutError** *(read timeout 15s)* | Halaman tidak merespons saat diakses langsung oleh klien HTTP; **tidak diklaim telah dibaca penuh**. |
| 5 | **IELTS Preparation Resources** — *IELTS.org (British Council, IDP, Cambridge)* | `https://www.ielts.org/take-a-test/preparation-resources` | **HTTP 200 OK** *(dengan proteksi anti-bot di sebagian jalur)* | Judul: *IELTS preparation resources and practice tests*. Memuat tautan ke `sample-test-questions` dan `writing-test-resources`. |
| 6 | **Official IELTS Writing Band Descriptors PDF** — *IELTS.org* | `https://ielts.org/cdn/Guides/ielts-writing-band-descriptors.pdf` | **HTTP 404 Not Found** *(path CDN lama)* | Path lama sudah dipindahkan. **Link pengganti resmi ditemukan aktif dari URL #7** (lihat tabel 1.2 di bawah). |
| 7 | **Resources for Setting Your IELTS Scores** — *IELTS.org* | `https://ielts.org/organisations/ielts-for-organisations/understanding-ielts-scoring/resources-for-setting-your-ielts-scores` | **HTTP 200 OK** | Judul: *Resources for setting your IELTS scores*. Menampung PDF resmi *Writing Band Descriptors*, *Writing Key Assessment Criteria*, serta contoh jawaban peserta per band beserta *Examiner comments*. |
| 8 | **IELTS Reading Preparation** — *IDP IELTS* | `https://ielts.idp.com/prepare/all-test-types/reading` | **HTTP 200 OK** | Judul: *IELTS Reading test preparation - materials*. Berisi tautan *practice tests*, artikel, podcast, video, dan filter band (`band-5` hingga `band-9`). |

### 1.2 Tautan Pengganti Resmi PDF IELTS yang Terverifikasi Aktif (`2026-12-17`)

Dari halaman resmi **URL #7 (`ielts.org`)**, dua dokumen PDF penilaian Writing berhasil diunduh dan dibaca isinya:

1. **IELTS Writing Band Descriptors (Updated May 2023)** — *9 halaman*, **HTTP 200 OK**
   - URL aktif: `https://ielts.org/cdn/ielts-downloadable-assets/ielts-guidance-and-support/ielts-guides/ielts-writing-band-descriptors.pdf`
   - Isi terverifikasi:
     - **Writing Task 1** (hal. 2–5): *Task Achievement*, *Coherence & Cohesion*, *Lexical Resource*, *Grammatical Range & Accuracy*.
     - **Writing Task 2** (hal. 6–9): *Task Response*, *Coherence & Cohesion*, *Lexical Resource*, *Grammatical Range & Accuracy*.
2. **IELTS Writing Key Assessment Criteria** — *4 halaman*, **HTTP 200 OK**
   - URL aktif: `https://ielts.org/cdn/ielts-downloadable-assets/ielts-guidance-and-support/ielts-guides/ielts-writing-key-assessment-criteria.pdf`
   - Isi terverifikasi:
     - Menegaskan **Task 2 memiliki bobot nilai lebih besar daripada Task 1**.
     - **Academic Writing Task 1** adalah tugas *information-transfer* yang berfokus sempit pada konten faktual grafik/tabel/diagram/peta tanpa spekulasi di luar data yang diberikan.

> **Catatan Keterbatasan Akses (Transparansi):** Karena 3 URL British Council (`learnenglish.britishcouncil.org`) mengalami `TimeoutError` dari lingkungan jaringan lokal, topik grammar pada Tahap 2B tidak akan mengutip bagian halaman British Council kecuali URL spesifiknya berhasil diakses dan diverifikasi langsung saat penulisan seeder. Sementara itu, **Cambridge English Grammar Today** (`dictionary.cambridge.org`) berhasil diakses (HTTP 200) dan siap dipakai langsung untuk memvalidasi penjelasan grammar.

---

## Bagian 2: Tata Kelola Sumber Belajar (*Source Governance & Mapping*)

### 2.1 Empat Lapisan Sumber & Aturan Pengutipannya

1. **Referensi Buku Lokal (`/references`)**:
   - `Oxford-Guide-to-English-Grammar.pdf` (John Eastwood, OUP 1994/2002) & `Complete English Grammar` (Pauzan, 2021) untuk grammar.
   - `Oxford 3000` & `Oxford 5000` PDF untuk kosakata A1–C1.
2. **Referensi Eksternal Terverifikasi**:
   - **Grammar**: *Cambridge English Grammar Today* (dan *British Council LearnEnglish* hanya bila halaman topik berhasil diakses & dicek langsung).
   - **IELTS Struktur & Kriteria**: *IELTS.org* (Band Descriptors May 2023 & Key Assessment Criteria) dan *IDP IELTS* (format latihan Reading).
3. **Penjelasan Instruksional & Kurasi IELTS (`[Kurasi IELTS]`)**:
   - Penjelasan Bahasa Indonesia ditulis ulang secara **orisinal** (parafrase, **tidak** menyalin paragraf berhak cipta dari buku/situs) menggunakan pendekatan *Pattern Recognition & Chunking*.
4. **Aturan Perbedaan Antar-Sumber (*Disagreement Rule*)**:
   - Jika sumber tepercaya berbeda sudut pandang (misalnya perbedaan British English di *Oxford Guide* / *Cambridge* vs American English, atau register formal tertulis vs percakapan santai seperti penggunaan *will/shall* atau *split infinitive*), aplikasi wajib **mencatat perbedaan tersebut secara eksplisit** di kolom `confusable_comparison` atau catatan topik — bukan memilih salah satu secara diam-diam.

### 2.2 Contoh Pemetaan Sumber Spesifik per Topik (Selektif, Tidak Pukul Rata)

| Topik | Buku Lokal (`/references`) | Sumber Eksternal Terverifikasi (Spesifik) | Catatan Fokus Validasi |
| :--- | :--- | :--- | :--- |
| **Articles (`a/an/the`) & Zero Article** (A1) | *Oxford Guide* Ch. 19 (hal. 198) + *Pauzan* BAB 5 | Cambridge *English Grammar Today* — bagian `nouns-pronouns-and-determiners` | Validasi penggunaan *generic reference* & *zero article* pada kata benda jamak/tak terhitung. |
| **Preposition + V-ing (Gerund)** (B1) | *Oxford Guide* Ch. 15 (§132, hal. 159) + *Pauzan* BAB 3 | Cambridge *English Grammar Today* — bagian `verbs` & `prepositions-and-particles` | Validasi pola `to` sebagai preposisi (*look forward to + V-ing*). |
| **Cohesive Devices & Linking Logic** (B2) | `[Kurasi IELTS]` + *Oxford Guide* Ch. 7 | **IELTS Writing Band Descriptors** (CC criterion, May 2023) | Memastikan penggunaan *cohesive devices* tidak terasa mekanis/berlebihan (*Band 6 vs Band 7 CC*). |
| **Data & Trend Comparison (Task 1)** (B2) | `[Kurasi IELTS]` + *Oxford Guide* Ch. 23, 26 | **IELTS Writing Key Assessment Criteria** (Academic Task 1, hal. 2) | Menekankan *information-transfer* faktual tanpa spekulasi di luar data grafik. |

### 2.3 Catatan Skema Database Masa Depan

Untuk menjaga kesederhanaan Tahap 2A–2D, 6 tabel yang sudah dimigrasi di Neon **tidak perlu diubah**. Pada fase pengayaan sumber berikutnya, kita dapat menambah satu tabel pendamping opsional:
- `learning_external_sources` (`id`, `topic_id` nullable, `module_type`, `source_title`, `organization`, `url`, `relevant_section`, `access_date`, `notes`) dengan `uniqueIndex(topic_id, url)` agar catatan sumber URL eksternal rapi, teraudit, dan tetap dapat dicari.

---

## Bagian 3: Rancangan Arsitektur AI Provider-Independent (Gemini / OpenAI)

Tujuannya adalah membuat **fitur belajar** (Grammar Error Analysis, IELTS Writing Evaluation, IELTS Reading Analysis, Vocab Feedback, dan Learning Recommendations) **tidak terkunci ke satu vendor AI**. Jika suatu hari ingin berpindah dari **Gemini API** ke **OpenAI API** (atau sebaliknya), kita cukup mengganti variabel environment `AI_PROVIDER` tanpa menyentuh kode logika bisnis di `services/`.

```mermaid
flowchart LR
    FE["Next.js Frontend (/frontend) - Tanpa API Key"] -->|"HTTP JSON + X-App-Pin"| RT["Gin Router & CORS (routes.go)"]
    RT --> HD["AIHandler (handlers/ai_handler.go)"]
    HD --> SV["AITutorService (services/ai_service.go) - Logika Bisnis & Prompt"]
    SV -->|"Memanggil Kontrak Interface"| IF["AIProvider Interface (ai/provider.go)"]
    IF -->|"AI_PROVIDER=gemini"| GM["GeminiAdapter (ai/gemini_adapter.go)"]
    IF -->|"AI_PROVIDER=openai"| OA["OpenAIAdapter (ai/openai_adapter.go)"]
    SV <-->|"Baca Riwayat & Simpan Analisis"| DB[("Neon PostgreSQL via GORM")]
```

### 3.1 Blueprint Kontrak Go `interface` (Dokumentasi Desain — Belum Ditulis ke Kode)

```go
// Catatan Mentor:
// Di Golang, `interface` adalah "kontrak kerja". Siapa pun (GeminiAdapter atau OpenAIAdapter)
// yang memiliki method `Name()` dan `GenerateJSON(...)` otomatis memenuhi kontrak `AIProvider`.
// Service belajar cukup memanggil `provider.GenerateJSON(...)` tanpa peduli vendor di belakangnya.
type AIRequest struct {
	SystemPrompt string
	UserPrompt   string
	JSONSchema   map[string]any // Memaksa output JSON terstruktur sesuai kontrak
	Temperature  float64
	MaxTokens    int
}

type AIResponse struct {
	RawJSON      string
	ProviderName string
	ModelName    string
	InputTokens  int
	OutputTokens int
}

type AIProvider interface {
	Name() string
	GenerateJSON(ctx context.Context, req AIRequest) (*AIResponse, error)
}
```

### 3.2 Lima Kemampuan AI yang Direncanakan

1. **Grammar Error Analysis**:
   - Menganalisis kalimat/paragraf yang ditulis pengguna dan **wajib memisahkan 4 kategori umpan balik**:
     - `grammatical_errors` *(kesalahan tata bahasa nyata, misal S-V agreement, tense, preposition + V1)*
     - `unnatural_expressions` *(kalimat benar secara rumus, tetapi kaku atau tidak lazim dipakai penutur asli)*
     - `stylistic_improvements` *(pilihan gaya bahasa agar lebih ringkas, jelas, atau bervariasi — opsional)*
     - `ielts_writing_tips` *(saran khusus agar kalimat lebih kuat untuk standar IELTS akademik)*
2. **IELTS Writing Evaluation**:
   - Menilai tulisan Task 1 atau Task 2 menggunakan **4 kriteria resmi** dari *IELTS Writing Band Descriptors (Updated May 2023)*:
     - Task 1: *Task Achievement*, *Coherence & Cohesion*, *Lexical Resource*, *Grammatical Range & Accuracy*.
     - Task 2: *Task Response*, *Coherence & Cohesion*, *Lexical Resource*, *Grammatical Range & Accuracy*.
   - **Aturan Kejujuran Wajib**: Hasil skor band AI adalah **estimasi latihan**, bukan skor resmi penguji IELTS (`is_official_score: false` dan teks *disclaimer* wajib tampil di UI).
3. **IELTS Reading Answer Analysis**:
   - Pengguna memasukkan cuplikan *passage*, pertanyaan, jawaban user, dan kunci jawaban. AI menjelaskan mengapa kunci jawaban benar berdasarkan bukti kalimat (*paraphrase & synonym match*) di dalam *passage*, bukan menebak dari luar teks.
4. **Vocabulary & Sentence Improvement Feedback**:
   - Menyarankan kosakata pengganti yang lebih tepat/akademik (diprioritaskan selaras dengan daftar **Oxford 3000 / 5000** A1–B2 yang sudah ada di `/references`) beserta contoh kalimat perbaikan.
5. **Personalized Learning Recommendations**:
   - Service Golang membaca riwayat nyata pengguna dari PostgreSQL Neon (`user_grammar_progress`, catatan kesalahan di modul Error Log, dan kosakata di Vocab Bank), lalu AI merangkum 3 prioritas topik yang perlu diulang berikutnya.

---

## Bagian 4: Kontrak Structured JSON Schema & Keandalan Sistem

### 4.1 Contoh Schema JSON untuk Grammar Error Analysis

```json
{
  "corrected_sentence": "I look forward to hearing from you regarding the research findings.",
  "summary_id": "Terdapat 1 kesalahan tata bahasa pada preposisi 'to' + kata kerja, serta 1 saran perbaikan gaya kalimat.",
  "grammatical_errors": [
    {
      "original_chunk": "look forward to hear",
      "correction": "look forward to hearing",
      "rule_name": "Preposition + Gerund (V-ing)",
      "explanation_id": "Pada frasa 'look forward to', kata 'to' adalah preposisi sehingga wajib diikuti V-ing (gerund), bukan V1."
    }
  ],
  "unnatural_expressions": [
    {
      "original_chunk": "about the thing of research",
      "suggestion": "regarding the research findings",
      "explanation_id": "Frasa asli masih bisa dipahami, namun 'the thing of research' terdengar kaku dan terlalu informal."
    }
  ],
  "stylistic_improvements": [
    {
      "suggestion": "Pertimbangkan menggabungkan dua kalimat pendek dengan 'which' agar alur tulisan lebih mengalir."
    }
  ],
  "ielts_writing_tips": [
    "Hindari kata umum seperti 'thing'; gunakan kata benda spesifik seperti 'findings', 'factor', atau 'trend' untuk menaikkan Lexical Resource."
  ]
}
```

### 4.2 Contoh Schema JSON untuk IELTS Writing Evaluation (Dengan Disclaimer Wajib)

```json
{
  "task_type": "task_2",
  "is_official_score": false,
  "disclaimer": "Estimasi latihan berbasis AI yang merujuk pada kriteria publik IELTS. Ini BUKAN skor resmi penguji IELTS.",
  "estimated_band": 6.5,
  "criteria_breakdown": {
    "task_response": { "estimated_band": 6.5, "feedback_id": "..." },
    "coherence_and_cohesion": { "estimated_band": 6.5, "feedback_id": "..." },
    "lexical_resource": { "estimated_band": 6.0, "feedback_id": "..." },
    "grammatical_range_and_accuracy": { "estimated_band": 6.5, "feedback_id": "..." }
  },
  "priority_fixes": [
    "Kurangi penggunaan penghubung mekanis seperti 'Firstly, Secondly' di awal setiap kalimat."
  ]
}
```

### 4.3 Penanganan Error, Timeout, Invalid JSON, & Batas Pemakaian

| Skenario | Strategi Penanganan di Backend Golang |
| :--- | :--- |
| **API Timeout / Jaringan Lambat** | Selalu gunakan `context.WithTimeout(ctx, cfg.AITimeout)` (misal `25–30` detik) pada `http.Client` agar server Gin tidak macet (*hang*). |
| **JSON Tidak Valid dari AI** | Aktifkan mode *Structured Output / JSON Schema* dari provider; lakukan `json.Unmarshal` ke struct ketat di Go. Jika gagal parse, kembalikan `502 Bad Gateway` dengan kode `AI_INVALID_RESPONSE` (tanpa bocor raw error internal ke user). |
| **Error Sementara (`429` / `503`)** | Retry maksimal 1 kali dengan jeda singkat (*exponential backoff*, misal 1 detik) hanya untuk status transient (`429`, `502`, `503`). |
| **Pengeluaran Token / Kuota Bocor** | Pasang rate limiter per menit + kuota harian (`AI_DAILY_REQUEST_LIMIT`) yang dicatat di tabel `ai_usage_logs` (PostgreSQL Neon), serta batasi panjang input karakter pengguna (misal maks 4.000 karakter untuk esai). |
| **Keamanan API Key** | `GEMINI_API_KEY` dan `OPENAI_API_KEY` **hanya** berada di `.env` / `.env.local` backend; jangan pernah meneruskan key ke JSON response atau log server. |

---

## Bagian 5: Environment Variable (Backend-Only) & Perbandingan Provider

### 5.1 Environment Variable Tambahan (Khusus `/backend`)

> **Aturan Mutlak:** Frontend (`/frontend`) tetap **hanya** memiliki `NEXT_PUBLIC_API_URL`. Tidak boleh ada `NEXT_PUBLIC_GEMINI_API_KEY` atau `NEXT_PUBLIC_OPENAI_API_KEY`.

```env
# Pilihan provider aktif: "gemini" atau "openai"
AI_PROVIDER=gemini

# Konfigurasi Gemini (hanya dibaca backend)
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.5-flash

# Konfigurasi OpenAI (hanya dibaca backend)
OPENAI_API_KEY=
OPENAI_MODEL=gpt-4o-mini

# Proteksi batas waktu & kuota pemakaian harian
AI_TIMEOUT_SECONDS=30
AI_DAILY_REQUEST_LIMIT=50
```

### 5.2 Kriteria Perbandingan Gemini API vs OpenAI API

| Kriteria | Gemini API (`GeminiAdapter`) | OpenAI API (`OpenAIAdapter`) | Catatan Keputusan |
| :--- | :--- | :--- | :--- |
| **Structured JSON Output** | Mendukung `responseMimeType: "application/json"` + `responseSchema` | Mendukung `response_format: { type: "json_schema", strict: true }` | Keduanya mendukung skema JSON ketat agar tidak mudah rusak saat di-parse oleh Go. |
| **Biaya & Akses Awal Belajar** | Umumnya memiliki tier gratis / biaya token sangat rendah pada model Flash | Berbayar per pemakaian kredit API (*pay-as-you-go*) dengan model `mini` yang ekonomis | Gemini Flash sangat ramah untuk eksperimen belajar pribadi; OpenAI mudah dipilih saat butuh alternatif. |
| **Kualitas Evaluasi IELTS & Bahasa Indonesia** | Baik dalam menjelaskan aturan grammar berbahasa Indonesia & analisis teks panjang | Sangat konsisten dalam mengikuti instruksi rubrik terstruktur & nuansa gaya penulisan akademik | Karena kita memakai `AIProvider` interface, Anda bisa menguji keduanya pada teks esai yang sama! |
| **Integrasi di Backend Golang** | Bisa dipanggil langsung lewat `net/http` standar Go ke REST endpoint atau SDK resmi `google.golang.org/genai` | Bisa dipanggil langsung lewat `net/http` ke `/v1/chat/completions` atau SDK resmi `openai-go` | Memakai `net/http` standar Go pada Adapter menjaga dependency tetap ringan dan mudah dipelajari pemula. |

---

## Bagian 6: Tahapan Implementasi (Roadmap Terpadu)

Fitur AI sengaja diletakkan **setelah** fondasi konten dan pencatatan belajar (Grammar, Error Log, Vocab) selesai agar AI nanti bisa memberi rekomendasi berbasis data nyata Anda:

- **Tahap 2B–2D — Grammar Learning Center (Tanpa AI)** *(Langkah berikutnya saat ini)*:
  - Tahap 2B: Seeder *idempotent* materi awal A1–A2/B1 yang divalidasi dengan *Oxford Guide*, *Pauzan*, dan *Cambridge English Grammar Today*.
  - Tahap 2C: REST API Grammar (`routes`, `handlers`, `services`).
  - Tahap 2D: UI Next.js `/grammar` dan `/grammar/[slug]`.
- **Tahap 3 — Writing Error Log & Vocabulary Bank (Tanpa AI)**:
  - Mengolah daftar kata *Oxford 3000 & 5000* (`/vocab`) dan pelacakan kesalahan menulis pribadi (`/errors`).
- **Tahap 4A — Fondasi AI Provider-Independent**:
  - Membuat `backend/ai/provider.go` (`AIProvider` interface), `gemini_adapter.go`, `openai_adapter.go`, serta tabel `ai_usage_logs` untuk batas kuota harian.
- **Tahap 4B — AI Grammar Error Analysis & Sentence Improvement**:
  - Menghubungkan AI ke form koreksi kalimat dengan 4 kategori feedback terpisah.
- **Tahap 4C — AI IELTS Writing & Reading Assistant**:
  - Evaluasi Task 1 / Task 2 mengacu pada kriteria resmi `ielts-writing-band-descriptors.pdf` (dengan disclaimer non-official) dan analisis jawaban Reading berbasis *passage*.
- **Tahap 4D — Personalized Learning Recommendations**:
  - Dashboard rekomendasi belajar otomatis dari riwayat `user_grammar_progress`, `/errors`, dan `/vocab`.
