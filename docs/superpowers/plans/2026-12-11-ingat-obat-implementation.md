# INGAT OBAT Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Membangun aplikasi pendamping minum obat TBC **INGAT OBAT** dalam satu monorepo (`pnpm workspaces`) yang menghubungkan Web Dashboard Dokter, Web App Pasien/PMO (untuk iOS/browser), dan Mobile App Android Native (Expo) melalui satu akun dan backend Supabase real-time.

**Architecture:** Satu monorepo berisi `packages/shared` (domain logic murni WIB, skema Zod, parser QR, helper Supabase), `supabase/` (migrasi PostgreSQL, RLS anti-eskalasi peran, RPC `SECURITY DEFINER`, seed, Edge Function cron eskalasi), `apps/web` (Next.js App Router + Tailwind untuk Dokter desktop & Pasien/PMO mobile-first), dan `apps/mobile` (Expo Router Android dengan `expo-notifications`, `expo-audio`, `expo-video`, `expo-camera`, siap Expo Go & EAS APK Build).

**Tech Stack:** pnpm workspaces, TypeScript, Vitest, Next.js (App Router), Tailwind CSS, React Native (Expo SDK + Expo Router), Supabase (Auth, PostgreSQL, RLS, Realtime, Edge Functions, Storage), Zod, QRCode (`qrcode` / `react-native-qrcode-svg`).

**Spec:** `docs/superpowers/specs/2026-12-11-ingat-obat-design.md`

---

## Global Constraints

- **Lingkungan lokal:** macOS dengan Node.js `v26.13.1`, `npm`, `pnpm`, `npx`; tanpa Java (JDK), Android SDK, atau Flutter — Android harus kompatibel penuh dengan **Expo Go** dan **EAS Build (cloud)** (tanpa Firebase/FCM atau custom native lock-screen module).
- **Zona waktu default:** `'Asia/Jakarta'` (WIB, UTC+7) untuk semua kalkulasi `log_date`, `scheduled_at`, pergantian fase, kalender, badge, dan cron eskalasi.
- **Batasan medis:** Aplikasi tidak menentukan/menghitung/mengubah dosis obat; wajib menampilkan Disclaimer Medis & halaman Kredit Atribusi (Kemenkes RI TOSS TBC, WHO, Dinkes Garut, karya tim + *Creative Commons*).
- **Aksesibilitas lansia:** Kontras minimal WCAG AA+, tombol konfirmasi utama `>= 56px`, label Bahasa Indonesia ramah tanpa stigma, opsi **Undo 10 detik** setelah konfirmasi *"Saya Sudah Minum Obat"*.
- **Bahasa multimedia:** Audio mendukung **Bahasa Indonesia (`id`)** dan **Bahasa Sunda (`su`)** melalui manifest terstruktur dengan aset placeholder siap ganti tanpa ubah kode inti.
- **Keamanan peran:** Registrasi publik hanya mengizinkan `role IN ('patient', 'pmo')`; kolom `profiles.role` tidak boleh dapat diubah pengguna sendiri; akun `doctor` dibuat via seeding/provisioning admin.
- **Standar payload QR:** `ingatobat:patient:<patient_code>`, `ingatobat:invite:<invite_code>`, `ingatobat:pmo:<pmo_email>`.
- **Isolasi Demo Mode:** Seluruh statistik kepatuhan, kalender 180 hari, badge mingguan, dan metrik Dashboard Dokter wajib mengabaikan `is_demo = true`.

## Review Focus

1. **Batas tengah malam WIB (`23:55 WIB` vs `00:05 WIB`) saat server UTC:** Konfirmasi pada `00:05 WIB` (= `17:05 UTC` hari sebelumnya) harus masuk `log_date` hari WIB baru; log kemarin yang belum `taken` setelah `00:00 WIB` ditutup `missed`. *(Dipin di Task 2 & Task 3)*
2. **Transisi Fase Intensif → Fase Lanjutan (Hari 60 → 61) dengan `specific_days`:** Hari non-jadwal di Fase Lanjutan (mis. 3x/minggu) tidak boleh menurunkan persentase kepatuhan maupun menggagalkan badge mingguan. *(Dipin di Task 2)*
3. **Undo 10 detik dari status `escalated_30`:** Lansia yang tidak sengaja klik konfirmasi di menit ke-35 lalu menekan *Batalkan (Undo)* harus mengembalikan log ke `escalated_30` (bukan `pending`) dan mengosongkan `taken_at`. *(Dipin di Task 2 & Task 7)*
4. **QR salah jenis / QR luar aplikasi:** Memindai QR `ingatobat:patient:...` di layar tautan PMO (atau URL acak) harus ditolak dengan pesan ramah Bahasa Indonesia tanpa memanggil RPC. *(Dipin di Task 2, Task 8, & Task 11)*
5. **Isolasi `is_demo = true` & proteksi `role = 'doctor'`:** Baris demo tidak pernah mencemari statistik/badge; registrasi publik dengan `role: 'doctor'` atau `UPDATE profiles SET role = 'doctor'` wajib ditolak. *(Dipin di Task 2 & Task 3)*

---

## File Structure

