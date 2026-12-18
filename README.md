# INGAT OBAT (ITG Peduli TBC: Kelompok 1)

Aplikasi pengingat obat dan pendampingan kepatuhan pengobatan Tuberkulosis (TBC) selama 180 hari untuk **Dokter/Tenaga Kesehatan Puskesmas**, **Pasien TBC**, dan **Pengawas Menelan Obat (PMO / Keluarga)**.

> **Disclaimer Medis:** INGAT OBAT adalah alat bantu pengingat jadwal dan pencatatan kepatuhan harian. Aplikasi ini **tidak menghitung, menentukan, atau mengubah dosis obat secara otomatis**. Seluruh jadwal dan catatan medis berasal dari input dokter atau petugas Puskesmas.

---

## 1. Struktur Monorepo

```text
.
├── apps/
│   ├── web/                  # Next.js App Router (Dokter Dashboard, Web Pasien, Web PMO, Tentang)
│   └── mobile/               # Expo Router Android Native (Pasien & PMO, Offline Audio, Notifikasi Lokal)
├── packages/
│   └── shared/               # Domain types, Zod schemas, jadwal 180 hari, badge, QR parser, Supabase helpers
├── supabase/
│   ├── migrations/           # Skema tabel, RLS, dan RPC aman (link PMO, trigger demo, reset demo, cron)
│   ├── functions/            # Supabase Edge Function `escalation-cron` (menit 15, menit 30, tutup hari)
│   └── seed.sql              # Data awal 3 video edukasi & akun dokter demo
├── scripts/
│   └── generate-placeholder-audio.mjs  # Generator 6 file WAV placeholder untuk web & mobile
├── package.json              # Root scripts (`test`, `typecheck`)
└── pnpm-workspace.yaml
```

---

## 2. Prasyarat & Instalasi Awal

- **Node.js** `>= 20`
- **pnpm** (workspace package manager)
- Akun & proyek **Supabase** (gratis / cloud)
- Untuk Mobile: aplikasi **Expo Go** di Android atau akun **Expo (EAS)** untuk build `.apk`

Install seluruh dependensi monorepo dari root:

```bash
pnpm install
```

---

## 3. Setup Supabase & Environment Variables

### A. Migrasi Database & Seed Data

