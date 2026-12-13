-- INGAT OBAT — Idempotent Seed Script
-- 1) Seeds 3 Micro-Education Corner videos (30-60s, 1080p MP4 + Indonesian VTT)
-- 2) Provisions the demo Doctor account (dokter@ingatobat.id) via raw_app_meta_data.provisioned_role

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
-- 2. Demo Doctor Account Provisioning (dokter@ingatobat.id)
--    Password default (showcase/dev only): DokterIngatObat2026!
--    Ganti password di dashboard Supabase untuk lingkungan produksi.
-- ---------------------------------------------------------------------------
do $$
declare
  v_doctor_id uuid;
  v_doctor_email constant text := 'dokter@ingatobat.id';
begin
  perform set_config('search_path', 'public, extensions', true);

  select id into v_doctor_id
  from auth.users
  where lower(email) = lower(v_doctor_email)
  limit 1;

  if v_doctor_id is null then
    v_doctor_id := gen_random_uuid();

    insert into auth.users (
      instance_id,
      id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at,
      confirmation_token,
      email_change,
      email_change_token_new,
      recovery_token
    )
    values (
      '00000000-0000-0000-0000-000000000000',
      v_doctor_id,
      'authenticated',
      'authenticated',
      v_doctor_email,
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
      now(),
      now(),
      '',
      '',
      '',
      ''
    );

    insert into auth.identities (
      id,
      user_id,
      provider_id,
      identity_data,
      provider,
      last_sign_in_at,
      created_at,
      updated_at
    )
    values (
      gen_random_uuid(),
      v_doctor_id,
      v_doctor_id::text,
      jsonb_build_object(
        'sub', v_doctor_id::text,
        'email', v_doctor_email
      ),
      'email',
      now(),
      now(),
      now()
    );
  end if;
end;
$$;