```text
/Users/rizkidzul/TBC/
├── package.json                                  # Root workspace scripts (test, typecheck, web, mobile)
├── pnpm-workspace.yaml                           # Workspaces: apps/*, packages/*
├── tsconfig.base.json                            # Shared TS compiler options
├── .gitignore
├── README.md                                     # Panduan setup, Expo Go, EAS Build, ganti aset, skenario showcase
├── scripts/
│   └── generate-placeholder-audio.mjs            # Generator file .wav placeholder (alarm, VO ID/SU, SFX)
├── supabase/
│   ├── migrations/
│   │   ├── 202612110001_initial_schema.sql       # Tabel, index, unique constraints, Realtime publication
│   │   └── 202612110002_rls_and_rpcs.sql         # Trigger handle_new_user, RLS policies, RPC SECURITY DEFINER, fungsi cron
│   ├── seed.sql                                  # Akun demo dokter/pasien/PMO, jadwal contoh, 3 video edukasi
│   └── functions/
│       └── escalation-cron/index.ts              # Edge Function pemanggil evaluate_medication_schedules()
├── packages/
│   └── shared/
│       ├── package.json
│       ├── tsconfig.json
│       ├── vitest.config.ts
│       ├── src/
│       │   ├── index.ts
│       │   ├── types.ts                          # Domain interfaces (Profile, TreatmentSchedule, MedicationLog, PmoLink, dll.)
│       │   ├── schemas.ts                        # Zod schemas (register, 2-phase schedule, reminder_times, QR)
│       │   ├── constants.ts                      # Default 180/60 hari, badge 1..26, pesan harian bebas stigma
│       │   ├── schedule.ts                       # Kalkulasi tanggal WIB, fase aktif, slot jadwal, status waktu
│       │   ├── adherence.ts                      # Persentase kepatuhan (is_demo=false), kalender, badge, restore Undo
│       │   ├── qr.ts                             # Format & parse 3 prefix QR standar
│       │   ├── messages.ts                       # Template WA suportif (ID/SU), link rujukan Puskesmas, ikon waktu minum
│       │   ├── media.ts                          # Manifest audio (ID/SU), 3 state maskot, metadata video placeholder
│       │   └── supabase.ts                       # Factory client & typed RPC/query helpers
│       └── tests/
│           ├── schemas.test.ts
│           ├── schedule-adherence.test.ts
│           ├── qr-messages.test.ts
│           └── sql-contract.test.ts
├── apps/
│   ├── web/                                      # Next.js App Router + Tailwind (Dokter + Web iOS Pasien/PMO)
│   │   ├── package.json
│   │   ├── next.config.ts
│   │   ├── vitest.config.ts
│   │   ├── .env.example
│   │   ├── public/media/audio/                   # Placeholder .wav (siap ganti file Audio Engineer)
│   │   └── src/
│   │       ├── middleware.ts                     # Route guard berdasarkan peran
│   │       ├── lib/supabase/{client,server}.ts
│   │       ├── lib/audio-engine.ts               # Pemutar audio web + fallback Web Audio (patuh Safari iOS)
│   │       ├── components/
│   │       │   ├── LungMascot.tsx                # Maskot paru-paru 2D (idle, remind_wave, celebrate_thumbs_up)
│   │       │   ├── QrDisplay.tsx                 # Render QR standar
│   │       │   ├── ComplianceCalendar.tsx        # Kalender 180 hari reusable (Dokter, Pasien, PMO)
│   │       │   └── AboutCreditsContent.tsx       # Disclaimer Medis & Kredit Atribusi
│   │       └── app/
│   │           ├── layout.tsx, globals.css, page.tsx
│   │           ├── (auth)/{login,register}/page.tsx
│   │           ├── about/page.tsx
│   │           ├── doctor/
│   │           │   ├── layout.tsx, page.tsx
│   │           │   ├── components/{DashboardStats,PatientSearchTable,ScheduleEditorForm,PatientAdherenceHistory}.tsx
│   │           │   └── patients/[id]/page.tsx
│   │           ├── patient/
│   │           │   ├── layout.tsx, page.tsx
│   │           │   ├── calendar/page.tsx
│   │           │   ├── education/page.tsx
│   │           │   ├── pmo/page.tsx
│   │           │   └── settings/page.tsx
│   │           └── pmo/
│   │               ├── layout.tsx, page.tsx
│   │               ├── calendar/page.tsx
│   │               ├── education/page.tsx
│   │               └── profile/page.tsx
│   └── mobile/                                   # Expo Router React Native Android (Pasien & PMO)
│       ├── package.json
│       ├── app.json                              # Permissions CAMERA, POST_NOTIFICATIONS, plugin Expo
│       ├── eas.json                              # Profile preview (.apk Android cloud build)
│       ├── metro.config.js                       # Monorepo resolver untuk packages/shared
│       ├── tsconfig.json
│       ├── .env.example
│       ├── assets/audio/                         # Placeholder .wav (siap ganti file Audio Engineer)
│       ├── src/
│       │   ├── lib/supabase.ts                   # Supabase RN client + AsyncStorage
│       │   ├── services/notifications.ts         # expo-notifications scheduler (menit 0 & 15 WIB)
│       │   ├── services/audio.ts                 # expo-audio loader dari manifest ID/SU
│       │   └── components/LungMascotNative.tsx   # react-native-svg maskot 3 state
│       └── app/
│           ├── _layout.tsx, index.tsx, about.tsx, doctor-redirect.tsx
│           ├── (auth)/{login,register}.tsx
│           ├── (patient)/{_layout,index,calendar,education,pmo,settings}.tsx
│           └── (pmo)/{_layout,index,connect,calendar,education,settings}.tsx
```

---

## Phase 1: Pondasi Monorepo, Domain Shared, & Backend Supabase

### Task 1: Inisialisasi Monorepo (`pnpm workspaces`) & Kontrak Tipe/Skema `packages/shared`

**Files:**
- Create: `.gitignore`, `pnpm-workspace.yaml`, `package.json`, `tsconfig.base.json`
- Create: `packages/shared/package.json`, `packages/shared/tsconfig.json`, `packages/shared/vitest.config.ts`
- Create: `packages/shared/src/types.ts`, `packages/shared/src/schemas.ts`, `packages/shared/src/constants.ts`, `packages/shared/src/index.ts`
- Test: `packages/shared/tests/schemas.test.ts`

**Interfaces:**
- Consumes: none
- Produces:
  - Types in `@ingat-obat/shared`: `UserRole` (`'doctor' | 'patient' | 'pmo'`), `PublicSignupRole` (`'patient' | 'pmo'`), `AudioLanguage` (`'id' | 'su'`), `FrequencyType` (`'daily' | 'specific_days'`), `MedicationLogStatus` (`'pending' | 'reminded_15' | 'escalated_30' | 'taken' | 'missed'`), `MascotState` (`'idle' | 'remind_wave' | 'celebrate_thumbs_up'`), `Profile`, `TreatmentSchedule`, `MedicationLog`, `PmoLink`, `PmoInvite`, `EducationVideo`.
  - Zod schemas: `publicRegisterSchema`, `twoPhaseScheduleSchema`, `reminderTimeSchema`.
  - Constants: `DEFAULT_TIMEZONE = 'Asia/Jakarta'`, `DEFAULT_DURATION_DAYS = 180`, `DEFAULT_INTENSIVE_DAYS = 60`, `UNDO_WINDOW_MS = 10_000`, `DAILY_ENCOURAGEMENTS`, `WEEKLY_BADGES` (26 items).

- [ ] **Step 1: Inisialisasi git & konfigurasi root workspace**
  Buat `.gitignore` (node_modules, `.next`, `.expo`, `dist`, `.env.local`), `pnpm-workspace.yaml` (`apps/*`, `packages/*`), `tsconfig.base.json`, root `package.json`, dan kerangka `packages/shared/{package.json,tsconfig.json,vitest.config.ts}` dengan dependensi `zod` dan `vitest`. Jalankan `git init` jika belum berupa repo git, lalu `pnpm install`.

- [ ] **Step 2: Write the failing test di `packages/shared/tests/schemas.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { publicRegisterSchema, twoPhaseScheduleSchema, DEFAULT_TIMEZONE, WEEKLY_BADGES } from '../src';

describe('publicRegisterSchema', () => {
  it('accepts patient with 16-digit NIK and rejects doctor role', () => {
    expect(publicRegisterSchema.safeParse({
      role: 'patient', full_name: 'Asep Sunandar', email: 'asep@example.com',
      password: 'password123', phone: '081234567890', nik: '3205010101800001',
    }).success).toBe(true);

    expect(publicRegisterSchema.safeParse({
      role: 'doctor', full_name: 'Dr. Fake', email: 'fake@example.com',
      password: 'password123', phone: '081234567890',
    }).success).toBe(false);

    expect(publicRegisterSchema.safeParse({
      role: 'patient', full_name: 'Asep', email: 'asep@example.com',
      password: 'password123', phone: '081234567890', nik: '12345',
    }).success).toBe(false);
  });
});

describe('twoPhaseScheduleSchema & constants', () => {
  it('enforces intensive_days < duration_days, valid HH:MM, and specific_days non-empty', () => {
    expect(DEFAULT_TIMEZONE).toBe('Asia/Jakarta');
    expect(WEEKLY_BADGES).toHaveLength(26);
    expect(twoPhaseScheduleSchema.safeParse({
      start_date: '2026-12-11', duration_days: 180, intensive_days: 60,
      reminder_times: ['07:00'], intensive_frequency_type: 'daily', intensive_frequency_days: [],
      continuation_frequency_type: 'specific_days', continuation_frequency_days: [1, 3, 5],
      timezone: 'Asia/Jakarta',
    }).success).toBe(true);
    expect(twoPhaseScheduleSchema.safeParse({
      start_date: '2026-12-11', duration_days: 60, intensive_days: 60,
      reminder_times: ['07:00'], intensive_frequency_type: 'daily', intensive_frequency_days: [],
      continuation_frequency_type: 'specific_days', continuation_frequency_days: [],
    }).success).toBe(false);
  });
});
```

