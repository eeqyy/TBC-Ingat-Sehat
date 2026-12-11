# Design Document: INGAT OBAT — Sahabat Pendamping Pengobatan TBC

**Tanggal:** 2026-12-11  
**Status:** Revisi Final Pasca-Audit (Menunggu Persetujuan Pengguna)  
**Referensi Awal:** `PROPOSAL KONSEP PROYEK MULTIMEDIA.docx` (Kelompok 1, Mata Kuliah Sistem Multimedia — ITG Peduli TBC)

---

## 1. Tujuan & Mengapa Aplikasi Ini Dibangun (Intent & Why)

Pengobatan Tuberkulosis (TBC) menuntut kedisiplinan penuh minimal 6 bulan (180 hari) tanpa terputus. Pasien di lapangan kerap lupa jadwal harian, merasa bosan, atau cemas menghadapi efek samping ringan di minggu-minggu awal. Putus obat memicu risiko TBC Resistan Obat (TB-RO) yang jauh lebih sulit disembuhkan.

**INGAT OBAT** dirancang sebagai sistem pendamping minum obat berbasis multimedia yang ramah bagi semua usia (termasuk lansia), menggabungkan:
1. **Kendali medis oleh Dokter/Pemeriksa** melalui Web Dashboard untuk menetapkan jadwal langsung ke akun pasien saat pemeriksaan (sehingga pasien/lansia tidak perlu repot atau salah menginput jadwal sendiri).
2. **Pendampingan harian bebas stigma bagi Pasien** melalui aplikasi mobile (Android) dan web (untuk iOS/browser) dengan integrasi 5 elemen multimedia (teks, grafis ramah lansia, audio Bahasa Indonesia & Sunda, animasi maskot paru-paru 2D, dan video edukasi mikro 1080p).
3. **Pengawasan suportif oleh PMO (Keluarga/Saudara/Kerabat)** yang otomatis berbagi jadwal yang sama dengan pasien dan menerima tanda perhatian eskalasi apabila pasien belum mengonfirmasi minum obat.

Aplikasi ini juga akan dipresentasikan langsung pada acara showcase **ITG Peduli TBC** (Garut).

---

## 2. Sasaran, Non-Goals, & Anti-Goals

### Goals
* **1 Akun Lintas Platform:** Satu akun pengguna dapat digunakan untuk login di Mobile App (Android) maupun Web App (iOS/browser) dengan data yang tersinkronisasi *real-time*.
* **Pengaturan Jadwal oleh Dokter saat Pemeriksaan:** Dokter mencari akun pasien lewat **ID Pasien (NIK atau ID unik lainnya)**, mengklik nama pasien, dan langsung menetapkan jadwal pengobatan (durasi hari, fase intensif/lanjutan, jam minum obat, catatan dokter).
* **Monitoring Kepatuhan di Dashboard Dokter:** Dokter melihat ringkasan dan detail kepatuhan seluruh pasien (status hari ini, progres 180 hari, pasien terlambat/terlewat).
* **Sinkronisasi Pasien ↔ PMO:** Pasien dapat menghubungkan akun PMO yang sudah dibuat melalui pencarian email, kode referral/undangan, atau QR code sehingga jadwal & status minum obat langsung terbagi otomatis.
* **Pengingat Berjenjang & Eskalasi:** Pengingat lembut menit ke-0, pengingat kedua menit ke-15, dan eskalasi perhatian ke tampilan PMO pada menit ke-30 bila belum ada konfirmasi.
* **Integrasi 5 Elemen Multimedia:** Teks terstruktur, UI ramah lansia + badge mingguan, audio (alarm lembut, voice-over Indonesia & Sunda, SFX positif), animasi maskot paru-paru 2D, dan video edukasi mikro 30–60 detik (1080p MP4 + subtitle Indonesia).
* **Rujukan Puskesmas:** Tombol pintas rujukan ke Puskesmas jika pasien merasakan keluhan.
* **Siap Demo Showcase:** Menyediakan mekanisme simulasi eskalasi (0→15→30 menit) agar alur lengkap dapat diperagakan dalam beberapa detik saat presentasi tanpa menunggu 30 menit sungguhan.

