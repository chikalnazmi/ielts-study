# Panduan Deployment — English Journal Hub (Neon + Render + Vercel)

Panduan singkat ini menjelaskan cara men-deploy **English Journal Hub** agar dapat diakses dari HP maupun laptop di mana saja secara gratis/hemat biaya:
- **Database**: PostgreSQL Cloud di **Neon**
- **Backend API (Golang + Gin)**: Docker Web Service di **Render**
- **Frontend Web/PWA (Next.js)**: **Vercel**

---

## 1. Persiapan Database (Neon PostgreSQL)

1. Pastikan proyek Neon kamu sudah aktif dan kamu memiliki dua connection string dari dashboard Neon:
   - **`DATABASE_URL`** (Pooled connection — untuk runtime API di Render).
   - **`DATABASE_URL_UNPOOLED`** (Direct connection — untuk migrasi tabel DDL).
2. Jika ingin memastikan seluruh 15 tabel dan 8 topik kurikulum Grammar A1 sudah ada di Neon, jalankan sekali dari folder `/backend` di komputer lokal:
   ```powershell
   go run ./cmd/migrate
   go run ./cmd/seed
   ```

---

## 2. Deploy Backend Golang ke Render

1. Push repository ke GitHub (pastikan `.env`, `.env.local`, `.neon`, `references/`, dan `bahan/` **tidak** ikut ter-push — sudah dijaga oleh `.gitignore`).
2. Masuk ke dashboard **Render** → **New +** → **Web Service** → hubungkan ke repository GitHub proyek ini.
3. Isi pengaturan layanan:
   - **Name**: `english-journal-backend` (bebas)
   - **Root Directory**: `backend`
   - **Language / Environment**: **Docker** (Render akan otomatis memakai `backend/Dockerfile`)
   - **Instance Type**: `Free`
   - **Health Check Path**: `/api/health`
4. Tambahkan **Environment Variables** berikut di Render:

| Key | Contoh / Nilai | Wajib? | Keterangan |
| --- | --- | --- | --- |
| `DATABASE_URL` | `postgresql://...pooler.neon.tech/...` | Wajib | Pooled connection string dari Neon |
| `GEMINI_API_KEY` | `AIza...` | Disarankan | Untuk fitur cek Grammar, OCR, & Vocab (Gemini) |
| `OPENAI_API_KEY` | `sk-...` | Opsional | Jika ingin switch ke ChatGPT dari UI |
| `APP_ACCESS_PIN` | `246810` | Sangat disarankan | Mengaktifkan PIN Gate (`X-App-Pin`) di seluruh API |
| `FRONTEND_URL` | `https://namaproject.vercel.app` | Wajib | Diisi URL Vercel setelah tahap 3 selesai (bisa dipisah koma jika lebih dari satu) |
| `GIN_MODE` | `release` | Disarankan | Mode produksi Gin |

5. Klik **Create Web Service** dan tunggu proses build Docker selesai. Catat URL layanan Render kamu, misalnya:
   `https://english-journal-backend.onrender.com`
6. Uji cepat dengan membuka `https://english-journal-backend.onrender.com/api/health` di browser hingga muncul `"status": "ok"`.

---

## 3. Deploy Frontend Next.js ke Vercel

1. Masuk ke dashboard **Vercel** → **Add New...** → **Project** → pilih repository GitHub yang sama.
2. Pada bagian **Configure Project**:
   - **Root Directory**: klik **Edit** lalu pilih `frontend`.
   - **Framework Preset**: `Next.js` (otomatis terdeteksi).
3. Buka bagian **Environment Variables**, lalu tambahkan:
   - `NEXT_PUBLIC_API_URL` = `https://english-journal-backend.onrender.com` *(tanpa garis miring `/` di akhir)*.
   - **PENTING:** Jangan pernah menaruh `GEMINI_API_KEY`, `OPENAI_API_KEY`, `DATABASE_URL`, atau `APP_ACCESS_PIN` di Vercel.
4. Klik **Deploy**. Setelah sukses, salin URL Vercel kamu (misal `https://english-journal-hub.vercel.app`).
5. Kembali ke dashboard **Render → Environment** lalu perbarui nilai `FRONTEND_URL` menjadi URL Vercel kamu (`https://english-journal-hub.vercel.app`) agar CORS mengizinkan browser mengakses backend.

---

## 4. Pasang di Layar Utama HP (PWA Add to Home Screen) & Cara Kerja PIN / Cold-Start

- **Android (Chrome)**: Buka URL Vercel di Chrome → ketuk menu `⋮` → pilih **"Add to Home screen" / "Tambahkan ke layar utama"**.
- **iPhone / iPad (Safari)**: Buka URL Vercel di Safari → ketuk tombol **Share (`⎙`)** → pilih **"Add to Home Screen"**.
- **PIN Gate**: Saat pertama kali dibuka di perangkat baru (jika `APP_ACCESS_PIN` di Render diisi), aplikasi akan meminta PIN pribadi lalu menyimpannya secara lokal di `localStorage` browser perangkat tersebut.
- **Render Free Tier Cold-Start**: Karena Render Free Tier menidurkan container setelah ~15 menit tidak dipakai, kunjungan pertama akan otomatis menampilkan banner halus *"⏳ Sedang membangunkan server backend (±30–60 detik)..."* sampai backend aktif kembali.