- [ ] **Step 3: Run test to verify it fails**
  Run: `pnpm --filter @ingat-obat/shared test`
  Expected: FAIL (missing exports in `packages/shared/src`).

- [ ] **Step 4: Implement `types.ts`, `constants.ts`, `schemas.ts`, dan `index.ts`**
  Implementasikan tipe domain persis sesuai Bagian 6 spec, konstanta (`DEFAULT_TIMEZONE = 'Asia/Jakarta'`, `DEFAULT_DURATION_DAYS = 180`, `DEFAULT_INTENSIVE_DAYS = 60`, `UNDO_WINDOW_MS = 10_000`, 26 objek `WEEKLY_BADGES`, dan daftar `DAILY_ENCOURAGEMENTS` bebas stigma dalam `id` & `su`), serta skema Zod `publicRegisterSchema` (`role: z.enum(['patient', 'pmo'])`, `nik` 16 digit numerik wajib jika `patient`) dan `twoPhaseScheduleSchema` (`intensive_days < duration_days`, `reminder_times` regex `^([01]\d|2[0-3]):[0-5]\d$`, `*_frequency_days` wajib minimal 1 angka `0..6` bila `specific_days`).

- [ ] **Step 5: Run test to verify it passes**
  Run: `pnpm --filter @ingat-obat/shared test`
  Expected: PASS.

- [ ] **Step 6: Commit**
  ```bash
  git add .gitignore pnpm-workspace.yaml package.json tsconfig.base.json packages/shared
  git commit -m "chore: initialize pnpm monorepo and shared schemas/types"
  ```

---

### Task 2: Logika Domain Murni WIB, Kepatuhan/Badge, Undo, QR 2 Arah, & Manifest Media di `packages/shared`

**Files:**
- Create: `packages/shared/src/schedule.ts`, `packages/shared/src/adherence.ts`, `packages/shared/src/qr.ts`, `packages/shared/src/messages.ts`, `packages/shared/src/media.ts`
- Modify: `packages/shared/src/index.ts`
- Test: `packages/shared/tests/schedule-adherence.test.ts`, `packages/shared/tests/qr-messages.test.ts`

**Interfaces:**
- Consumes: Types & constants from Task 1 (`TreatmentSchedule`, `MedicationLog`, `AudioLanguage`, `MascotState`, `WEEKLY_BADGES`).
- Produces:
  - `toLocalDateString(date: Date, timeZone?: string): string` (`YYYY-MM-DD` di WIB)
  - `localDateTimeToUtcIso(logDate: string, hhmm: string, timeZone?: string): string`
  - `getTreatmentDayInfo(schedule: TreatmentSchedule, now?: Date): { dayNumber: number; totalDays: number; phase: 'intensive' | 'continuation'; isActiveDay: boolean; isCompleted: boolean }`
  - `isScheduledOnDate(schedule: TreatmentSchedule, logDate: string): boolean`
  - `computeStatusAtTime(scheduledAtIso: string, now: Date, logDate: string, timeZone?: string): Exclude<MedicationLogStatus, 'taken'>`
  - `computeUndoStatus(log: Pick<MedicationLog, 'scheduled_at' | 'log_date'>, now: Date, timeZone?: string): Exclude<MedicationLogStatus, 'taken'>`
  - `calculateAdherenceSummary(schedule: TreatmentSchedule, logs: MedicationLog[], now?: Date): { compliancePercent: number; takenSlots: number; totalScheduledSlots: number; unlockedBadges: number[]; dayStatuses: Record<string, 'full' | 'partial' | 'pending' | 'escalated' | 'missed' | 'rest'> }`
  - `formatQrPayload(kind: 'patient' | 'invite' | 'pmo', value: string): string`
  - `parseQrPayload(raw: string): { ok: true; kind: 'patient' | 'invite' | 'pmo'; value: string } | { ok: false; error: string }`
  - `getTimeOfDayBucket(hhmm: string): 'pagi' | 'siang' | 'sore' | 'malam'`
  - `buildSupportiveWhatsAppUrl(phone: string, patientName: string, language: AudioLanguage): string`
  - `AUDIO_MANIFEST`, `MASCOT_STATES`, `DEFAULT_EDUCATION_VIDEOS`.

- [ ] **Step 1: Write failing tests in `packages/shared/tests/schedule-adherence.test.ts` & `packages/shared/tests/qr-messages.test.ts`**
  Sertakan test untuk seluruh 5 kasus Review Focus:
  - `toLocalDateString(new Date('2026-12-11T17:05:00Z'), 'Asia/Jakarta') === '2026-12-12'` (00:05 WIB masuk hari baru, bukan hari UTC kemarin).
  - `getTreatmentDayInfo` hari ke-60 → `'intensive'` (`daily`), hari ke-61 → `'continuation'` (`specific_days: [1, 3, 5]`).
  - `calculateAdherenceSummary`: hari non-jadwal di Fase Lanjutan berstatus `'rest'` dan **tidak** mengurangi `compliancePercent` atau `unlockedBadges`; baris dengan `is_demo: true` diabaikan total; hari multi-slot dengan 1 dari 2 `taken` berstatus `'partial'`.
  - `computeUndoStatus`: membatalkan konfirmasi pada menit ke-35 setelah `scheduled_at` mengembalikan `'escalated_30'` (bukan `'pending'`); menit ke-20 mengembalikan `'reminded_15'`.
  - `parseQrPayload`: menerima ketiga prefix resmi, menolak URL acak atau prefix salah dengan pesan Bahasa Indonesia ramah.
  - `buildSupportiveWhatsAppUrl` memformat `08...` → `628...` dengan teks bebas stigma Bahasa Indonesia & Sunda.

- [ ] **Step 2: Run tests to verify they fail**
  Run: `pnpm --filter @ingat-obat/shared test`
  Expected: FAIL (modules not found).

- [ ] **Step 3: Implement `schedule.ts`, `adherence.ts`, `qr.ts`, `messages.ts`, `media.ts` & re-export di `index.ts`**
  Gunakan `Intl.DateTimeFormat('en-CA', { timeZone })` untuk ekstraksi `YYYY-MM-DD` WIB yang deterministik tanpa bergantung timezone OS lokal. Pastikan `calculateAdherenceSummary` memfilter `logs.filter((l) => !l.is_demo)` di baris pertama.