### Non-Goals
* **Bukan Sistem Rekam Medis Elektronik (EMR/SIMPUS) penuh** dan tidak terintegrasi langsung dengan API SATUSEHAT/SITB pemerintah.
* **Bukan Penentu Dosis / Diagnosa Otomatis:** Aplikasi tidak menghitung, menentukan, atau mengubah dosis obat secara otomatis. Seluruh jadwal dan catatan berasal dari input dokter/pemeriksa.
* **Bukan Aplikasi Native iOS (App Store/IPA):** Pengguna iOS dilayani sepenuhnya melalui Web App yang responsif di Safari/browser.
* **Bukan Platform Chat Medis Lengkap:** Komunikasi PMO ke pasien atau pasien ke Puskesmas memanfaatkan pintasan panggilan/WhatsApp/peta, bukan membangun sistem chat dari nol.

### Anti-Goals (Kegagalan Meski Secara Teknis Jalan)
* **Antarmuka rumit bagi lansia:** Font kecil, kontras rendah, tombol terlalu rapat, atau banyak langkah untuk konfirmasi minum obat.
* **Nada menghakimi/menakuti:** Notifikasi atau pesan yang terasa memarahi pasien atau menimbulkan stigma TBC.
* **Multimedia sekadar tempelan:** Audio, animasi maskot, atau video gagal dimuat, tidak selaras dengan alur minum obat, atau membuat aplikasi berat/macet di HP Android kelas menengah-bawah.
* **Eskalasi PMO gagal saat HP pasien mati:** Deteksi menit ke-30 tidak boleh bergantung pada timer di HP pasien. Evaluasi keterlambatan wajib berjalan di server agar status `escalated_30` tetap tercatat dan langsung muncul di aplikasi/web PMO (via Realtime) meskipun HP pasien mati atau offline.

---

## 3. Batasan & Kondisi Lingkungan (Constraints)

* **Batasan Medis:** Aplikasi berfungsi sebagai pengingat jadwal dan pencatat kepatuhan sesuai arahan dokter/petugas Puskesmas. Harus mencantumkan disclaimer medis yang jelas pada layar awal/tentang aplikasi.
* **Lingkungan Pengembangan Lokal Saat Ini:** macOS dengan Node.js (`v26.13.1`), `npm`, `pnpm`, dan `npx` sudah tersedia; **Java (JDK), Android SDK, dan Flutter belum terpasang**. Build `.apk` Android dirancang menggunakan **Expo EAS Build (cloud)** sehingga tidak terhambat ketiadaan Android Studio lokal, dan pengujian cepat menggunakan **Expo Go**.
* **Aset Multimedia Tim:** Rekaman suara final (Audio Engineer), ilustrasi/animasi final (Animator), dan video 1080p final (Videografer) diproduksi paralel oleh anggota tim lain. Aplikasi harus siap dijalankan menggunakan **aset placeholder yang rapi & terstruktur** (folder/manifest aset yang jelas) sehingga aset final tim bisa langsung menggantikan placeholder tanpa ubah kode inti.
* **Hak Cipta & Atribusi:** Menyediakan halaman Kredit/Atribusi di aplikasi untuk mencantumkan karya orisinal tim dan sumber aset *Creative Commons* serta referensi Kemenkes RI (TOSS TBC), WHO, dan Dinkes Garut.

---

## 4. Pendekatan Arsitektur yang Dipertimbangkan (Approaches)

Tiga pendekatan telah dievaluasi bersama pengguna:

1. **Pendekatan 1 — Web-First + Capacitor Android Wrapper (Next.js + Capacitor + Supabase)**
   * *Konsep:* Satu codebase web untuk Dokter, iOS, dan dibungkus WebView Capacitor menjadi APK Android.
   * *Trade-off:* Hanya 1 codebase UI sehingga lebih cepat dirawat, tetapi tampilan Android tetap berbasis WebView dan build APK butuh setup native Android/CI.
