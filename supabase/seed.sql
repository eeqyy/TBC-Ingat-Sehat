-- Pulih (Pendamping Untuk Literasi dan Informasi Harian) — Idempotent Seed Script
-- 1) Seeds 3 Micro-Education Corner videos (30-60s, 1080p MP4 + Indonesian VTT)
-- 2) Provisions demo accounts: Doctor (dokter@ingatobat.id), Patient (pasien@ingatobat.id), and PMO (pmo@ingatobat.id)
-- 3) Seeds an active 180-day TB schedule, 13 historical adherence logs, today's pending slot, and active PMO link

-- ---------------------------------------------------------------------------
-- 1. Micro-Education Videos (matching packages/shared/src/media.ts)
-- ---------------------------------------------------------------------------
insert into public.education_videos (
  id,
  title,
  description,
  duration_seconds,
  video_url,
  subtitle_vtt_url,
  thumbnail_url,
  category,
  sort_order
)
values
  (
    'edu-pengobatan-tuntas',
    'Kenapa Obat Harus Tuntas 6 Bulan & Bahaya Putus Obat TB-RO',
    'Penjelasan singkat tentang fase intensif 2 bulan dan fase lanjutan 4 bulan agar kuman benar-benar hilang, tidak kambuh, dan terhindar dari TBC Resistan Obat (TB-RO).',
    45,
    '/media/videos/edu-pengobatan-tuntas.mp4',
    '/media/videos/edu-pengobatan-tuntas.id.vtt',
    '/media/videos/edu-pengobatan-tuntas.jpg',
    'dasar-pengobatan',
    1
  ),
  (
    'edu-efek-ringan',
    'Cara Nyaman Menghadapi Efek Samping Ringan Obat',
    'Panduan praktis mengenali reaksi ringan seperti urine berwarna kemerahan atau mual ringan, serta kapan perlu segera menghubungi Puskesmas.',
    50,
    '/media/videos/edu-efek-ringan.mp4',
    '/media/videos/edu-efek-ringan.id.vtt',
    '/media/videos/edu-efek-ringan.jpg',
    'efek-samping',
    2
  ),
  (
    'edu-peran-pmo',
    'Peran Hangat Keluarga dan PMO di Rumah',
    'Tips sederhana bagi keluarga dan Pengawas Menelan Obat (PMO) untuk mengingatkan jadwal obat dengan penuh empati tanpa membuat pasien merasa terbebani.',
    40,
    '/media/videos/edu-peran-pmo.mp4',
    '/media/videos/edu-peran-pmo.id.vtt',
    '/media/videos/edu-peran-pmo.jpg',
    'dukungan-keluarga',
    3
  )
on conflict (id) do update
  set title = excluded.title,
      description = excluded.description,
      duration_seconds = excluded.duration_seconds,
      video_url = excluded.video_url,
      subtitle_vtt_url = excluded.subtitle_vtt_url,
      thumbnail_url = excluded.thumbnail_url,
      category = excluded.category,
      sort_order = excluded.sort_order;

-- ---------------------------------------------------------------------------
-- 2. Demo Accounts (showcase/dev only; ganti password di Supabase untuk produksi)
--    - Dokter : dokter@ingatobat.id / DokterIngatObat2026!
--    - Pasien : pasien@ingatobat.id / PasienIngatObat2026! (NIK: 3205011205750001)
--    - PMO    : pmo@ingatobat.id    / PmoIngatObat2026!
-- ---------------------------------------------------------------------------
do $$
declare
  v_doctor_id uuid;
  v_patient_id uuid;
  v_pmo_id uuid;
  v_schedule_id uuid;
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
  v_start_date date := ((now() at time zone 'Asia/Jakarta')::date - 13);
  v_day integer;
  v_log_date date;
  v_scheduled_at timestamptz;