- [ ] **Step 4: Run tests to verify they pass**
  Run: `pnpm --filter @ingat-obat/shared test`
  Expected: PASS (semua unit test termasuk 5 Review Focus lulus).

- [ ] **Step 5: Commit**
  ```bash
  git add packages/shared
  git commit -m "feat(shared): add WIB schedule engine, adherence/badge logic, QR parser, and media manifest"
  ```

---

### Task 3: Skema Database Supabase, RLS, RPC (`SECURITY DEFINER`), Edge Function Cron, & Client Helper

**Files:**
- Create: `supabase/migrations/202612110001_initial_schema.sql`
- Create: `supabase/migrations/202612110002_rls_and_rpcs.sql`
- Create: `supabase/seed.sql`
- Create: `supabase/functions/escalation-cron/index.ts`
- Create: `packages/shared/src/supabase.ts`
- Modify: `packages/shared/src/index.ts`
- Test: `packages/shared/tests/sql-contract.test.ts`

**Interfaces:**
- Consumes: Types from Task 1 (`Profile`, `TreatmentSchedule`, `MedicationLog`, `PmoLink`, `EducationVideo`).
- Produces:
  - SQL Tables & constraints: `profiles`, `treatment_schedules` (`UNIQUE (patient_id) WHERE is_active = true`, `timezone DEFAULT 'Asia/Jakarta'`), `medication_logs` (`UNIQUE (schedule_id, log_date, scheduled_time, is_demo)`), `pmo_links` (`UNIQUE (patient_id, pmo_id)`), `pmo_invites`, `education_videos`.
  - SQL Trigger & RPCs: `handle_new_user()` (blokir `role = 'doctor'`, generate `patient_code` `IO-XXXXXX`), `link_pmo_by_email(p_pmo_email text, p_relationship_label text)`, `link_pmo_by_code(p_invite_code text, p_relationship_label text)`, `trigger_demo_escalation(p_stage text)`, `reset_demo_logs()`, `evaluate_medication_schedules()`.
  - Shared TS API in `packages/shared/src/supabase.ts`: `linkPmoByEmail`, `linkPmoByCode`, `triggerDemoEscalation`, `resetDemoLogs`, `confirmMedicationLog`, `undoMedicationLog`.

- [ ] **Step 1: Write failing contract test in `packages/shared/tests/sql-contract.test.ts`**
  Verifikasi keberadaan migrasi & kontrak kritis:
  - `202612110001_initial_schema.sql` mendefinisikan `timezone text not null default 'Asia/Jakarta'`, partial unique index `treatment_schedules` `where (is_active = true)`, unique constraint `medication_logs (schedule_id, log_date, scheduled_time, is_demo)`, unique constraint `pmo_links (patient_id, pmo_id)`, dan `alter publication supabase_realtime add table`.
  - `202612110002_rls_and_rpcs.sql` memblokir `role = 'doctor'` pada `handle_new_user`, melarang perubahan `role` di policy `UPDATE` `profiles`, memberi izin baca `profiles` terbatas bagi PMO/Pasien yang terhubung `active`, mengaktifkan `SELECT` `education_videos` untuk `authenticated`, dan mendefinisikan semua 5 fungsi RPC + `AT TIME ZONE`.

- [ ] **Step 2: Run test to verify it fails**
  Run: `pnpm --filter @ingat-obat/shared test`
  Expected: FAIL (`ENOENT` file migrasi belum ada).

- [ ] **Step 3: Tulis migrasi SQL, `seed.sql`, Edge Function `escalation-cron/index.ts`, & `packages/shared/src/supabase.ts`**
  - Di `202612110001_initial_schema.sql`: buat seluruh 6 tabel + index pencarian `profiles (nik)`, `profiles (patient_code)`, dan aktifkan Realtime pada `treatment_schedules`, `medication_logs`, dan `pmo_links`.
  - Di `202612110002_rls_and_rpcs.sql`:
    - `handle_new_user()`: validasi `raw_user_meta_data->>'role' IN ('patient', 'pmo')`, lempar exception jika `'doctor'` atau tidak valid; buat `patient_code` unik `IO-XXXXXX` jika `'patient'`.
    - RLS `profiles`: `UPDATE` menggunakan `WITH CHECK (auth.uid() = id AND role = (SELECT role FROM public.profiles WHERE id = auth.uid()))`; `SELECT` untuk `doctor` (semua pasien & PMO terkait), `patient` (diri sendiri + PMO aktifnya), `pmo` (diri sendiri + pasien aktifnya).
    - `evaluate_medication_schedules()`: gunakan `(now() AT TIME ZONE s.timezone)::date` untuk `log_date` aktif, cek fase intensif vs lanjutan, buat/update log hari ini (`pending` → `reminded_15` → `escalated_30`), dan tutup log hari sebelumnya (`log_date < today_local` dan `status <> 'taken'`) menjadi `'missed'`.
    - `link_pmo_by_email` & `link_pmo_by_code`: `SECURITY DEFINER`, validasi peran masing-masing, upsert `pmo_links` (`ON CONFLICT (patient_id, pmo_id) DO UPDATE SET status = 'active'`).
    - `trigger_demo_escalation(p_stage)` (`'minute_0' | 'minute_15' | 'minute_30' | 'taken'`) & `reset_demo_logs()`: mutasi baris `is_demo = true` milik pasien login saat ini.
  - Di `supabase/seed.sql`: 3 entri `education_videos` (Bahaya Putus Obat TB-RO, Cara Hadapi Efek Samping Ringan, Peran Keluarga/PMO) + skrip SQL siap jalan untuk membuat akun Dokter demo (`dokter@ingatobat.id`).
  - Di `supabase/functions/escalation-cron/index.ts`: Deno handler memanggil `supabase.rpc('evaluate_medication_schedules')` menggunakan `SUPABASE_SERVICE_ROLE_KEY`.
  - Di `packages/shared/src/supabase.ts`: wrapper typed untuk seluruh RPC + `confirmMedicationLog` / `undoMedicationLog`.

