-- Pulih (Pendamping Untuk Literasi dan Informasi Harian) — Initial Database Schema
-- Aligns 1:1 with packages/shared/src/types.ts and Design Spec §6.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Utility trigger: keep updated_at synchronized on row updates
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 1. profiles (synchronized with auth.users via handle_new_user trigger)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('doctor', 'patient', 'pmo')),
  full_name text not null check (char_length(trim(full_name)) >= 2),
  email text not null,
  nik text unique check (nik is null or nik ~ '^[0-9]{16}$'),
  patient_code text unique check (patient_code is null or patient_code ~ '^IO-[A-Z0-9]{6}$'),
  phone text,
  preferred_language text not null default 'id' check (preferred_language in ('id', 'su')),
  created_at timestamptz not null default now(),
  constraint chk_profiles_patient_requires_nik check (role <> 'patient' or nik is not null)
);

create index if not exists idx_profiles_nik on public.profiles (nik);
create index if not exists idx_profiles_patient_code on public.profiles (patient_code);
create index if not exists idx_profiles_role on public.profiles (role);
create unique index if not exists uq_profiles_email_lower on public.profiles (lower(email));

-- ---------------------------------------------------------------------------
-- 2. treatment_schedules (two-phase TB treatment plan assigned by doctor)
-- ---------------------------------------------------------------------------
create table if not exists public.treatment_schedules (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.profiles(id) on delete cascade,
  doctor_id uuid references public.profiles(id) on delete set null,
  start_date date not null,
  timezone text not null default 'Asia/Jakarta',
  duration_days integer not null default 180 check (duration_days >= 2 and duration_days <= 730),
  intensive_days integer not null default 60 check (intensive_days >= 1),
  reminder_times text[] not null default array['07:00']::text[]
    check (coalesce(array_length(reminder_times, 1), 0) >= 1),
  intensive_frequency_type text not null default 'daily'
    check (intensive_frequency_type in ('daily', 'specific_days')),
  intensive_frequency_days integer[] not null default '{}'::integer[]
    check (intensive_frequency_days <@ array[0, 1, 2, 3, 4, 5, 6]),
  continuation_frequency_type text not null default 'daily'
    check (continuation_frequency_type in ('daily', 'specific_days')),
  continuation_frequency_days integer[] not null default '{}'::integer[]
    check (continuation_frequency_days <@ array[0, 1, 2, 3, 4, 5, 6]),
  doctor_notes text,
  puskesmas_name text,
  puskesmas_phone text,
  puskesmas_maps_url text,
  is_active boolean not null default true,
  updated_at timestamptz not null default now(),
  constraint chk_treatment_schedules_intensive_lt_duration
    check (intensive_days < duration_days),
  constraint chk_treatment_schedules_intensive_days_required
    check (
      intensive_frequency_type = 'daily'
      or coalesce(array_length(intensive_frequency_days, 1), 0) >= 1
    ),
  constraint chk_treatment_schedules_continuation_days_required
    check (
      continuation_frequency_type = 'daily'
      or coalesce(array_length(continuation_frequency_days, 1), 0) >= 1
    )
);

-- At most one active treatment schedule per patient
create unique index if not exists uq_treatment_schedules_active_patient
  on public.treatment_schedules (patient_id)
  where (is_active = true);

create index if not exists idx_treatment_schedules_patient_id
  on public.treatment_schedules (patient_id);

-- Validate treatment_schedules timezone (against pg_timezone_names) and HH:MM reminder_times
create or replace function public.validate_treatment_schedule_fields()
returns trigger
language plpgsql
as $$
declare
  v_slot text;
begin
  if new.timezone is null or not exists (
    select 1 from pg_timezone_names where name = new.timezone
  ) then
    raise exception 'Zona waktu jadwal tidak valid: %', coalesce(new.timezone, '<null>')
      using errcode = '22023';
  end if;

  foreach v_slot in array new.reminder_times loop
    if v_slot is null or v_slot !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
      raise exception 'Format jam pengingat harus HH:MM (24 jam), ditemukan: %', coalesce(v_slot, '<null>')
        using errcode = '22023';
    end if;
  end loop;

  return new;
