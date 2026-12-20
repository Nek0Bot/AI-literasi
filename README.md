# Literasi AI (PWA)

Aplikasi literasi AI berdasarkan sketsa Canva: **Home**, **Tutor AI Terpadu** (RAG + sitasi modul + verifikasi + saran prompt),
**Lab Cek Fakta**, **Kuis**, **Profil** (skor + deklarasi AI), dan **Dasbor Dosen** (statistik kelas, log deklarasi, unduh laporan CSV).

Stack: React + Vite + vite-plugin-pwa · Supabase (Auth, Postgres, RLS) · Vercel (hosting + 1 serverless function `api/ai.js`).
Tidak ada agen otonom: Tutor AI memakai alur tetap (cari materi → panggil LLM → jawaban + sumber).

## 1. Supabase
1. Buat project di supabase.com.
2. **SQL Editor** → jalankan `supabase/schema.sql`, lalu `supabase/seed.sql` (contoh modul, kuis, dan soal lab).
3. **Authentication → Providers → Email**: untuk uji coba, matikan "Confirm email" agar bisa langsung masuk.
4. Salin **Project URL** dan **anon public key** (Settings → API).

## 2. Jalankan lokal
```bash
cp .env.example .env     # isi VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, GROQ_API_KEY
npm install
npm run dev              # UI saja (Tutor AI butuh /api)
```
Untuk menguji Tutor AI secara lokal: `npm i -g vercel` lalu `vercel dev` (menjalankan frontend + folder `api/`).

## 3. Deploy ke Vercel
1. Push folder ini ke GitHub, lalu **Import Project** di Vercel (preset Vite terdeteksi otomatis).
2. **Environment Variables**:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `GROQ_API_KEY`  (tanpa awalan VITE_, hanya dipakai server; kunci dari console.groq.com/keys)
   - opsional `LLM_MODEL_MAIN` dan `LLM_MODEL_LIGHT` (default `openai/gpt-oss-120b` dan `openai/gpt-oss-20b`)
3. Deploy. Buka di HP → menu browser → **Tambahkan ke Layar Utama** untuk memasang PWA.

## 4. Membuat akun dosen
Semua pendaftaran awalnya `mahasiswa` (peran tidak bisa diubah dari klien). Setelah dosen mendaftar, jalankan di SQL Editor:
```sql
update public.profiles set role = 'dosen'
 where id = (select id from auth.users where email = 'dosen@kampus.ac.id');
```
Dosen membuat kelas di Dasbor → membagikan **kode kelas** → mahasiswa memasukkannya saat daftar atau di Profil.

## 5. Mengisi konten sendiri
- **Modul & halaman**: tabel `modules` dan `module_chunks` (satu baris = satu halaman/bagian, kolom `page` dipakai untuk sitasi "Modul 2, hal.5").
- **Kuis**: `quiz_questions` (`options` array JSON, `answer` indeks mulai 0).
- **Lab Cek Fakta**: `lab_items` (`errors`: phrase, type = `halusinasi` | `bias` | `tanpa_sumber`, explanation).
Bisa lewat Table Editor Supabase atau impor CSV.

## Struktur
```
api/ai.js            Tutor AI (answer + verify), memeriksa JWT Supabase
src/pages/           Home, Belajar, ModulDetail, Tutor, Latih, Kuis, Lab, Profil, Dosen, Login
src/lib/             supabase client, auth, api helper, aturan skor/warna
supabase/schema.sql  tabel, fungsi, trigger, RLS
supabase/seed.sql    data contoh
```

## Catatan
- Pencarian materi memakai Postgres full-text (`simple`), cukup untuk MVP tanpa biaya embedding. Jika modul sudah besar,
  ganti `search_chunks` ke pgvector + embedding.
- Aturan warna skor: ≥70 hijau, 50–69 oranye, <50 merah (`src/lib/dimensions.js`).
- Tambahkan pembatasan laju (rate limit) pada `api/ai.js` sebelum dipakai satu angkatan penuh agar biaya API terkendali.