2. **Pendekatan 2 (DIPILIH PENGGUNA) — Monorepo Web + Mobile Native Terpisah (Next.js + React Native/Expo + Supabase)**
   * *Konsep:* Satu backend bersama (Supabase) dan satu monorepo berisi `apps/web` (Next.js untuk Dashboard Dokter + Web App Pasien/PMO bagi pengguna iOS/browser), `apps/mobile` (React Native / Expo untuk aplikasi Android native), dan `packages/shared` (logika bisnis, tipe data, skema validasi, query helper bersama).
   * *Trade-off:* Membutuhkan perawatan 2 lapisan tampilan UI (Web dan React Native), namun memberikan pengalaman **native Android** yang jauh lebih nyaman bagi pasien, mendukung alarm/notifikasi lokal native, kamera QR native, pengujian cepat via Expo Go, serta build `.apk` di cloud lewat EAS Build tanpa perlu Android Studio/JDK di Mac.
3. **Pendekatan 3 — Web App + PWA Penuh Tanpa APK**
   * *Konsep:* Semua pengguna (Android & iOS) mengakses PWA lewat browser tanpa menghasilkan `.apk`.
   * *Trade-off:* Tercepat dibangun, tetapi bukan aplikasi mobile asli dan keterbatasan alarm latar belakang di HP.

**Alasan Pilihan:** Pengguna memilih **Pendekatan 2** agar pasien Android mendapatkan kemudahan dan kenyamanan aplikasi mobile native, pengguna iOS tetap bisa mengakses penuh lewat Web App dengan akun yang sama, dan Dokter memiliki Web Dashboard yang lengkap.

---

## 5. Rancangan Sistem & Fitur (Keputusan Pengguna & Keputusan Builder)

### 5.1 Struktur Monorepo (`pnpm workspaces`)
* `apps/web` — **Next.js (App Router) + TypeScript + Tailwind CSS**
  * **Portal Dokter (`/doctor/*`)**: Layout desktop-first.
  * **Web App Pasien (`/patient/*`)**: Layout mobile-first (khusus pengguna iOS / akses browser).
  * **Web App PMO (`/pmo/*`)**: Layout mobile-first (khusus pengguna iOS / akses browser).
  * **Auth & Informasi (`/login`, `/register`, `/about`)**: Registrasi & login tunggal lintas peran, serta halaman Tentang (Disclaimer Medis & Kredit Atribusi).
* `apps/mobile` — **React Native (Expo SDK + Expo Router) + TypeScript**
  * Fokus untuk **Pasien** dan **PMO** di Android (jika akun Dokter login di mobile app, tampilkan pesan ramah dengan tautan/arahan membuka Web Dashboard Dokter), dilengkapi layar Tentang (Disclaimer Medis & Kredit Atribusi).
  * Integrasi native: `expo-notifications` (alarm menit ke-0 & ke-15), `expo-audio` (alarm + voice-over ID/Sunda + SFX), `expo-video` (video edukasi), `expo-camera` (scan QR tautan PMO).
* `packages/shared` — **TypeScript shared package**
  * Definisi tipe domain & skema validasi (Zod).
  * Logika murni (berbasis zona waktu jadwal, default `Asia/Jakarta`): kalkulasi hari ke-X / total durasi, penentuan Fase Intensif vs Fase Lanjutan, perhitungan lencana (*badge*) mingguan, status kepatuhan & eskalasi (0/15/30 menit), parser payload QR standar, dan format pesan WhatsApp suportif.
  * Supabase client factory & query helpers.

### 5.2 Peran, Akun, & Alur Utama

#### A. Registrasi & Login (1 Akun Lintas Web & Mobile)
* Pengguna mendaftar akun dengan **Nama Lengkap**, **Email**, **Password**, **Nomor HP**, dan memilih peran (**Pasien** atau **PMO**).
* **Registrasi Instan tanpa Verifikasi Email *(Keputusan Builder)*:** Konfirmasi tautan email pada Supabase Auth dinonaktifkan agar pasien (khususnya lansia) langsung aktif dan menerima kartu ID/NIK saat pemeriksaan, serta menghindari batas kuota email bawaan Supabase saat demonstrasi showcase.
* Khusus **Pasien**: wajib mengisi **NIK** (16 digit) saat registrasi — sistem juga secara otomatis membuat **Kode ID Pasien pendek** (misal `IO-240601`) sebagai alternatif pencarian cepat bagi dokter *(Keputusan Builder)*.
* **Akun Dokter / Admin**: dibuat melalui seeding awal / provisioning admin (bukan registrasi bebas publik) agar sembarang orang tidak bisa mendaftar menjadi dokter dan mengubah jadwal pasien *(Keputusan Builder)*.