end;
$$;

drop trigger if exists trg_treatment_schedules_validate_fields on public.treatment_schedules;
create trigger trg_treatment_schedules_validate_fields
  before insert or update on public.treatment_schedules
  for each row execute function public.validate_treatment_schedule_fields();

drop trigger if exists trg_treatment_schedules_updated_at on public.treatment_schedules;
create trigger trg_treatment_schedules_updated_at
  before update on public.treatment_schedules
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 3. medication_logs (daily scheduled doses, escalations, and demo rows)
-- ---------------------------------------------------------------------------
create table if not exists public.medication_logs (
  id uuid primary key default gen_random_uuid(),
  schedule_id uuid not null references public.treatment_schedules(id) on delete cascade,
  patient_id uuid not null references public.profiles(id) on delete cascade,
  log_date date not null,
  scheduled_time text not null check (scheduled_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  scheduled_at timestamptz not null,
  status text not null default 'pending'
    check (status in ('pending', 'reminded_15', 'escalated_30', 'taken', 'missed')),
  taken_at timestamptz,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_medication_logs_slot unique (schedule_id, log_date, scheduled_time, is_demo)
);

create index if not exists idx_medication_logs_patient_date
  on public.medication_logs (patient_id, log_date desc);

create index if not exists idx_medication_logs_schedule_date
  on public.medication_logs (schedule_id, log_date desc);

create index if not exists idx_medication_logs_status_demo
  on public.medication_logs (status, is_demo);

drop trigger if exists trg_medication_logs_updated_at on public.medication_logs;
create trigger trg_medication_logs_updated_at
  before update on public.medication_logs
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 4. pmo_links (patient <-> family/PMO monitoring relationships)
-- ---------------------------------------------------------------------------
create table if not exists public.pmo_links (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.profiles(id) on delete cascade,
  pmo_id uuid not null references public.profiles(id) on delete cascade,
  relationship_label text,
  status text not null default 'active' check (status in ('active', 'revoked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_pmo_links_not_self check (patient_id <> pmo_id),
  constraint uq_pmo_links_patient_pmo unique (patient_id, pmo_id)
);

create index if not exists idx_pmo_links_pmo_status
  on public.pmo_links (pmo_id, status);

create index if not exists idx_pmo_links_patient_status
  on public.pmo_links (patient_id, status);

drop trigger if exists trg_pmo_links_updated_at on public.pmo_links;
create trigger trg_pmo_links_updated_at
  before update on public.pmo_links
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 5. pmo_invites (6-char alphanumeric referral codes generated by patients)
-- ---------------------------------------------------------------------------
create table if not exists public.pmo_invites (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.profiles(id) on delete cascade,
  invite_code text not null unique check (invite_code ~ '^[A-Z0-9]{6}$'),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_pmo_invites_patient_id
  on public.pmo_invites (patient_id);

-- ---------------------------------------------------------------------------
-- 6. education_videos (Micro-Education Corner 30-60s videos)
-- ---------------------------------------------------------------------------
create table if not exists public.education_videos (
  id text primary key default gen_random_uuid()::text,
  title text not null,
  description text not null,
  duration_seconds integer not null check (duration_seconds > 0),
  video_url text not null,
  subtitle_vtt_url text,
  thumbnail_url text,
  category text not null,
  sort_order integer not null default 0
);

create index if not exists idx_education_videos_sort_order
  on public.education_videos (sort_order asc);

-- ---------------------------------------------------------------------------
-- Enable Supabase Realtime broadcasts for live cross-device sync
-- ---------------------------------------------------------------------------
alter table public.medication_logs replica identity full;
alter table public.treatment_schedules replica identity full;
alter table public.pmo_links replica identity full;

alter publication supabase_realtime add table public.profiles;
alter publication supabase_realtime add table public.treatment_schedules;
alter publication supabase_realtime add table public.medication_logs;
alter publication supabase_realtime add table public.pmo_links;