- [ ] **Step 4: Run tests to verify they pass**
  Run: `pnpm --filter @ingat-obat/shared test`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add supabase packages/shared
  git commit -m "feat(supabase): add schema, RLS policies, SECURITY DEFINER RPCs, seed, and escalation cron"
  ```

---

## Phase 2: Web Application (`apps/web` — Next.js App Router)

### Task 4: Scaffolding `apps/web`, Autentikasi 1 Akun, Route Guard, & Halaman Tentang

**Files:**
- Create: `apps/web/package.json`, `apps/web/next.config.ts`, `apps/web/tsconfig.json`, `apps/web/vitest.config.ts`, `apps/web/.env.example`
- Create: `apps/web/src/app/layout.tsx`, `apps/web/src/app/globals.css`, `apps/web/src/app/page.tsx`
- Create: `apps/web/src/lib/supabase/client.ts`, `apps/web/src/lib/supabase/server.ts`, `apps/web/src/middleware.ts`
- Create: `apps/web/src/app/(auth)/login/page.tsx`, `apps/web/src/app/(auth)/register/page.tsx`
- Create: `apps/web/src/app/about/page.tsx`, `apps/web/src/components/AboutCreditsContent.tsx`
- Create: `scripts/generate-placeholder-audio.mjs` (jalankan untuk menghasilkan `.wav` valid di `apps/web/public/media/audio/` dan `apps/mobile/assets/audio/`)
- Test: `apps/web/src/app/(auth)/register/register.test.tsx`, `apps/web/src/components/AboutCreditsContent.test.tsx`

**Interfaces:**
- Consumes: `publicRegisterSchema`, `UserRole` from `@ingat-obat/shared`.
- Produces:
  - `createBrowserSupabaseClient()` in `apps/web/src/lib/supabase/client.ts`
  - `createServerSupabaseClient()` in `apps/web/src/lib/supabase/server.ts`
  - Role routing contract: `doctor -> /doctor`, `patient -> /patient`, `pmo -> /pmo`.
  - `<AboutCreditsContent />` reusable disclaimer & attribution component.

- [ ] **Step 1: Setup proyek `apps/web` & generator audio placeholder**
  Inisialisasi `apps/web` (Next.js App Router, Tailwind CSS, `@supabase/ssr`, `@supabase/supabase-js`, `lucide-react`, `qrcode`, `@ingat-obat/shared`, Vitest + `@testing-library/react` + `jsdom`). Konfigurasi `transpilePackages: ['@ingat-obat/shared']` di `next.config.ts`. Tulis `scripts/generate-placeholder-audio.mjs` (PCM WAV 16-bit mono nada lembut berbeda tiap file: `alarm_gentle.wav`, `vo_remind_id.wav`, `vo_remind_su.wav`, `vo_praise_id.wav`, `vo_praise_su.wav`, `sfx_confirm.wav`) dan jalankan via `node scripts/generate-placeholder-audio.mjs`.

- [ ] **Step 2: Write failing tests di `register.test.tsx` & `AboutCreditsContent.test.tsx`**
  - `register.test.tsx`: memastikan hanya pilihan peran **Pasien** dan **PMO** yang muncul (tidak ada Dokter), field **NIK (16 digit)** wajib muncul saat memilih Pasien dan tersembunyi saat memilih PMO, serta menampilkan pesan error ramah bila NIK < 16 digit.
  - `AboutCreditsContent.test.tsx`: memastikan teks Disclaimer Medis (tidak menghitung/mengubah dosis), nama tim Kelompok 1, dan referensi Kemenkes RI (TOSS TBC), WHO, & Dinkes Garut tampil.

- [ ] **Step 3: Run tests to verify they fail**
  Run: `pnpm --filter web test`
  Expected: FAIL (components not created yet).

- [ ] **Step 4: Implement auth pages, Supabase SSR clients, middleware role guard, & `/about`**
  Terapkan palet warna tenang kontras tinggi (`#0F766E` teal utama, `#F8FAFC` / `#F0FDFA` latar hangat, `#0F172A` teks utama, `#D97706` amber perhatian suportif, `#15803D` hijau apresiasi). Pastikan setelah `supabase.auth.signUp(...)` langsung redirect ke dashboard peran tanpa halaman verifikasi email.

- [ ] **Step 5: Run tests & typecheck**
  Run: `pnpm --filter web test && pnpm --filter web typecheck`
  Expected: PASS.

- [ ] **Step 6: Commit**
  ```bash
  git add apps/web scripts/generate-placeholder-audio.mjs
  git commit -m "feat(web): scaffold Next.js app, unified auth, role middleware, about page, and placeholder audio"
  ```

---

### Task 5: Web Dashboard Dokter — Ringkasan Kepatuhan, Pencarian NIK/ID, & Tab "Menunggu Jadwal"

**Files:**
- Create: `apps/web/src/app/doctor/layout.tsx`, `apps/web/src/app/doctor/page.tsx`
- Create: `apps/web/src/app/doctor/components/DashboardStats.tsx`
- Create: `apps/web/src/app/doctor/components/PatientSearchTable.tsx`
- Test: `apps/web/src/app/doctor/components/PatientSearchTable.test.tsx`

**Interfaces:**
- Consumes: `Profile`, `TreatmentSchedule`, `MedicationLog`, `calculateAdherenceSummary` from `@ingat-obat/shared`; `createBrowserSupabaseClient` from Task 4.
- Produces:
  - `<DashboardStats stats={...} />`
  - `<PatientSearchTable patients={...} />` — mengarahkan klik nama pasien ke `/doctor/patients/[id]`.

- [ ] **Step 1: Write failing test in `PatientSearchTable.test.tsx`**
  Uji 3 perilaku:
  - Pencarian dengan NIK (`3205010101800001`) atau `patient_code` (`IO-240601`) menyaring pasien yang cocok dan klik nama mengarah ke `/doctor/patients/<id>`.
  - Tab **"Menunggu Jadwal"** hanya menampilkan pasien yang belum memiliki `treatment_schedules` aktif.
  - Tab **"Perlu Perhatian"** menampilkan pasien dengan status hari ini `escalated_30` atau kepatuhan < 80% (hanya dari `is_demo = false`).

- [ ] **Step 2: Run test to verify it fails**
  Run: `pnpm --filter web test`
  Expected: FAIL.

- [ ] **Step 3: Implement Doctor layout, `DashboardStats`, `PatientSearchTable`, & `/doctor/page.tsx`**
  Tambahkan langganan **Supabase Realtime** pada `medication_logs` dan `treatment_schedules` di `/doctor/page.tsx` agar status kepatuhan hari ini & eskalasi pasien langsung terbarui tanpa reload. Pastikan semua agregasi mengecualikan `is_demo = true`.

- [ ] **Step 4: Run test to verify it passes**
  Run: `pnpm --filter web test`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add apps/web/src/app/doctor
  git commit -m "feat(web-doctor): add compliance dashboard, NIK/ID search, and awaiting-schedule filter"
  ```

---

### Task 6: Web Dashboard Dokter — Detail Pasien, Editor Jadwal 2 Fase Otomatis, & Analitik Kepatuhan

**Files:**
- Create: `apps/web/src/components/ComplianceCalendar.tsx`
- Create: `apps/web/src/app/doctor/patients/[id]/page.tsx`
- Create: `apps/web/src/app/doctor/components/ScheduleEditorForm.tsx`
- Create: `apps/web/src/app/doctor/components/PatientAdherenceHistory.tsx`
- Test: `apps/web/src/app/doctor/components/ScheduleEditorForm.test.tsx`

**Interfaces:**
- Consumes: `twoPhaseScheduleSchema`, `calculateAdherenceSummary`, `DEFAULT_TIMEZONE` from `@ingat-obat/shared`.
- Produces:
  - `<ComplianceCalendar schedule={...} logs={...} />` (reusable untuk Dokter, Pasien, & PMO).
  - `<ScheduleEditorForm patientId={...} initialSchedule={...} onSave={...} />`.
  - `<PatientAdherenceHistory schedule={...} logs={...} pmoLinks={...} />`.

- [ ] **Step 1: Write failing test in `ScheduleEditorForm.test.tsx`**
  Uji bahwa form default ke `duration_days = 180`, `intensive_days = 60`, `timezone = 'Asia/Jakarta'`, `reminder_times = ['07:00']`; dokter bisa memilih Fase Lanjutan `specific_days` (Senin/Rabu/Jumat `[1, 3, 5]`), menambah slot jam kedua (`'19:00'`), menolak jika `specific_days` tanpa hari dipilih, dan mengirim payload tervalidasi `twoPhaseScheduleSchema`.

- [ ] **Step 2: Run test to verify it fails**
  Run: `pnpm --filter web test`
  Expected: FAIL.

- [ ] **Step 3: Implement `ComplianceCalendar.tsx`, `ScheduleEditorForm.tsx`, `PatientAdherenceHistory.tsx`, & `/doctor/patients/[id]/page.tsx`**
  Saat dokter menyimpan jadwal baru/perubahan, nonaktifkan jadwal aktif sebelumnya (`is_active = false`) lalu simpan jadwal baru (`is_active = true`, `doctor_id = currentDoctorId`) atau update baris aktif saat ini agar constraint partial unique tetap terjaga dan memicu Supabase Realtime ke HP Pasien & PMO. Tampilkan juga info Puskesmas rujukan (`puskesmas_name`, `puskesmas_phone`, `puskesmas_maps_url`).

- [ ] **Step 4: Run test to verify it passes**
  Run: `pnpm --filter web test`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add apps/web/src/components/ComplianceCalendar.tsx apps/web/src/app/doctor
  git commit -m "feat(web-doctor): add 2-phase schedule editor, compliance calendar, and patient adherence history"
  ```