#### B. Web Dashboard Dokter (`apps/web`) — Model 1 Puskesmas/Klinik Bersama *(Keputusan Pengguna: 3A)*
1. **Cakupan Bersama:** Semua akun dokter yang login dapat mencari pasien mana pun berdasarkan NIK / ID Pasien / nama dan melihat ringkasan kepatuhan bersama (kolom `doctor_id` mencatat dokter terakhir yang memperbarui jadwal).
2. **Ringkasan Dashboard:** Total pasien aktif, persentase kepatuhan hari ini, jumlah pasien yang sudah minum obat / menunggu / tereskalasi hari ini, daftar pasien berisiko (sering terlewat), serta filter/tab **"Menunggu Jadwal"** untuk langsung menemukan pasien baru yang sudah mendaftar tetapi belum memiliki jadwal aktif. *(Seluruh statistik mengecualikan baris demo `is_demo = true`).*
3. **Pencarian Pasien (NIK / ID Pasien / Nama):** Kotak pencarian utama; dokter mengetik NIK atau ID Pasien, melihat hasil cocok, lalu mengklik nama pasien.
4. **Halaman Detail & Pengaturan Jadwal 2 Fase Otomatis *(Keputusan Pengguna: 2A)*:**
   * Dalam satu form, dokter mengatur/memperbarui:
     * Tanggal mulai pengobatan (`start_date`), zona waktu (`timezone`, default `Asia/Jakarta` / WIB), dan total durasi hari (default **180 hari**).
     * **Fase Intensif:** Durasi (default **60 hari / 2 bulan**) + pola minum (`daily` atau `specific_days` beserta hari yang dipilih; default setiap hari).
     * **Fase Lanjutan:** Otomatis berlaku mulai hari ke-`(intensive_days + 1)` hingga `duration_days` (default 120 hari) + pola minum terpisah (`daily` atau `specific_days`, misalnya 3x seminggu Senin–Rabu–Jumat).
     * Jam minum obat (`reminder_times`, default `["07:00"]`, mendukung lebih dari 1 slot jam bila dokter memerlukan).
     * Catatan/instruksi dokter & informasi Puskesmas rujukan (nama, telepon/WhatsApp, link lokasi).
   * Saat disimpan, jadwal lama (jika ada) dinonaktifkan sehingga hanya ada 1 jadwal aktif per pasien, dan jadwal baru **langsung tersinkronisasi real-time** ke aplikasi Pasien dan PMO terkait.
5. **Riwayat & Analitik Kepatuhan Pasien:** Kalender visual kepatuhan per pasien, tabel riwayat minum obat (waktu terjadwal vs waktu konfirmasi), dan daftar PMO yang terhubung ke pasien tersebut.

#### C. Aplikasi Pasien (`apps/mobile` & `apps/web/patient`)
1. **Beranda Ramah Lansia:**
   * Sapaan hangat + **pesan penyemangat harian bebas stigma** + **Maskot Paru-Paru 2D** (berubah ekspresi: idle ramah → melambaikan tangan saat jadwal tiba → tersenyum memberi jempol saat selesai minum obat).
   * Status besar & jelas: *"Hari ke-X dari 180"* + indikator Fase aktif (Intensif / Lanjutan) + **ikon waktu minum obat** (pagi/siang/sore/malam) & jam minum hari ini + catatan dari dokter.
   * Tombol konfirmasi ekstra besar: **"Saya Sudah Minum Obat"**. Setelah ditekan, muncul tombol **"Batalkan (Undo)"** selama **10 detik** untuk mencegah salah tekan oleh lansia; jika diklik, status log dikembalikan ke kondisi waktunya saat itu (`pending`/`reminded_15`/`escalated_30`) dan `taken_at` dihapus.
   * Bila dokter belum mengatur jadwal setelah pasien mendaftar: tampilkan kartu besar berisi **NIK & Kode ID Pasien** (plus QR ID Pasien) dengan instruksi *"Tunjukkan ID ini ke Dokter/Pemeriksa Anda agar jadwal segera diatur"*.