begin
  perform set_config('search_path', 'public, extensions', true);

  -- Demo Doctor
  select id into v_doctor_id
  from auth.users
  where lower(email) = 'dokter@ingatobat.id'
  limit 1;

  if v_doctor_id is null then
    v_doctor_id := gen_random_uuid();

    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, email_change, email_change_token_new, recovery_token
    )
    values (
      '00000000-0000-0000-0000-000000000000',
      v_doctor_id,
      'authenticated',
      'authenticated',
      'dokter@ingatobat.id',
      crypt('DokterIngatObat2026!', gen_salt('bf')),
      now(),
      jsonb_build_object(
        'provider', 'email',
        'providers', jsonb_build_array('email'),
        'provisioned_role', 'doctor'
      ),
      jsonb_build_object(
        'full_name', 'dr. Rina Kartika (Puskesmas Garut)',
        'phone', '081200001001',
        'preferred_language', 'id'
      ),
      now(), now(), '', '', '', ''
    );

    insert into auth.identities (
      id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
    )
    values (
      gen_random_uuid(),
      v_doctor_id,
      v_doctor_id::text,
      jsonb_build_object('sub', v_doctor_id::text, 'email', 'dokter@ingatobat.id'),
      'email',
      now(), now(), now()
    );
  end if;

  -- Demo Patient
  select id into v_patient_id
  from auth.users
  where lower(email) = 'pasien@ingatobat.id'
  limit 1;

  if v_patient_id is null then
    v_patient_id := gen_random_uuid();

    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, email_change, email_change_token_new, recovery_token
    )
    values (
      '00000000-0000-0000-0000-000000000000',
      v_patient_id,
      'authenticated',
      'authenticated',
      'pasien@ingatobat.id',
      crypt('PasienIngatObat2026!', gen_salt('bf')),
      now(),
      jsonb_build_object(
        'provider', 'email',
        'providers', jsonb_build_array('email')
      ),
      jsonb_build_object(
        'role', 'patient',
        'full_name', 'Budi Santoso',
        'nik', '3205011205750001',
        'phone', '081200002001',
        'preferred_language', 'id'
      ),
      now(), now(), '', '', '', ''
    );

    insert into auth.identities (
      id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
    )
    values (
      gen_random_uuid(),
      v_patient_id,
      v_patient_id::text,
      jsonb_build_object('sub', v_patient_id::text, 'email', 'pasien@ingatobat.id'),
      'email',
      now(), now(), now()
    );
  end if;

  -- Demo PMO
  select id into v_pmo_id
  from auth.users
  where lower(email) = 'pmo@ingatobat.id'
  limit 1;

  if v_pmo_id is null then
    v_pmo_id := gen_random_uuid();

    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, email_change, email_change_token_new, recovery_token
    )
    values (
      '00000000-0000-0000-0000-000000000000',
      v_pmo_id,
      'authenticated',
      'authenticated',
      'pmo@ingatobat.id',
      crypt('PmoIngatObat2026!', gen_salt('bf')),
      now(),
      jsonb_build_object(
        'provider', 'email',
        'providers', jsonb_build_array('email')
      ),
      jsonb_build_object(
        'role', 'pmo',
        'full_name', 'Siti Aminah',
        'phone', '081200003001',
        'preferred_language', 'id'
      ),
      now(), now(), '', '', '', ''
    );

    insert into auth.identities (
      id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
    )
    values (
      gen_random_uuid(),
      v_pmo_id,
      v_pmo_id::text,
      jsonb_build_object('sub', v_pmo_id::text, 'email', 'pmo@ingatobat.id'),
      'email',
      now(), now(), now()
    );
  end if;

  -- Active 180-day TB schedule for Demo Patient
  select id into v_schedule_id
  from public.treatment_schedules
  where patient_id = v_patient_id
    and is_active = true
  limit 1;

  if v_schedule_id is null then
    insert into public.treatment_schedules (
      patient_id, doctor_id, start_date, timezone, duration_days, intensive_days,
      reminder_times, intensive_frequency_type, intensive_frequency_days,
      continuation_frequency_type, continuation_frequency_days,
      doctor_notes, puskesmas_name, puskesmas_phone, puskesmas_maps_url, is_active
    )
    values (
      v_patient_id,
      v_doctor_id,
      v_start_date,
      'Asia/Jakarta',
      180,
      60,
      array['07:00']::text[],
      'daily',
      '{}'::integer[],
      'specific_days',
      array[1, 3, 5]::integer[],
      'Minum obat pagi sebelum sarapan bersama segelas air putih. Kontrol dahak bulan ke-2 di Poli Paru Puskesmas Tarogong.',
      'Puskesmas Tarogong, Garut',
      '0262-234567',
      'https://maps.google.com/?q=Puskesmas+Tarogong+Garut',
      true
    )
    returning id into v_schedule_id;
  end if;

  -- Historical logs (12 taken + 1 missed) and today's pending slot
  for v_day in 0..12 loop
    v_log_date := v_start_date + v_day;
    v_scheduled_at := ((v_log_date::text || ' 07:00')::timestamp at time zone 'Asia/Jakarta');

    insert into public.medication_logs (
      schedule_id, patient_id, log_date, scheduled_time, scheduled_at, status, taken_at, is_demo
    )
    values (
      v_schedule_id,
      v_patient_id,
      v_log_date,
      '07:00',
      v_scheduled_at,
      case when v_day = 5 then 'missed' else 'taken' end,
      case when v_day = 5 then null else v_scheduled_at + interval '6 minutes' end,
      false
    )
    on conflict (schedule_id, log_date, scheduled_time, is_demo) do nothing;
  end loop;

  insert into public.medication_logs (
    schedule_id, patient_id, log_date, scheduled_time, scheduled_at, status, taken_at, is_demo
  )
  values (
    v_schedule_id,
    v_patient_id,
    v_today,
    '07:00',
    ((v_today::text || ' 07:00')::timestamp at time zone 'Asia/Jakarta'),
    'pending',
    null,
    false
  )
  on conflict (schedule_id, log_date, scheduled_time, is_demo) do nothing;

  -- Link Demo Patient <-> Demo PMO
  insert into public.pmo_links (patient_id, pmo_id, relationship_label, status)
  values (v_patient_id, v_pmo_id, 'Istri', 'active')
  on conflict (patient_id, pmo_id) do update
    set status = 'active',
        relationship_label = excluded.relationship_label,
        updated_at = now();
end;
$$;