---

### Task 7: Web App Pasien (Mobile-First iOS/Browser) — Beranda Lansia, Maskot 2D, Audio ID/Sunda, Konfirmasi + Undo, & Rujukan

**Files:**
- Create: `apps/web/src/components/LungMascot.tsx`, `apps/web/src/components/QrDisplay.tsx`
- Create: `apps/web/src/lib/audio-engine.ts`
- Create: `apps/web/src/app/patient/layout.tsx`, `apps/web/src/app/patient/page.tsx`
- Test: `apps/web/src/app/patient/patient-home.test.tsx`

**Interfaces:**
- Consumes: `getTreatmentDayInfo`, `getTimeOfDayBucket`, `computeUndoStatus`, `formatQrPayload`, `AUDIO_MANIFEST`, `DAILY_ENCOURAGEMENTS`, `confirmMedicationLog`, `undoMedicationLog` from `@ingat-obat/shared`.
- Produces:
  - `<LungMascot state={MascotState} size?: number />` (SVG animasi halus 3 state, siap ganti Lottie).
  - `<QrDisplay payload={string} label={string} />`.
  - `playCue(cueKey, language)` in `apps/web/src/lib/audio-engine.ts`.

- [ ] **Step 1: Write failing test in `patient-home.test.tsx`**
  Uji 4 skenario utama:
  - Saat belum ada jadwal aktif dari dokter: tampil kartu besar berisi **NIK**, **Kode ID Pasien**, QR `ingatobat:patient:...`, dan instruksi tunjukkan ke dokter.
  - Saat jadwal aktif: tampil Maskot 2D, pesan penyemangat bebas stigma, *"Hari ke-X dari 180"*, indikator Fase, ikon waktu minum, tombol ekstra besar (`min-h-[56px]`) **"Saya Sudah Minum Obat"**, dan tombol **Rujukan Puskesmas**.
  - Klik *"Saya Sudah Minum Obat"* pada log berstatus `escalated_30` → ubah maskot ke `celebrate_thumbs_up`, munculkan tombol **"Batalkan (Undo)"**; klik Undo dalam 10 detik → panggil `undoMedicationLog` dengan status kembali `'escalated_30'` dan `taken_at: null`.
  - Toggle bahasa audio `ID` ↔ `Sunda` memicu `playCue` dengan bahasa yang dipilih.

- [ ] **Step 2: Run test to verify it fails**
  Run: `pnpm --filter web test`
  Expected: FAIL.

- [ ] **Step 3: Implement `LungMascot.tsx`, `QrDisplay.tsx`, `audio-engine.ts`, `/patient/layout.tsx`, & `/patient/page.tsx`**
  Pastikan tombol audio selalu dapat diputar manual oleh pengguna (kompatibel kebijakan autoplay Safari iOS), bottom navigation mobile-first (`max-w-md mx-auto`) berisi 4 tab besar (Beranda, Kalender, Edukasi, PMO/Pengaturan), serta Supabase Realtime berlangganan perubahan `treatment_schedules` dan `medication_logs`.

- [ ] **Step 4: Run test to verify it passes**
  Run: `pnpm --filter web test`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add apps/web/src/components/LungMascot.tsx apps/web/src/components/QrDisplay.tsx apps/web/src/lib/audio-engine.ts apps/web/src/app/patient
  git commit -m "feat(web-patient): add elderly-friendly home, 2D lung mascot, ID/Sunda audio, 10s undo, and referral actions"
  ```

---

### Task 8: Web App Pasien — Kalender 180 Hari & Badge, Edukasi Video + Subtitle, Kelola PMO, & Demo Mode

**Files:**
- Create: `apps/web/src/app/patient/calendar/page.tsx`
- Create: `apps/web/src/app/patient/education/page.tsx`
- Create: `apps/web/src/app/patient/pmo/page.tsx`
- Create: `apps/web/src/app/patient/settings/page.tsx`
- Test: `apps/web/src/app/patient/patient-subpages.test.tsx`

**Interfaces:**
- Consumes: `<ComplianceCalendar />`, `<QrDisplay />`, `calculateAdherenceSummary`, `parseQrPayload`, `formatQrPayload`, `linkPmoByEmail`, `triggerDemoEscalation`, `resetDemoLogs`, `WEEKLY_BADGES` from `@ingat-obat/shared`.
- Produces: Halaman lengkap `/patient/calendar`, `/patient/education`, `/patient/pmo`, dan `/patient/settings`.

- [ ] **Step 1: Write failing test in `patient-subpages.test.tsx`**
  Uji:
  - Halaman Kelola PMO menampilkan Kode Referral + QR `ingatobat:invite:...`, menerima input email PMO untuk memanggil `linkPmoByEmail`, menolak QR payload salah jenis (`ingatobat:patient:...`) dengan pesan ramah, dan mendukung tombol cabut akses (`revoked`).
  - Halaman Pengaturan memiliki toggle Bahasa Indonesia/Sunda, panel Mode Simulasi Demo yang memanggil `triggerDemoEscalation('minute_0' | 'minute_15' | 'minute_30')` & `resetDemoLogs()`, serta tautan ke `/about`.

- [ ] **Step 2: Run test to verify it fails**
  Run: `pnpm --filter web test`
  Expected: FAIL.

- [ ] **Step 3: Implement keempat subhalaman Pasien**
  - `/patient/calendar`: gunakan `<ComplianceCalendar />` + grid 26 badge mingguan (terbuka vs terkunci).
  - `/patient/education`: baca daftar `education_videos` (fallback `DEFAULT_EDUCATION_VIDEOS`), render pemutar `<video controls playsInline>` dengan `<track kind="subtitles" srcLang="id" default />` dan kartu ringkasan edukasi.
  - `/patient/pmo`: kartu Kode Referral 6 karakter + tombol regenerate + QR Undangan, form tambah PMO via email/paste payload QR PMO, daftar PMO aktif + tombol Cabut Akses.
  - `/patient/settings`: pilihan bahasa audio, tombol tes alarm/suara, akordeon tersembunyi **Mode Simulasi Demo (Showcase)** + tombol **Reset Demo**, link `/about`, dan tombol keluar.

- [ ] **Step 4: Run test to verify it passes**
  Run: `pnpm --filter web test`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add apps/web/src/app/patient
  git commit -m "feat(web-patient): add 180-day calendar/badges, subtitled education videos, PMO linking, and showcase demo mode"
  ```