2. **Alarm, Audio Dwi-Bahasa, & Pengingat Berjenjang *(Keputusan Pengguna: 1A)*:**
   * Pilihan bahasa audio di pengaturan: **Bahasa Indonesia** atau **Bahasa Sunda**.
   * **Android (`apps/mobile`):** Menggunakan **Local Notifications (`expo-notifications`)** yang dijadwalkan untuk **Menit ke-0** dan **Menit ke-15** berdasarkan jadwal terbaru (sepenuhnya kompatibel dengan Expo Go & EAS APK Build tanpa memerlukan Firebase/FCM atau modul *lock-screen* native khusus). Saat notifikasi diketuk—atau saat layar aplikasi sedang terbuka—maskot melambaikan tangan dan *voice-over* penyemangat (ID/Sunda) langsung diputar.
   * **iOS / Web (`apps/web`):** Pengingat visual dan pemutaran audio berjalan saat halaman aktif (dengan tombol putar audio yang jelas untuk mematuhi kebijakan *autoplay* browser Safari iOS).
   * **Menit ke-30:** Status log ditandai `escalated_30` di server → tanda perhatian otomatis muncul secara *real-time* di akun PMO yang terhubung.
   * Saat konfirmasi ditekan: SFX positif berbunyi, *voice-over* apresiasi diputar, maskot memberi jempol, dan progres bertambah.
3. **Kalender Kepatuhan 180 Hari, Definisi Progres, & Badge Mingguan *(Keputusan Builder)*:**
   * Seluruh perhitungan memakai zona waktu jadwal (`Asia/Jakarta`) dan hanya menghitung log nyata (`is_demo = false`).
   * *"Hari ke-X dari 180"* dihitung sebagai **hari kalender berjalan** sejak `start_date` (`1..duration_days`), sedangkan persentase kepatuhan dihitung dari `jumlah slot dosis taken / jumlah slot dosis terjadwal hingga hari ini`.
   * Untuk jadwal dengan >1 slot jam per hari, kalender menandai hari sebagai *patuh penuh* jika semua slot `taken` dan *sebagian* jika baru sebagian.
   * **Badge Mingguan (Minggu 1–26)** terbuka bila 100% dosis terjadwal pada periode 7 hari kalender minggu tersebut berstatus `taken`.
4. **Kelola PMO (Berbagi Jadwal — Aktivasi Instan & Standar QR 2 Arah) *(Keputusan Builder)*:**
   * Pasien dapat menghubungkan 1 atau lebih akun PMO yang sudah terdaftar melalui:
     * **Input Email akun PMO** atau **Pindai QR Akun PMO** (format QR: `ingatobat:pmo:<pmo_email>` yang ditampilkan di halaman Profil PMO) → keduanya memanggil RPC `link_pmo_by_email`.
     * **Kode Referral / Undangan** (kode 6 karakter) atau **Tampilkan QR Undangan Pasien** (format QR: `ingatobat:invite:<invite_code>`) untuk dipindai oleh PMO → memanggil RPC `link_pmo_by_code`.
     * *(Catatan: QR Kartu ID Pasien untuk Dokter memakai format berbeda `ingatobat:patient:<patient_code>` agar tidak pernah tertukar saat dipindai).*
   * Tautan langsung berstatus `active` agar praktis bagi lansia; Pasien dapat mencabut akses PMO kapan saja, dan PMO juga memiliki tombol *"Keluar dari Pantauan"* untuk memutus tautan.
5. **Pojok Edukasi Mikro:**
   * Daftar video pendek 30–60 detik (1080p MP4 dengan subtitle Bahasa Indonesia) mengenai pentingnya pengobatan tuntas, bahaya TB-RO, dan cara menghadapi efek samping ringan.
