<p align="left">
  <img src="apps/web/public/brand/pulih-logo-utama.svg" alt="Pulih - Pendamping Untuk Literasi dan Informasi Harian" width="320" />
</p>

# Pulih — Pendamping Untuk Literasi dan Informasi Harian

[![CI](https://github.com/eeqyy/TBC-Ingat-Sehat/actions/workflows/ci.yml/badge.svg)](https://github.com/eeqyy/TBC-Ingat-Sehat/actions/workflows/ci.yml)
[![Live Web](https://img.shields.io/badge/Live%20Web-Vercel-2F6F52?logo=vercel&logoColor=white)](https://ingat-obat-ten.vercel.app)
[![License: MIT](https://img.shields.io/badge/License-MIT-4A6B5B.svg)](LICENSE)
[![Node >=20](https://img.shields.io/badge/Node-%3E%3D20-2F6F52?logo=node.js&logoColor=white)](.nvmrc)

**Live Web App:** https://ingat-obat-ten.vercel.app

**Pulih** (*Pendamping Untuk Literasi dan Informasi Harian*) adalah aplikasi pendamping minum obat dan pemantau kepatuhan pengobatan Tuberkulosis (TBC) selama **180 hari (6 bulan)** yang menghubungkan **Dokter / Tenaga Kesehatan Puskesmas**, **Pasien TBC**, dan **Pengawas Menelan Obat (PMO / Keluarga)** secara real-time.

Aplikasi ini dirancang lintas platform dengan **1 akun terpadu** yang dapat digunakan melalui **Web App** (termasuk pengguna iOS, Android, dan desktop tanpa perlu instalasi) maupun **Aplikasi Mobile Android** (Expo / React Native).

> **Disclaimer Medis:** Pulih adalah alat bantu literasi, pengingat jadwal, dan pencatatan kepatuhan harian. Aplikasi ini **tidak menghitung, menentukan, atau mengubah dosis obat secara otomatis**. Seluruh jadwal dan catatan medis berasal dari input dokter atau petugas Puskesmas.

---

## 1. Tentang Aplikasi & Fitur Utama

Pulih dibagi menjadi tiga portal yang saling tersinkronisasi melalui Supabase Realtime:

1. **Dashboard Dokter / Puskesmas (`/doctor`)**
   - Mencari pasien berdasarkan **NIK (16 digit)**, **ID Pasien (`IO-XXXXXX`)**, atau **Nama**.
   - Mengatur jadwal pengobatan dua fase (**Fase Intensif** dan **Fase Lanjutan**), durasi hari (standar 180 hari), jam minum obat, catatan dokter, serta kontak & lokasi Puskesmas.
   - Memantau tingkat kepatuhan pasien dan mengekspor laporan ringkas ke CSV.
2. **Portal Pasien TBC (`/patient`)**
   - Melihat jadwal minum obat harian yang ditetapkan dokter dengan tombol konfirmasi besar dan jelas.
   - Memantau progres **Kalender 180 Hari**, streak kepatuhan, dan **26 Lencana Mingguan**.
   - Memutar pengingat suara lembut (Bahasa Indonesia & Basa Sunda), melihat maskot paru-paru interaktif, serta menonton video edukasi singkat (30–60 detik).
   - Menambahkan **PMO / Keluarga** melalui email, kode undangan 6 karakter, atau QR Code agar jadwal otomatis tersinkronisasi.
3. **Portal PMO / Keluarga (`/pmo`)**
   - Terhubung ke satu atau lebih pasien melalui kode undangan / QR Code.
   - Melihat status minum obat hari ini secara real-time dan menerima status eskalasi jika pasien belum minum obat melewati **15 menit** dan **30 menit**.
   - Menyediakan tombol cepat **Telepon** dan **WhatsApp** (templat pesan hangat bebas stigma dalam Bahasa Indonesia & Basa Sunda) untuk mengingatkan pasien.

---

## 2. Cara Mengakses Aplikasi Web

### A. Akses Langsung (Online — Tanpa Instalasi)
Buka di browser HP (Android/iOS) atau laptop/PC:

- **Beranda:** https://ingat-obat-ten.vercel.app
- **Masuk (Login):** https://ingat-obat-ten.vercel.app/login
- **Daftar Akun Pasien / PMO:** https://ingat-obat-ten.vercel.app/register
- **Tentang, Disclaimer Medis & Kredit Tim:** https://ingat-obat-ten.vercel.app/about

Setelah masuk di `/login`, sistem otomatis mengarahkan akun ke portal sesuai perannya:
- Akun **Dokter** → `/doctor`
- Akun **Pasien** → `/patient`
- Akun **PMO** → `/pmo`

### B. Alur Penggunaan Baru
1. **Pasien** mendaftar di `/register` dengan memilih peran **Pasien** dan mengisi **NIK (16 digit)**, lalu otomatis memperoleh **ID Pasien (`IO-XXXXXX`)**.
2. **Dokter** masuk ke `/doctor`, mencari pasien lewat NIK / ID Pasien / Nama, lalu menetapkan jadwal minum obat 180 hari dan catatan medis.
3. **Keluarga / PMO** mendaftar di `/register` dengan peran **PMO**, lalu menautkan akun ke pasien lewat kode undangan 6 karakter, QR Code, atau email. Jadwal pasien otomatis tersinkronisasi di akun PMO.

---

## 3. Akun Demo Siap Pakai

Untuk mencoba langsung tanpa mendaftar ulang, masuk melalui **https://ingat-obat-ten.vercel.app/login** menggunakan kredensial berikut:

| Peran | Email | Password | Keterangan Data Demo | Portal |
| :--- | :--- | :--- | :--- | :--- |
| **Dokter** | `dokter@ingatobat.id` | `DokterIngatObat2026!` | `dr. Rina Kartika (Puskesmas Garut)` | `/doctor` |
| **Pasien** | `pasien@ingatobat.id` | `PasienIngatObat2026!` | `Budi Santoso` · NIK `3205011205750001` · ID `IO-KDXXQB` · Jadwal 180 hari (Hari ke-14, Fase Intensif, jam `07:00`) | `/patient` |
| **PMO (Keluarga)** | `pmo@ingatobat.id` | `PmoIngatObat2026!` | `Siti Aminah` (terhubung aktif sebagai **Istri** dari Budi Santoso) | `/pmo` |

> **Tips Uji Cepat:** Buka dua jendela browser (atau mode Incognito) — login sebagai **Pasien** di jendela pertama dan **PMO** atau **Dokter** di jendela kedua, lalu ubah jadwal dari Dokter atau konfirmasi minum obat dari Pasien untuk melihat sinkronisasi real-time.

---

## 4. Struktur Direktori Repositori

```text
.
├── .github/                  # GitHub Actions CI & Pull Request template
├── apps/
│   ├── web/                  # Next.js App Router (Landing, Login/Register, Dokter, Pasien, PMO, Tentang)
│   └── mobile/               # Expo Router Android Native (Pasien & PMO, Offline Audio, Notifikasi Lokal)
├── packages/
│   └── shared/               # Domain types, Zod schemas, jadwal 180 hari, badge, QR parser, Supabase helpers
├── supabase/
│   ├── migrations/           # Skema tabel, RLS, trigger autentikasi, dan RPC aman
│   ├── functions/            # Supabase Edge Function `escalation-cron` (menit 15, menit 30, tutup hari)
│   └── seed.sql              # Data awal 3 video edukasi & 3 akun demo (Dokter, Pasien, PMO)
├── scripts/
│   └── generate-placeholder-audio.mjs  # Generator 6 file WAV placeholder untuk web & mobile
├── docs/
│   └── superpowers/          # Spesifikasi desain & rencana implementasi teknis
├── CONTRIBUTING.md           # Panduan kontribusi & alur PR
├── SECURITY.md               # Kebijakan keamanan, RLS, dan batasan medis
├── LICENSE                   # Lisensi MIT
├── package.json              # Root workspace scripts (`dev:web`, `build:web`, `test`, `typecheck`, `verify`)
├── pnpm-workspace.yaml       # Konfigurasi pnpm monorepo
└── tsconfig.base.json        # Konfigurasi dasar TypeScript
```

---

## 5. Panduan Instalasi & Pengembangan Lokal

### Prasyarat
- **Node.js** `>= 20`
- **pnpm** (workspace package manager)
- Akun & proyek **Supabase**
- Untuk Mobile: aplikasi **Expo Go** di Android atau akun **Expo (EAS)** untuk build `.apk`

### A. Instalasi Dependensi
```bash
pnpm install
```

### B. Setup Database Supabase
1. Buat proyek di [Supabase Dashboard](https://supabase.com/dashboard).
2. Jalankan migrasi SQL secara berurutan di **SQL Editor** (atau via `supabase db push`):
   - `supabase/migrations/202612110001_initial_schema.sql`
   - `supabase/migrations/202612110002_rls_and_rpcs.sql`
3. Jalankan `supabase/seed.sql` untuk mengisi 3 materi video edukasi beserta akun demo **Dokter**, **Pasien**, dan **PMO**.
4. *(Disarankan untuk showcase)* Nonaktifkan **Confirm email** di **Authentication → Providers → Email** agar akun Pasien/PMO baru dapat langsung masuk setelah mendaftar.
5. *(Opsional untuk eskalasi otomatis terjadwal)* Deploy Edge Function `supabase/functions/escalation-cron` dan atur secret `CRON_SECRET`:
   ```bash
   supabase functions deploy escalation-cron
   supabase secrets set CRON_SECRET="isi-secret-acak-yang-kuat"
   ```

### C. Konfigurasi Environment Variables
1. **Web (`apps/web/.env.local`)** — salin dari `apps/web/.env.example`:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
   ```
2. **Mobile (`apps/mobile/.env`)** — salin dari `apps/mobile/.env.example`:
   ```env
   EXPO_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
   EXPO_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
   EXPO_PUBLIC_WEB_URL=https://ingat-obat-ten.vercel.app
   ```

### D. Menjalankan Aplikasi Lokal
```bash
# Menjalankan Web App di http://localhost:3000
pnpm --filter web dev

# Menjalankan Mobile App (Expo Go Android)
pnpm --filter mobile start
```

### E. Build & Deploy
- **Web (Vercel):** Hubungkan repositori dengan **Root Directory** `apps/web`, tambahkan `NEXT_PUBLIC_SUPABASE_URL` & `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Uji build lokal dengan `pnpm --filter web build`.
- **Android `.apk` (EAS Preview):**
  ```bash
  cd apps/mobile
  eas build -p android --profile preview
  ```

---

## 6. Peta Penggantian Aset Multimedia (Tim Kelompok 1)

Seluruh jalur aset disiapkan agar tim multimedia dapat mengganti aset placeholder dengan karya final tanpa mengubah logika aplikasi.

### A. Audio Engineer (`Rizki Dzulfikar Al-qatiri - 2406118`)
Ada **6 file audio** yang digunakan identik di Web dan Android Native:

| Nama File | Fungsi | Lokasi Web | Lokasi Mobile (Offline Bundle) |
| :--- | :--- | :--- | :--- |
| `alarm_gentle.wav` | Nada pengingat lembut menit ke-0 & ke-30 | `apps/web/public/media/audio/alarm_gentle.wav` | `apps/mobile/assets/audio/alarm_gentle.wav` |
| `vo_remind_id.wav` | Voice-over pengingat Bahasa Indonesia | `apps/web/public/media/audio/vo_remind_id.wav` | `apps/mobile/assets/audio/vo_remind_id.wav` |
| `vo_remind_su.wav` | Voice-over pengingat Basa Sunda | `apps/web/public/media/audio/vo_remind_su.wav` | `apps/mobile/assets/audio/vo_remind_su.wav` |
| `vo_praise_id.wav` | Voice-over apresiasi setelah minum obat (ID) | `apps/web/public/media/audio/vo_praise_id.wav` | `apps/mobile/assets/audio/vo_praise_id.wav` |
| `vo_praise_su.wav` | Voice-over apresiasi setelah minum obat (Sunda) | `apps/web/public/media/audio/vo_praise_su.wav` | `apps/mobile/assets/audio/vo_praise_su.wav` |
| `sfx_confirm.wav` | Efek suara konfirmasi tombol | `apps/web/public/media/audio/sfx_confirm.wav` | `apps/mobile/assets/audio/sfx_confirm.wav` |

- Ekspor rekaman final dalam format `.wav` dengan nama persis seperti tabel di atas lalu timpa kedua folder.
- Untuk regenerasi WAV placeholder kapan saja: `node scripts/generate-placeholder-audio.mjs`.

### B. Animator 2D (`Naupal Nahban - 2406119`)
Maskot paru-paru 2D memiliki 3 state ekspresi (`idle`, `remind_wave`, `celebrate_thumbs_up`) pada:
- **Web:** `apps/web/src/components/LungMascot.tsx`
- **Mobile:** `apps/mobile/src/components/LungMascotNative.tsx`

### C. Videografer (`Naupal Nahban - 2406119`)
Simpan 3 video edukasi mikro (30–60 detik, 1080p MP4 + subtitle `.id.vtt` + thumbnail `.jpg`) ke `apps/web/public/media/videos/`:
1. `edu-pengobatan-tuntas.mp4`, `.id.vtt`, `.jpg`
2. `edu-efek-ringan.mp4`, `.id.vtt`, `.jpg`
3. `edu-peran-pmo.mp4`, `.id.vtt`, `.jpg`

---

## 7. Skenario Demo Showcase (*ITG Peduli TBC*)

1. **Siapkan 3 perangkat / tab:** Laptop **Dokter** (`dokter@ingatobat.id`), HP/Tab **Pasien** (`pasien@ingatobat.id`), dan HP/Tab **PMO** (`pmo@ingatobat.id`).
2. **Atur Jadwal dari Dokter:** Di `/doctor`, cari pasien `Budi Santoso` (NIK `3205011205750001` atau kode `IO-KDXXQB`), ubah jam/catatan dokter, lalu simpan — jadwal langsung diperbarui di layar Pasien & PMO.
3. **Simulasi Eskalasi (`0 → 15 → 30 Menit`):** Di layar Pasien, jalankan **Mode Simulasi Demo (Showcase)** untuk memicu alarm lembut, voice-over pengingat, dan banner **Perlu Perhatian (Lewat 30 Menit)** lengkap dengan tombol Telepon & WhatsApp di layar PMO.
4. **Konfirmasi Minum Obat:** Tekan tombol konfirmasi di layar Pasien → maskot merayakan, suara apresiasi berputar, dan status di layar PMO langsung berubah menjadi **Sudah Minum**.
5. **Reset Demo:** Klik **Reset Demo** setelah presentasi agar baris simulasi (`is_demo = true`) terhapus tanpa memengaruhi data kepatuhan 180 hari.

---

## 8. Verifikasi & Pengujian Monorepo

Jalankan satu perintah berikut dari root monorepo (identik dengan pipeline GitHub Actions CI):

```bash
pnpm run verify
```

Atau jalankan masing-masing paket secara terpisah:

```bash
pnpm --filter @ingat-obat/shared test
pnpm --filter web test
pnpm --filter mobile test
pnpm -r typecheck
pnpm --filter web build
```

Lihat juga [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md), dan [LICENSE](LICENSE).

---

## 9. Kredit Tim Pengembang (Kelompok 1)

Mata Kuliah Sistem Multimedia — *ITG Peduli TBC* (Subtema Pengobatan):

- **Rio Cahya Ramadhan** (`2406077`) — Project Manager & Riset (Ketua Kelompok)
- **Moch Rasky Putra Softiawan** (`2406083`) — Penulis Naskah
- **Nabil Fawwaz Safaat** (`2406079`) — Desainer Grafis / UI
- **Ficky Malvialudin** (`2406082`) — Programmer
- **Rizki Dzulfikar Al-qatiri** (`2406118`) — Audio Engineer
- **Naupal Nahban** (`2406119`) — Animator / Videografer