---

### Task 9: Web App PMO (Mobile-First iOS/Browser) — Hubungkan Pasien, Pantauan Realtime, & Eskalasi Menit ke-30

**Files:**
- Create: `apps/web/src/app/pmo/layout.tsx`, `apps/web/src/app/pmo/page.tsx`
- Create: `apps/web/src/app/pmo/calendar/page.tsx`, `apps/web/src/app/pmo/education/page.tsx`, `apps/web/src/app/pmo/profile/page.tsx`
- Test: `apps/web/src/app/pmo/pmo-dashboard.test.tsx`

**Interfaces:**
- Consumes: `linkPmoByCode`, `formatQrPayload`, `buildSupportiveWhatsAppUrl`, `calculateAdherenceSummary`, `<ComplianceCalendar />`, `<QrDisplay />`.
- Produces: Portal Web PMO lengkap (`/pmo/*`) tersinkron Supabase Realtime.

- [ ] **Step 1: Write failing test in `pmo-dashboard.test.tsx`**
  Uji:
  - Saat pasien yang dipantau memiliki log berstatus `escalated_30`, banner **"Perlu Perhatian (Lewat 30 Menit)"** dengan bahasa lembut bebas stigma muncul beserta tautan `tel:` dan URL WhatsApp suportif (ID & Sunda).
  - Form input kode referral 6 karakter memanggil `linkPmoByCode`.
  - Halaman profil PMO menampilkan QR Akun PMO (`ingatobat:pmo:<email>`) dan tombol **"Keluar dari Pantauan"** (`status = 'revoked'`).

- [ ] **Step 2: Run test to verify it fails**
  Run: `pnpm --filter web test`
  Expected: FAIL.

- [ ] **Step 3: Implement seluruh halaman `/pmo/*`**
  Dukung pemantauan multi-pasien (selector pasien jika >1), langganan Supabase Realtime untuk `medication_logs` dan `treatment_schedules`, banner eskalasi menit ke-30 (termasuk saat `is_demo = true` aktif selama showcase), serta akses kalender kepatuhan, video edukasi, dan `/about`.

- [ ] **Step 4: Run tests & production web build check**
  Run: `pnpm --filter web test && pnpm --filter web build`
  Expected: PASS & Next.js build sukses tanpa error.

- [ ] **Step 5: Commit**
  ```bash
  git add apps/web/src/app/pmo
  git commit -m "feat(web-pmo): add PMO monitoring portal, realtime 30-min escalation banner, and QR profile"
  ```

---

## Phase 3: Mobile App Android Native (`apps/mobile` — React Native / Expo)

### Task 10: Scaffolding `apps/mobile` (Expo Router + Monorepo Config) & Auth Lintas Peran

**Files:**
- Create: `apps/mobile/package.json`, `apps/mobile/app.json`, `apps/mobile/eas.json`, `apps/mobile/metro.config.js`, `apps/mobile/tsconfig.json`, `apps/mobile/vitest.config.ts`, `apps/mobile/.env.example`
- Create: `apps/mobile/src/lib/supabase.ts`, `apps/mobile/src/lib/routing.ts`
- Create: `apps/mobile/app/_layout.tsx`, `apps/mobile/app/index.tsx`, `apps/mobile/app/about.tsx`, `apps/mobile/app/doctor-redirect.tsx`
- Create: `apps/mobile/app/(auth)/login.tsx`, `apps/mobile/app/(auth)/register.tsx`
- Test: `apps/mobile/tests/routing.test.ts`

**Interfaces:**
- Consumes: `publicRegisterSchema`, `UserRole` from `@ingat-obat/shared`.
- Produces:
  - `mobileSupabase` in `apps/mobile/src/lib/supabase.ts` (persisted via `@react-native-async-storage/async-storage`).
  - `getInitialRouteForRole(role: UserRole | null): string` in `apps/mobile/src/lib/routing.ts` (`patient -> '/(patient)'`, `pmo -> '/(pmo)'`, `doctor -> '/doctor-redirect'`, `null -> '/(auth)/login'`).
  - Konfigurasi `eas.json` dengan profile `preview` (`android.buildType = "apk"`) untuk build `.apk` di cloud.

- [ ] **Step 1: Setup `apps/mobile` monorepo-ready dengan Expo SDK & Expo Router**
  Konfigurasikan `metro.config.js` agar `watchFolders` mencakup root monorepo dan `nodeModulesPaths` menyelesaikan `@ingat-obat/shared`. Daftarkan plugin `expo-router`, `expo-notifications`, `expo-audio`, `expo-video`, dan `expo-camera` di `app.json` (Android permissions: `CAMERA`, `POST_NOTIFICATIONS`). Salin `.wav` placeholder ke `apps/mobile/assets/audio/` (sudah dihasilkan oleh `scripts/generate-placeholder-audio.mjs`).

- [ ] **Step 2: Write failing test in `apps/mobile/tests/routing.test.ts`**
  Uji `getInitialRouteForRole`: `'patient' -> '/(patient)'`, `'pmo' -> '/(pmo)'`, `'doctor' -> '/doctor-redirect'`, `null -> '/(auth)/login'`.

- [ ] **Step 3: Run test to verify it fails**
  Run: `pnpm --filter mobile test`
  Expected: FAIL.

- [ ] **Step 4: Implement `supabase.ts`, `routing.ts`, layout root, auth screens, `doctor-redirect.tsx`, & `about.tsx`**
  Pastikan `doctor-redirect.tsx` menampilkan pesan ramah dan tombol buka URL Web Dashboard Dokter (`Linking.openURL`), serta `about.tsx` menampilkan Disclaimer Medis & Kredit Atribusi lengkap.

- [ ] **Step 5: Run tests & typecheck**
  Run: `pnpm --filter mobile test && pnpm --filter mobile typecheck`
  Expected: PASS.

- [ ] **Step 6: Commit**
  ```bash
  git add apps/mobile
  git commit -m "feat(mobile): scaffold Expo Router Android app, auth screens, role routing, and EAS APK config"
  ```

---

### Task 11: Mobile App Pasien (Android Native) — Beranda Lansia, Notifikasi Lokal (0 & 15 mnt), Audio ID/Sunda, Video, & Scanner QR