6. **Tombol Pintas Rujukan Puskesmas:**
   * Akses cepat 1 ketuk untuk menghubungi Puskesmas (Telepon / WhatsApp / Google Maps) saat pasien mengalami keluhan.
7. **Halaman Tentang, Disclaimer Medis, & Kredit Atribusi:**
   * Menampilkan pernyataan batasan medis, identitas tim Kelompok 1, sumber referensi (Kemenkes RI TOSS TBC, WHO, Dinkes Garut), dan atribusi aset orisinal / *Creative Commons*.

#### D. Aplikasi PMO (`apps/mobile` & `apps/web/pmo`)
1. **Hubungkan ke Pasien:** Masukkan kode referral pasien, pindai QR Undangan Pasien (`ingatobat:invite:<code>`), atau tampilkan **QR Akun PMO** (`ingatobat:pmo:<email>`) di profil agar pasien dapat memindainya / menambahkannya lewat email. Mendukung memantau 1 atau lebih pasien.
2. **Beranda Pantauan:**
   * Melihat jadwal minum obat yang sama, status hari ini (*Menunggu* / *Sudah Minum + jam* / *Perlu Perhatian - Lewat 30 Menit* / *Terlewat*), progres Hari ke-X / 180, dan catatan dokter.
3. **Tanda Perhatian Eskalasi (Menit ke-30):**
   * Banner/kartu perhatian menonjol (tanpa bahasa menghakimi) muncul otomatis lewat **Supabase Realtime** saat aplikasi/web PMO terbuka apabila pasien belum konfirmasi 30 menit setelah jadwal.
   * Tombol aksi cepat: **Telepon Pasien** atau **Kirim Pesan WhatsApp Suportif** (template pesan lembut bebas stigma, tersedia dalam Bahasa Indonesia & Sunda).
4. **Riwayat Kepatuhan, Pojok Edukasi, & Tentang:** PMO dapat melihat kalender kepatuhan pasien, menonton video edukasi, serta membuka halaman Tentang/Kredit.

#### E. Mode Simulasi Demo Lintas Perangkat *(Keputusan Builder)*
* Panel simulasi demo (tersembunyi rapi di menu Pengaturan / Demo Mode) memanggil Supabase RPC khusus yang memutasi baris `medication_logs` nyata berpenanda demo (`is_demo = true`) untuk memicu state *Menit ke-0* → *Menit ke-15* → *Menit ke-30 (Eskalasi PMO)* secara instan lintas perangkat (HP Pasien + HP/Web PMO + Dashboard Dokter menyala *live* saat presentasi *ITG Peduli TBC*).
* Seluruh statistik kepatuhan, kalender 180 hari, dan badge mingguan wajib mengabaikan baris `is_demo = true`, dan tersedia tombol **"Reset Demo"** 1-klik untuk membersihkan seluruh baris demo setelah latihan/presentasi.

---

## 6. Rancangan Data & Backend (Supabase)

### Entitas Utama, Constraint, & Integritas Data (PostgreSQL + RLS)
* **`profiles`**: `id` (UUID, FK ke `auth.users`), `role` (`doctor` | `patient` | `pmo`), `full_name`, `email` (disinkronkan dari `auth.users` via trigger registrasi), `nik` (`UNIQUE`, wajib untuk `patient`, nullable untuk non-pasien), `patient_code` (`UNIQUE`, otomatis untuk `patient`), `phone`, `preferred_language` (`id` | `su`, default `'id'`), `created_at`.
* **`treatment_schedules`**: `id`, `patient_id` (FK ke `profiles`), `doctor_id` (dokter terakhir yang mengedit), `start_date` (`date`), `timezone` (`text`, default `'Asia/Jakarta'`), `duration_days` (default `180`), `intensive_days` (default `60`), `reminder_times` (`text[]`, misal `["07:00"]`), `intensive_frequency_type` (`daily` | `specific_days`), `intensive_frequency_days` (`int[]`, `0..6`), `continuation_frequency_type` (`daily` | `specific_days`), `continuation_frequency_days` (`int[]`, `0..6`), `doctor_notes`, `puskesmas_name`, `puskesmas_phone`, `puskesmas_maps_url`, `is_active` (`boolean`, default `true`), `updated_at`.
  * *Constraint:* Partial unique index `UNIQUE (patient_id) WHERE is_active = true` (1 pasien maksimal 1 jadwal aktif).