1. Buat proyek baru di [Supabase Dashboard](https://supabase.com/dashboard).
2. Jalankan migrasi SQL secara berurutan (lewat **SQL Editor** di Supabase Dashboard atau `supabase db push`):
   - `supabase/migrations/202612110001_initial_schema.sql`
   - `supabase/migrations/202612110002_rls_and_rpcs.sql`
3. Jalankan `supabase/seed.sql` di SQL Editor. Script ini bersifat idempotent dan otomatis mengisi:
   - 3 materi video pada tabel `education_videos`
   - Akun Dokter demo siap pakai:
     - **Email:** `dokter@ingatobat.id`
     - **Password:** `DokterIngatObat2026!`
4. **Matikan Verifikasi Email untuk Onboarding Showcase Instan:**
   - Buka **Authentication -> Providers -> Email** di Supabase Dashboard.
   - Nonaktifkan opsi **Confirm email**.
   - Dengan demikian, pasien dan PMO baru dapat langsung masuk setelah mendaftar tanpa menunggu email konfirmasi.
5. **Aktifkan Supabase Realtime:**
   - Pastikan publikasi `supabase_realtime` mencakup tabel `treatment_schedules`, `medication_logs`, dan `pmo_links` (sudah disiapkan pada migrasi; verifikasi di **Database -> Publications** bila diperlukan).

### B. Deploy Edge Function `escalation-cron`

Fungsi `supabase/functions/escalation-cron/index.ts` memanggil RPC `public.evaluate_medication_schedules()` dengan `SUPABASE_SERVICE_ROLE_KEY` agar pengingat menit ke-15, eskalasi PMO menit ke-30, dan penutupan jadwal harian tengah malam WIB tetap berjalan meski ponsel pasien mati atau offline.

1. Deploy fungsi melalui Supabase CLI:
   ```bash
   supabase functions deploy escalation-cron
   ```
2. Atur secret `CRON_SECRET` di Supabase Edge Function Secrets:
   ```bash
   supabase secrets set CRON_SECRET="isi-secret-acak-yang-kuat"
   ```
   *(Catatan: `SUPABASE_URL` dan `SUPABASE_SERVICE_ROLE_KEY` otomatis tersedia di runtime Supabase Edge Functions. Pemanggilan endpoint wajib menyertakan header `x-cron-secret: <CRON_SECRET>`.)*
3. Jadwalkan pemanggilan HTTP `POST` ke URL Edge Function setiap 1 sampai 5 menit (misalnya via Supabase Cron / `pg_cron` + `pg_net` atau cron eksternal) dengan header `x-cron-secret`.

### C. Konfigurasi File `.env`

1. **Web (`apps/web/.env.local`)** - salin dari `apps/web/.env.example`:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
   ```
2. **Mobile (`apps/mobile/.env`)** - salin dari `apps/mobile/.env.example`:
   ```env
   EXPO_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
   EXPO_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
   EXPO_PUBLIC_WEB_URL=https://ingat-obat.vercel.app
   ```
   *(Arahkan `EXPO_PUBLIC_WEB_URL` ke URL Vercel produksi atau URL lokal Anda agar tautan Dashboard Dokter dan video edukasi mengarah ke server web yang aktif.)*

---

## 4. Menjalankan Web (`apps/web`) & Deploy ke Vercel

### Menjalankan Lokal

```bash
pnpm --filter web dev
```

Buka `http://localhost:3000`:
- `/` - Halaman utama & pilihan peran
- `/login` & `/register` - Masuk / Daftar akun Pasien dan PMO
- `/doctor` - Dashboard Dokter & Tenaga Kesehatan
- `/patient` - Aplikasi Web Pasien
- `/pmo` - Aplikasi Web PMO
- `/about` - Tentang, Disclaimer Medis, Tim Kelompok 1, & Kredit

### Build & Deploy ke Vercel

1. Hubungkan repositori ke Vercel.
2. Pada pengaturan proyek Vercel:
   - **Root Directory:** `apps/web`
   - **Install Command (dari root monorepo jika otomatis terdeteksi):** `pnpm install`
   - **Environment Variables:** tambahkan `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
   - `apps/web/next.config.ts` sudah mengaktifkan `transpilePackages: ['@ingat-obat/shared']`.
3. Uji build produksi secara lokal sebelum deploy:
   ```bash
   pnpm --filter web build
   ```

---

## 5. Menjalankan Mobile (`apps/mobile`) & Build Android `.apk`

### Menjalankan di Expo Go (Android)

1. Pastikan `apps/mobile/.env` sudah terisi kredensial Supabase yang valid.
2. Jalankan Metro bundler:
   ```bash
   pnpm --filter mobile start
   ```
3. Pindai QR dari aplikasi **Expo Go** di perangkat Android.
4. Catatan:
   - Pemutaran 6 audio pengingat dan pujian (`expo-audio`) berjalan 100% offline dari aset bundel lokal.
   - Pemindai QR (`expo-camera`) membutuhkan izin kamera pada perangkat.

### Build Android `.apk` dengan EAS (`preview` profile)

Konfigurasi `apps/mobile/eas.json` sudah menyiapkan profil `preview` dengan `android.buildType: "apk"` dan package ID `id.itg.ingatobat` pada `apps/mobile/app.json`.

1. Install dan masuk EAS CLI:
   ```bash
   npm install -g eas-cli
   eas login
   ```
2. Jalankan build `.apk` dari direktori `apps/mobile`:
   ```bash
   cd apps/mobile
   eas build -p android --profile preview
   ```
3. Setelah selesai, unduh file `.apk` dari tautan dashboard EAS untuk dipasang langsung di HP Android saat showcase.

---

## 6. Peta Penggantian Aset Multimedia (Tim Kelompok 1)

Seluruh jalur aset sudah disiapkan agar anggota tim multimedia dapat mengganti aset placeholder dengan karya final tanpa merombak logika aplikasi.

### A. Audio Engineer (`Rizki Dzulfikar Al-qatiri - 2406118`)

Ada **6 file audio** yang digunakan secara identik di Web dan Android Native:

| Nama File | Fungsi | Lokasi Web | Lokasi Mobile (Offline Bundle) |
| :--- | :--- | :--- | :--- |
| `alarm_gentle.wav` | Nada pengingat lembut menit ke-0 & ke-30 | `apps/web/public/media/audio/alarm_gentle.wav` | `apps/mobile/assets/audio/alarm_gentle.wav` |
| `vo_remind_id.wav` | Voice-over pengingat Bahasa Indonesia | `apps/web/public/media/audio/vo_remind_id.wav` | `apps/mobile/assets/audio/vo_remind_id.wav` |
| `vo_remind_su.wav` | Voice-over pengingat Basa Sunda | `apps/web/public/media/audio/vo_remind_su.wav` | `apps/mobile/assets/audio/vo_remind_su.wav` |
| `vo_praise_id.wav` | Voice-over apresiasi setelah minum obat (ID) | `apps/web/public/media/audio/vo_praise_id.wav` | `apps/mobile/assets/audio/vo_praise_id.wav` |
| `vo_praise_su.wav` | Voice-over apresiasi setelah minum obat (Sunda) | `apps/web/public/media/audio/vo_praise_su.wav` | `apps/mobile/assets/audio/vo_praise_su.wav` |
| `sfx_confirm.wav` | Efek suara konfirmasi tombol | `apps/web/public/media/audio/sfx_confirm.wav` | `apps/mobile/assets/audio/sfx_confirm.wav` |

- **Cara Ganti Paling Mudah (Tanpa Ubah Kode):** Ekspor rekaman final dalam format `.wav` dengan nama persis seperti tabel di atas, lalu timpa kedua folder (`apps/web/public/media/audio/` dan `apps/mobile/assets/audio/`).
- **Jika Menggunakan `.mp3`:** Simpan file `.mp3` ke kedua folder tersebut, lalu perbarui ekstensi pada `AUDIO_MANIFEST` di `packages/shared/src/media.ts` dan `AUDIO_ASSET_SOURCES` di `apps/mobile/src/services/audio.ts`.
- Untuk membuat ulang file WAV placeholder kapan saja: `node scripts/generate-placeholder-audio.mjs`.

### B. Animator 2D (`Naupal Nahban - 2406119`)

Maskot paru-paru 2D memiliki **3 state ekspresi** yang didefinisikan pada `MASCOT_STATES` di `packages/shared/src/media.ts`:
- `idle` (tenang & siap mendampingi)
- `remind_wave` (melambai ramah mengingatkan jadwal obat)
- `celebrate_thumbs_up` (mengacungkan jempol merayakan konfirmasi)

Titik integrasi komponen maskot:
- **Web:** `apps/web/src/components/LungMascot.tsx`
- **Mobile:** `apps/mobile/src/components/LungMascotNative.tsx`

Untuk mengganti ilustrasi bawaan dengan SVG final atau animasi Lottie, perbarui kedua komponen tersebut mengikuti prop `state: MascotState`.

### C. Videografer (`Naupal Nahban - 2406119`)

Terdapat **3 video edukasi mikro (durasi 30-60 detik, 1080p MP4 + subtitle Bahasa Indonesia `.id.vtt` + thumbnail `.jpg`)** yang merujuk pada `DEFAULT_EDUCATION_VIDEOS` di `packages/shared/src/media.ts` dan `supabase/seed.sql`:

Simpan file final ke folder `apps/web/public/media/videos/`:

1. `edu-pengobatan-tuntas.mp4`, `edu-pengobatan-tuntas.id.vtt`, `edu-pengobatan-tuntas.jpg`
2. `edu-efek-ringan.mp4`, `edu-efek-ringan.id.vtt`, `edu-efek-ringan.jpg`
3. `edu-peran-pmo.mp4`, `edu-peran-pmo.id.vtt`, `edu-peran-pmo.jpg`

*(Jika video dihosting pada CDN/Supabase Storage eksternal, perbarui kolom `video_url`, `subtitle_vtt_url`, dan `thumbnail_url` di tabel `education_videos`.)*

---

## 7. Skenario Demo Showcase (*ITG Peduli TBC*)

Skenario ini dirancang untuk demonstrasi langsung lintas perangkat tanpa merusak persentase kepatuhan nyata pasien.

### Persiapan Perangkat (3 Peran)
1. **Laptop Dokter (Web):** Buka `/login` dan masuk dengan akun dokter demo (`dokter@ingatobat.id` / `DokterIngatObat2026!`) untuk mengakses `/doctor`.
2. **HP 1 - Pasien (Android App / Web):** Daftar akun baru dengan peran **Pasien**, isi nomor WhatsApp aktif (untuk demo tombol Telepon & WA dari PMO), lalu masuk ke beranda Pasien.
3. **HP 2 - PMO / Keluarga (Android App / Web):** Daftar akun baru dengan peran **PMO (Keluarga/Pendamping)**, lalu masuk ke tab **Hubungkan** (Mobile) atau `/pmo` (Web).

### Urutan Demo Langkah demi Langkah
1. **Tautkan Pasien dan PMO (2 Arah):**
   - Di HP Pasien, buka tab **PMO** untuk melihat **Kode Undangan 6 Karakter** dan **QR Undangan**.
   - Di HP PMO, buka tab **Hubungkan**, klik **Pindai QR Undangan Pasien** (atau ketik kode 6 karakter) untuk menautkan pasien.
2. **Dokter Mengatur Jadwal (Realtime):**
   - Di Laptop Dokter (`/doctor`), pilih pasien tersebut (atau cari dengan ID pasien `IO-...`), atur jam minum obat (misalnya `07:00`), catatan dokter, dan nama/telepon Puskesmas, lalu simpan.
   - Tunjukkan ke audiens bahwa jadwal dan catatan dokter **langsung muncul** di layar Beranda Pasien dan Beranda PMO.
3. **Simulasi Eskalasi Lintas Perangkat (`0 -> 15 -> 30 Menit`):**
   - Di HP Pasien, buka tab **Pengaturan -> Mode Simulasi Demo (Showcase)**.
   - Klik **Menit ke-0 (Alarm)**: suara alarm lembut berbunyi dan maskot paru-paru melambai mengingatkan.
   - Klik **Menit ke-15 (Pengingat 2)**: suara pengingat lembut (Bahasa Indonesia atau Basa Sunda sesuai pilihan bahasa) berbunyi.
   - Klik **Menit ke-30 (Eskalasi PMO)**: lihat HP PMO! Dalam hitungan detik lewat Supabase Realtime, muncul banner **"Perlu Perhatian (Lewat 30 Menit)"** lengkap dengan tombol **Telepon Pasien**, **WhatsApp (Bahasa Indonesia)**, dan **WhatsApp (Basa Sunda)** bernada hangat bebas stigma.
4. **Konfirmasi Obat & Suara Apresiasi:**
   - Di HP Pasien, buka tab **Beranda** lalu tekan **Minum Obat Sekarang** (atau **Tandai Diminum (Demo)** di pengaturan demo).
   - Maskot berubah ke mode **celebrate_thumbs_up**, suara apresiasi berputar, dan status di layar PMO langsung berubah menjadi **Sudah Minum**.
5. **Reset Demo Setelah Presentasi:**
   - Di HP Pasien pada **Pengaturan -> Mode Simulasi Demo (Showcase)**, klik **Reset Demo**.
   - Seluruh baris simulasi (`is_demo = true`) terhapus bersih sehingga **Kalender 180 Hari** dan **26 Lencana Mingguan** tetap akurat.

---

## 8. Verifikasi & Pengujian Monorepo

Jalankan perintah berikut dari root monorepo untuk memastikan seluruh paket lulus uji:

```bash
pnpm --filter @ingat-obat/shared test
pnpm --filter web test
pnpm --filter mobile test
pnpm -r typecheck
pnpm --filter web build
```

---

## 9. Kredit Tim Pengembang (Kelompok 1)

Mata Kuliah Sistem Multimedia - *ITG Peduli TBC* (Subtema Pengobatan):

- **Rio Cahya Ramadhan** (`2406077`) : Project Manager & Riset (Ketua Kelompok)
- **Moch Rasky Putra Softiawan** (`2406083`) : Penulis Naskah
- **Nabil Fawwaz Safaat** (`2406079`) : Desainer Grafis / UI
- **Ficky Malvialudin** (`2406082`) : Programmer
- **Rizki Dzulfikar Al-qatiri** (`2406118`) : Audio Engineer
- **Naupal Nahban** (`2406119`) : Animator / Videografer