**Files:**
- Create: `apps/mobile/src/components/LungMascotNative.tsx`
- Create: `apps/mobile/src/services/notifications.ts`
- Create: `apps/mobile/src/services/audio.ts`
- Create: `apps/mobile/src/services/qr-handler.ts`
- Create: `apps/mobile/app/(patient)/_layout.tsx`, `index.tsx`, `calendar.tsx`, `education.tsx`, `pmo.tsx`, `settings.tsx`
- Test: `apps/mobile/tests/notifications-qr.test.ts`

**Interfaces:**
- Consumes: `TreatmentSchedule`, `getTreatmentDayInfo`, `isScheduledOnDate`, `calculateAdherenceSummary`, `parseQrPayload`, `formatQrPayload`, `computeUndoStatus`, `confirmMedicationLog`, `undoMedicationLog`, `linkPmoByEmail`, `triggerDemoEscalation`, `resetDemoLogs` from `@ingat-obat/shared`.
- Produces:
  - `buildUpcomingNotificationPlan(schedule: TreatmentSchedule, now: Date, daysAhead?: number)` & `syncScheduleNotifications(schedule: TreatmentSchedule)` in `apps/mobile/src/services/notifications.ts`.
  - `playNativeCue(cueKey, language)` in `apps/mobile/src/services/audio.ts`.
  - `handlePatientQrScan(raw: string)` in `apps/mobile/src/services/qr-handler.ts` (hanya menerima `kind === 'pmo'`, menolak jenis lain dengan pesan ramah).

- [ ] **Step 1: Write failing test in `apps/mobile/tests/notifications-qr.test.ts`**
  Uji:
  - `buildUpcomingNotificationPlan` membuat 2 notifikasi (`stage: 'minute_0'` & `stage: 'minute_15'`) untuk setiap slot jadwal aktif sesuai Fase Intensif vs Lanjutan WIB, melewati hari non-jadwal `specific_days`, dan tidak membuat trigger di masa lalu.
  - `handlePatientQrScan('ingatobat:pmo:keluarga@example.com')` mengembalikan `{ ok: true, pmoEmail: 'keluarga@example.com' }`; `handlePatientQrScan('ingatobat:patient:IO-123456')` dan `handlePatientQrScan('https://example.com')` mengembalikan `{ ok: false, message: ... }` (Review Focus #4).

- [ ] **Step 2: Run test to verify it fails**
  Run: `pnpm --filter mobile test`
  Expected: FAIL.

- [ ] **Step 3: Implement services (`notifications.ts`, `audio.ts`, `qr-handler.ts`), `LungMascotNative.tsx`, & seluruh layar `(patient)/*`**
  - `notifications.ts`: membatalkan notifikasi terjadwal lama lalu menjadwalkan ulang 7 hari ke depan via `expo-notifications` setiap jadwal diperbarui/aplikasi dibuka; listener ketukan notifikasi membuka beranda dengan maskot `remind_wave` + memutar *voice-over* sesuai `preferred_language`.
  - `(patient)/index.tsx`: tombol ekstra besar (`minHeight: 64`) **"Saya Sudah Minum Obat"** + Undo 10 detik, kartu NIK/ID/QR jika belum dijadwalkan dokter, pintasan Rujukan Puskesmas (`tel:`, WhatsApp, Maps).
  - `(patient)/education.tsx`: pemutar `expo-video` dengan overlay subtitle Bahasa Indonesia.
  - `(patient)/pmo.tsx`: tampilkan Kode Referral + QR Undangan (`react-native-qrcode-svg`), input email PMO, tombol **Pindai QR Akun PMO** (`expo-camera`), daftar PMO + cabut akses.
  - `(patient)/settings.tsx`: bahasa audio ID/Sunda, tes suara, panel **Mode Simulasi Demo** (Menit 0/15/30/Reset), tautan Tentang/Kredit.

- [ ] **Step 4: Run tests & typecheck**
  Run: `pnpm --filter mobile test && pnpm --filter mobile typecheck`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add apps/mobile
  git commit -m "feat(mobile-patient): add native patient screens, 0/15m local notifications, ID/Sunda audio, video, and QR scanner"
  ```

---

### Task 12: Mobile App PMO (Android Native), Dokumentasi Operasional Showcase, & Verifikasi Menyeluruh Monorepo

**Files:**
- Modify: `apps/mobile/src/services/qr-handler.ts` (tambah `handlePmoQrScan`)
- Create: `apps/mobile/app/(pmo)/_layout.tsx`, `index.tsx`, `connect.tsx`, `calendar.tsx`, `education.tsx`, `settings.tsx`
- Create: `README.md`
- Test: `apps/mobile/tests/pmo-qr.test.ts`

**Interfaces:**
- Consumes: `linkPmoByCode`, `parseQrPayload`, `formatQrPayload`, `buildSupportiveWhatsAppUrl`, `calculateAdherenceSummary` from `@ingat-obat/shared`; `mobileSupabase` from Task 10.
- Produces: `handlePmoQrScan(raw: string): { ok: true; inviteCode: string } | { ok: false; message: string }` in `apps/mobile/src/services/qr-handler.ts`; layar lengkap PMO Android + `README.md` operasional (setup Supabase, Expo Go, EAS Build `.apk`, panduan tim mengganti aset Audio/Animasi/Video, dan panduan skenario Demo Showcase *ITG Peduli TBC*).

- [ ] **Step 1: Write failing test in `apps/mobile/tests/pmo-qr.test.ts`**
  Uji `handlePmoQrScan` (atau parser terhubung): menerima `ingatobat:invite:ABC123` → `{ ok: true, inviteCode: 'ABC123' }`, menolak `ingatobat:patient:IO-123456` dan string acak dengan pesan error ramah Bahasa Indonesia.

- [ ] **Step 2: Run test to verify it fails**
  Run: `pnpm --filter mobile test`
  Expected: FAIL.

- [ ] **Step 3: Implement seluruh layar `(pmo)/*` & tulis `README.md`**
  - `(pmo)/index.tsx`: pantauan multi-pasien + Supabase Realtime + Banner Eskalasi Menit ke-30 + tombol Telepon & WhatsApp Suportif (ID/Sunda).
  - `(pmo)/connect.tsx`: input kode referral 6 karakter, tombol **Pindai QR Undangan Pasien** (`expo-camera`), dan tampilan **QR Akun PMO** (`ingatobat:pmo:<email>`).
  - `(pmo)/calendar.tsx`, `education.tsx`, `settings.tsx` (*Keluar dari Pantauan*, Tentang/Kredit, logout).
  - `README.md`: langkah lengkap env, migrasi Supabase, menjalankan `apps/web`, menjalankan `apps/mobile` di Expo Go, build `.apk` lewat `eas build -p android --profile preview`, peta direktori penggantian aset multimedia tim, dan checklist Demo Showcase.

- [ ] **Step 4: Run full monorepo verification**
  Run:
  - `pnpm --filter @ingat-obat/shared test`
  - `pnpm --filter web test`
  - `pnpm --filter mobile test`
  - `pnpm -r typecheck`
  - `pnpm --filter web build`
  Expected: Seluruh test suite, typecheck, dan production build Next.js **PASS** tanpa error.

- [ ] **Step 5: Commit**
  ```bash
  git add apps/mobile README.md
  git commit -m "feat(mobile-pmo): add native PMO monitoring screens, QR invite scanner, and project documentation"
  ```