* **`medication_logs`**: `id`, `schedule_id` (FK ke `treatment_schedules`), `patient_id` (FK ke `profiles`), `log_date` (`date` sesuai `timezone` jadwal), `scheduled_time` (`text`, misal `'07:00'`), `scheduled_at` (`timestamptz` hasil konversi `log_date + scheduled_time` pada `timezone` jadwal), `status` (`pending` | `reminded_15` | `escalated_30` | `taken` | `missed`), `taken_at` (`timestamptz`, nullable), `is_demo` (`boolean`, default `false`), `created_at`, `updated_at`.
  * *Constraint:* `UNIQUE (schedule_id, log_date, scheduled_time, is_demo)` untuk mencegah duplikasi antara cron server dan konfirmasi pasien.
* **`pmo_links`**: `id`, `patient_id` (FK ke `profiles`), `pmo_id` (FK ke `profiles`), `relationship_label` (misal Ibu/Anak/Kakak), `status` (`active` | `revoked`), `created_at`, `updated_at`.
  * *Constraint:* `UNIQUE (patient_id, pmo_id)` — jika dihubungkan ulang setelah `revoked`, cukup re-aktivasi baris yang sama (`status = 'active'`).
* **`pmo_invites`**: `id`, `patient_id` (FK ke `profiles`), `invite_code` (`UNIQUE`, 6 karakter alfanumerik, dapat di-regenerate pasien), `expires_at`, `created_at`.
* **`education_videos`**: `id`, `title`, `description`, `duration_seconds`, `video_url`, `subtitle_vtt_url`, `thumbnail_url`, `category`, `sort_order`.

### Siklus Status Log & Mekanisme Eskalasi Andal (Server-Side + Client-Side) *(Keputusan Pengguna: 1A)*
* **Siklus Status `medication_logs` (berbasis zona waktu jadwal, default `Asia/Jakarta`):**
  1. `pending` — log jadwal hari ini belum melewati `scheduled_at + 15 menit`.
  2. `reminded_15` — melewati `scheduled_at + 15 menit` dan belum `taken`.
  3. `escalated_30` — melewati `scheduled_at + 30 menit` dan belum `taken` (ditandai otomatis oleh cron server dan disiarkan via Supabase Realtime ke PMO & Dokter).
  4. `taken` — pasien menekan *"Saya Sudah Minum Obat"* (mencatat `taken_at`; dapat dibatalkan lewat *Undo* 10 detik kembali ke status waktu aktualnya).
  5. `missed` — melewati pukul `00:00` hari berikutnya pada `timezone` jadwal (`Asia/Jakarta`), seluruh log hari sebelumnya yang belum `taken` otomatis ditutup menjadi `missed` oleh cron server.
* **Client (Android Expo):** Menjadwalkan *local notifications* (`expo-notifications`) untuk menit ke-0 dan menit ke-15 berdasarkan jadwal terbaru dari Supabase (otomatis disinkronkan saat jadwal berubah/aplikasi dibuka). Tidak memerlukan Firebase/FCM maupun modul lock-screen kustom sehingga kompatibel penuh dengan Expo Go.
* **Server (Supabase pg_cron / Edge Function):** Berjalan periodik (setiap 1–5 menit) dalam evaluasi `Asia/Jakarta` untuk membuat/memperbarui log jadwal hari ini (mengikuti fase aktif: Intensif vs Lanjutan), menaikkan status ke `reminded_15` / `escalated_30`, serta menutup log hari kemarin menjadi `missed` setelah tengah malam WIB. Hasil update langsung tersiar lewat **Supabase Realtime** ke PMO & Dashboard Dokter — sehingga eskalasi tetap bekerja walau HP pasien mati/offline.
* **RPC Khusus (`SECURITY DEFINER`):**
  * `link_pmo_by_email(pmo_email, relationship_label)` — menghubungkan pasien dengan akun PMO secara aman (dipakai input email & scan QR `ingatobat:pmo:<email>`), otomatis re-aktivasi bila sebelumnya `revoked`.
  * `link_pmo_by_code(invite_code, relationship_label)` — menghubungkan PMO ke pasien melalui kode referral / scan QR `ingatobat:invite:<code>`.
  * `trigger_demo_escalation(stage)` & `reset_demo_logs()` — untuk simulasi *live* lintas perangkat saat showcase (`is_demo = true`).

### Keamanan Data & Row Level Security (RLS) *(Keputusan Pengguna: 3A)*
* **Proteksi Registrasi & Anti-*Privilege Escalation*:** Trigger `handle_new_user` saat pendaftaran publik **hanya menerima `role IN ('patient', 'pmo')`** (menolak keras `doctor`). Policy `UPDATE` pada `profiles` memastikan pengguna hanya boleh mengubah profilnya sendiri dan **dilarang mengubah kolom `role`**.
* **Dokter (Model Klinik Bersama):** Semua akun ber-role `doctor` dapat mencari/melihat profil pasien (berdasarkan NIK/ID/nama), mengatur `treatment_schedules`, melihat seluruh `medication_logs` & `pmo_links`, serta mengelola `education_videos`.
* **Pasien:** Hanya dapat membaca/mengubah profil (non-`role`) & `medication_logs` miliknya sendiri, membaca `treatment_schedules` miliknya, mengelola `pmo_links` & `pmo_invites` miliknya, serta membaca profil dasar (`full_name`, `email`, `phone`) dari akun PMO yang terhubung di `pmo_links` miliknya.
* **PMO:** Hanya dapat membaca profil dasar (`full_name`, `phone`, `patient_code`, `preferred_language`), `treatment_schedules`, dan `medication_logs` milik pasien yang memiliki relasi `active` di `pmo_links`, serta dapat mengubah status tautannya sendiri menjadi `revoked` (*Keluar dari Pantauan*).
* **`education_videos`:** Dapat dibaca (`SELECT`) oleh seluruh pengguna terautentikasi (`doctor`, `patient`, `pmo`).

---

## 7. Rancangan Aset Multimedia & Strategi Placeholder

* **Animasi Maskot Paru-Paru 2D:** Disiapkan sebagai komponen vektor animasi ringan (SVG/Lottie) dengan 3 state (`idle`, `remind_wave`, `celebrate_thumbs_up`) agar berjalan mulus di Web dan Android, dan mudah diganti oleh Animator dengan file Lottie/JSON final.
* **Audio (Alarm, Voice-Over ID & Sunda, SFX):** Disimpan terstruktur dengan indeks manifest (`alarm_gentle`, `vo_remind_id`, `vo_remind_su`, `vo_praise_id`, `vo_praise_su`, `sfx_confirm`). Untuk tahap awal, disiapkan audio sintetis/placeholder ringan yang bisa langsung diganti file `.mp3`/`.wav` hasil rekaman Audio Engineer.
* **Video Edukasi 1080p:** Menggunakan pemutar video dengan dukungan subtitle Bahasa Indonesia (`.vtt` / track teks) yang membaca URL dari tabel `education_videos` (mendukung file Supabase Storage maupun placeholder lokal saat pengembangan).

---

## 8. Apa yang Diserahkan ke Implementor (Left to the Builder)

Hal-hal berikut sengaja diserahkan kepada perencana/builder saat menyusun rencana implementasi:
* Pemilihan versi minor library (Expo SDK, Next.js, Tailwind, ikonografi seperti Lucide).
* Detail struktur folder internal di dalam `apps/web`, `apps/mobile`, dan `packages/shared`.
* Strategi caching lokal (misalnya AsyncStorage / Zustand / React Query) untuk akses cepat jadwal saat jaringan pasien lemah.
* Detail desain visual granular (spacing, token warna spesifik) selama mematuhi prinsip ramah lansia (kontras tinggi WCAG AA+, ukuran font besar, tombol utama >= 56px, palet warna menenangkan).
* Konfigurasi teknis EAS Build (`eas.json`) dan deployment Web (Vercel / hosting pilihan).
