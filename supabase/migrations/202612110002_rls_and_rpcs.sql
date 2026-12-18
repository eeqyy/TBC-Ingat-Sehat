-- Pulih (Pendamping Untuk Literasi dan Informasi Harian) — Row Level Security Policies, Auth Trigger, and SECURITY DEFINER RPCs
-- Anti-privilege escalation, recursion-safe RLS helpers, and WIB server-side cron evaluator.

-- ---------------------------------------------------------------------------
-- 1. Recursion-safe SECURITY DEFINER helper functions for RLS
-- ---------------------------------------------------------------------------
create or replace function public.get_my_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role
  from public.profiles
  where id = auth.uid();
$$;

revoke all on function public.get_my_role() from public;
grant execute on function public.get_my_role() to authenticated, service_role;

create or replace function public.is_linked_active_pmo(
  p_patient_id uuid,
  p_pmo_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select (
    p_patient_id = auth.uid()
    or p_pmo_id = auth.uid()
    or public.get_my_role() = 'doctor'
  )
  and exists (
    select 1
    from public.pmo_links
    where patient_id = p_patient_id
      and pmo_id = p_pmo_id
      and status = 'active'
  );
$$;

revoke all on function public.is_linked_active_pmo(uuid, uuid) from public;
grant execute on function public.is_linked_active_pmo(uuid, uuid) to authenticated, service_role;

create or replace function public.generate_unique_patient_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_chars constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_suffix text;
  v_idx integer;
  v_attempt integer := 0;
begin
  loop
    v_attempt := v_attempt + 1;
    if v_attempt > 30 then
      raise exception 'Failed to generate unique patient code after 30 attempts';
    end if;

    v_suffix := '';
    for v_idx in 1..6 loop
      v_suffix := v_suffix || substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1);
    end loop;

    v_code := 'IO-' || v_suffix;
    exit when not exists (
      select 1 from public.profiles where patient_code = v_code
    );
  end loop;

  return v_code;
end;
$$;

revoke all on function public.generate_unique_patient_code() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Auth signup trigger: handle_new_user()
--    Blocks public registration as 'doctor'; permits only 'patient' or 'pmo'.
--    Internal/seed provisioning may create doctors via raw_app_meta_data->>'provisioned_role' = 'doctor'.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_provisioned_role text;
  v_requested_role text;
  v_role text;
  v_full_name text;
  v_email text;
  v_phone text;
  v_nik text;
  v_preferred_language text;
  v_patient_code text;
begin
  v_provisioned_role := nullif(trim(coalesce(new.raw_app_meta_data->>'provisioned_role', '')), '');
  v_requested_role := nullif(trim(coalesce(new.raw_user_meta_data->>'role', '')), '');

  if v_provisioned_role = 'doctor' then
    v_role := 'doctor';
  else
    if v_requested_role is null or v_requested_role not in ('patient', 'pmo') then
      raise exception 'Pendaftaran publik hanya diperbolehkan untuk peran patient atau pmo; peran doctor diblokir.'
        using errcode = '42501';
    end if;
    v_role := v_requested_role;
  end if;

  v_email := coalesce(nullif(trim(new.email), ''), '');
  v_full_name := coalesce(
    nullif(trim(new.raw_user_meta_data->>'full_name'), ''),
    nullif(split_part(v_email, '@', 1), ''),
    'Pengguna Pulih'
  );
  v_phone := nullif(trim(coalesce(new.raw_user_meta_data->>'phone', '')), '');
  v_nik := nullif(trim(coalesce(new.raw_user_meta_data->>'nik', '')), '');
  v_preferred_language := coalesce(
    nullif(trim(new.raw_user_meta_data->>'preferred_language'), ''),
    'id'
  );

  if v_preferred_language not in ('id', 'su') then
    v_preferred_language := 'id';
  end if;

  if v_role = 'patient' then
    if v_nik is null or v_nik !~ '^[0-9]{16}$' then
      raise exception 'NIK pasien wajib diisi tepat 16 digit angka.'
        using errcode = '22023';
    end if;
    v_patient_code := public.generate_unique_patient_code();
  else
    if v_nik is not null and v_nik !~ '^[0-9]{16}$' then
      raise exception 'Jika diisi, NIK harus berupa 16 digit angka.'
        using errcode = '22023';
    end if;
    v_patient_code := null;
  end if;

  insert into public.profiles (
    id,
    role,
    full_name,
    email,
    nik,
    patient_code,
    phone,
    preferred_language
  )
  values (
    new.id,
    v_role,
    v_full_name,
    v_email,
    v_nik,
    v_patient_code,
    v_phone,
    v_preferred_language
  );

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 3. Enable Row Level Security (RLS) on all 6 tables
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.treatment_schedules enable row level security;
alter table public.medication_logs enable row level security;
alter table public.pmo_links enable row level security;
alter table public.pmo_invites enable row level security;
alter table public.education_videos enable row level security;

-- ---------------------------------------------------------------------------
-- 4. RLS Policies: profiles
-- ---------------------------------------------------------------------------
drop policy if exists "profiles_select_self" on public.profiles;
create policy "profiles_select_self"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

drop policy if exists "profiles_select_doctor_clinic" on public.profiles;
create policy "profiles_select_doctor_clinic"
  on public.profiles
  for select
  to authenticated
  using (public.get_my_role() = 'doctor');

drop policy if exists "profiles_select_patient_linked_pmo" on public.profiles;
create policy "profiles_select_patient_linked_pmo"
  on public.profiles
  for select
  to authenticated
  using (
    public.get_my_role() = 'patient'
    and role = 'pmo'
    and public.is_linked_active_pmo(auth.uid(), id)
  );

drop policy if exists "profiles_select_pmo_linked_patient" on public.profiles;
create policy "profiles_select_pmo_linked_patient"
  on public.profiles
  for select
  to authenticated
  using (
    public.get_my_role() = 'pmo'
    and role = 'patient'
    and public.is_linked_active_pmo(id, auth.uid())
  );

-- Anti-privilege escalation: users can only update their own profile and CANNOT change role
drop policy if exists "profiles_update_own_non_role" on public.profiles;
create policy "profiles_update_own_non_role"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (
    auth.uid() = id
    and role = public.get_my_role()
  );

-- Anti-hijacking: prevent authenticated users from mutating immutable identity fields on profiles
create or replace function public.prevent_profile_identity_mutation()
returns trigger
language plpgsql
as $$
begin
  if current_user in ('authenticated', 'anon')
     or auth.role() = 'authenticated' then
    if new.role is distinct from old.role
       or new.email is distinct from old.email
       or new.patient_code is distinct from old.patient_code
       or new.created_at is distinct from old.created_at then
      raise exception 'Tidak diperbolehkan mengubah role, email, patient_code, atau created_at secara langsung.'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_profiles_immutable_identity on public.profiles;
create trigger trg_profiles_immutable_identity
  before update on public.profiles
  for each row execute function public.prevent_profile_identity_mutation();

-- ---------------------------------------------------------------------------
-- 5. RLS Policies: treatment_schedules
-- ---------------------------------------------------------------------------
drop policy if exists "treatment_schedules_select" on public.treatment_schedules;
create policy "treatment_schedules_select"
  on public.treatment_schedules
  for select
  to authenticated
  using (
    public.get_my_role() = 'doctor'
    or patient_id = auth.uid()
    or (
      public.get_my_role() = 'pmo'
      and public.is_linked_active_pmo(patient_id, auth.uid())
    )
  );

drop policy if exists "treatment_schedules_insert_doctor" on public.treatment_schedules;
create policy "treatment_schedules_insert_doctor"
  on public.treatment_schedules
  for insert
  to authenticated
  with check (public.get_my_role() = 'doctor');

drop policy if exists "treatment_schedules_update_doctor" on public.treatment_schedules;
create policy "treatment_schedules_update_doctor"
  on public.treatment_schedules
  for update
  to authenticated
  using (public.get_my_role() = 'doctor')
  with check (public.get_my_role() = 'doctor');

drop policy if exists "treatment_schedules_delete_doctor" on public.treatment_schedules;
create policy "treatment_schedules_delete_doctor"
  on public.treatment_schedules
  for delete
  to authenticated
  using (public.get_my_role() = 'doctor');

-- ---------------------------------------------------------------------------
-- 6. RLS Policies: medication_logs
-- ---------------------------------------------------------------------------
drop policy if exists "medication_logs_select" on public.medication_logs;
create policy "medication_logs_select"
  on public.medication_logs
  for select
  to authenticated
  using (
    public.get_my_role() = 'doctor'
    or patient_id = auth.uid()
    or (
      public.get_my_role() = 'pmo'
      and public.is_linked_active_pmo(patient_id, auth.uid())
    )
  );

drop policy if exists "medication_logs_insert_patient" on public.medication_logs;
create policy "medication_logs_insert_patient"
  on public.medication_logs
  for insert
  to authenticated
  with check (
    patient_id = auth.uid()
    and public.get_my_role() = 'patient'
    and exists (
      select 1
      from public.treatment_schedules s
      where s.id = schedule_id
        and s.patient_id = auth.uid()
    )
  );

drop policy if exists "medication_logs_update_patient" on public.medication_logs;
create policy "medication_logs_update_patient"
  on public.medication_logs
  for update
  to authenticated
  using (
    patient_id = auth.uid()
    and public.get_my_role() = 'patient'
  )
  with check (
    patient_id = auth.uid()
    and public.get_my_role() = 'patient'
    and exists (
      select 1
      from public.treatment_schedules s
      where s.id = schedule_id
        and s.patient_id = auth.uid()
    )
  );

drop policy if exists "medication_logs_delete_patient_demo" on public.medication_logs;
create policy "medication_logs_delete_patient_demo"
  on public.medication_logs
  for delete
  to authenticated
  using (
    patient_id = auth.uid()
    and public.get_my_role() = 'patient'
    and is_demo = true
  );

-- Anti-tampering: block non-doctor authenticated/anon updates from mutating slot identity or is_demo.
-- Uses current_user (not auth.role()) so SECURITY DEFINER RPCs remain unrestricted.
create or replace function public.prevent_patient_log_identity_mutation()
returns trigger
language plpgsql
as $$
begin
  if current_user in ('authenticated', 'anon')
     and public.get_my_role() is distinct from 'doctor' then
    if new.patient_id is distinct from old.patient_id
       or new.schedule_id is distinct from old.schedule_id
       or new.log_date is distinct from old.log_date
       or new.scheduled_time is distinct from old.scheduled_time
       or new.is_demo is distinct from old.is_demo then
      raise exception 'Tidak diperbolehkan mengubah identitas slot atau status demo pada log pengobatan.'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_medication_logs_immutable_identity on public.medication_logs;
create trigger trg_medication_logs_immutable_identity
  before update on public.medication_logs
  for each row execute function public.prevent_patient_log_identity_mutation();

-- ---------------------------------------------------------------------------
-- 7. RLS Policies: pmo_links
-- ---------------------------------------------------------------------------
drop policy if exists "pmo_links_select" on public.pmo_links;
create policy "pmo_links_select"
  on public.pmo_links
  for select
  to authenticated
  using (
    public.get_my_role() = 'doctor'
    or patient_id = auth.uid()
    or pmo_id = auth.uid()
  );

drop policy if exists "pmo_links_update_patient" on public.pmo_links;
create policy "pmo_links_update_patient"
  on public.pmo_links
  for update
  to authenticated
  using (
    patient_id = auth.uid()
    and public.get_my_role() = 'patient'
  )
  with check (
    patient_id = auth.uid()
    and public.get_my_role() = 'patient'
  );

drop policy if exists "pmo_links_update_pmo_revoke" on public.pmo_links;
create policy "pmo_links_update_pmo_revoke"
  on public.pmo_links
  for update
  to authenticated
  using (
    pmo_id = auth.uid()
    and public.get_my_role() = 'pmo'
  )
  with check (
    pmo_id = auth.uid()
    and public.get_my_role() = 'pmo'
    and status = 'revoked'
  );

-- Prevent patients or PMOs from mutating link parties on UPDATE
create or replace function public.prevent_pmo_link_party_mutation()
returns trigger
language plpgsql
as $$
begin
  if new.patient_id <> old.patient_id or new.pmo_id <> old.pmo_id then
    raise exception 'Tidak diperbolehkan mengubah patient_id atau pmo_id pada tautan PMO.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_pmo_links_immutable_parties on public.pmo_links;
create trigger trg_pmo_links_immutable_parties
  before update on public.pmo_links
  for each row execute function public.prevent_pmo_link_party_mutation();

-- ---------------------------------------------------------------------------
-- 8. RLS Policies: pmo_invites
-- ---------------------------------------------------------------------------
drop policy if exists "pmo_invites_select_own" on public.pmo_invites;
create policy "pmo_invites_select_own"
  on public.pmo_invites
  for select
  to authenticated
  using (
    patient_id = auth.uid()
    and public.get_my_role() = 'patient'
  );

drop policy if exists "pmo_invites_insert_own" on public.pmo_invites;
create policy "pmo_invites_insert_own"
  on public.pmo_invites
  for insert
  to authenticated
  with check (
    patient_id = auth.uid()
    and public.get_my_role() = 'patient'
  );

drop policy if exists "pmo_invites_update_own" on public.pmo_invites;
create policy "pmo_invites_update_own"
  on public.pmo_invites
  for update
  to authenticated
  using (
    patient_id = auth.uid()
    and public.get_my_role() = 'patient'
  )
  with check (
    patient_id = auth.uid()
    and public.get_my_role() = 'patient'
  );

drop policy if exists "pmo_invites_delete_own" on public.pmo_invites;
create policy "pmo_invites_delete_own"
  on public.pmo_invites
  for delete
  to authenticated
  using (
    patient_id = auth.uid()
    and public.get_my_role() = 'patient'
  );

-- ---------------------------------------------------------------------------
-- 9. RLS Policies: education_videos
-- ---------------------------------------------------------------------------
drop policy if exists "education_videos_select_authenticated" on public.education_videos;
create policy "education_videos_select_authenticated"
  on public.education_videos
  for select
  to authenticated
  using (true);

drop policy if exists "education_videos_insert_doctor" on public.education_videos;
create policy "education_videos_insert_doctor"
  on public.education_videos
  for insert
  to authenticated
  with check (public.get_my_role() = 'doctor');

drop policy if exists "education_videos_update_doctor" on public.education_videos;
create policy "education_videos_update_doctor"
  on public.education_videos
  for update
  to authenticated
  using (public.get_my_role() = 'doctor')
  with check (public.get_my_role() = 'doctor');

drop policy if exists "education_videos_delete_doctor" on public.education_videos;
create policy "education_videos_delete_doctor"
  on public.education_videos
  for delete
  to authenticated
  using (public.get_my_role() = 'doctor');

-- ---------------------------------------------------------------------------
-- 10. SECURITY DEFINER RPC #1: link_pmo_by_email
--     Called by an authenticated patient (manual email input or scanning ingatobat:pmo:<email>).
-- ---------------------------------------------------------------------------
create or replace function public.link_pmo_by_email(
  p_pmo_email text,
  p_relationship_label text default null
)
returns public.pmo_links
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller_id uuid := auth.uid();
  v_caller_role text;
  v_normalized_email text;
  v_pmo_id uuid;
  v_label text;
  v_link public.pmo_links;
begin
  if v_caller_id is null then
    raise exception 'Autentikasi diperlukan untuk menautkan PMO.' using errcode = '42501';
  end if;

  select role into v_caller_role
  from public.profiles
  where id = v_caller_id;

  if v_caller_role <> 'patient' then
    raise exception 'Hanya akun pasien yang dapat menambahkan PMO melalui email.' using errcode = '42501';
  end if;

  v_normalized_email := lower(trim(coalesce(p_pmo_email, '')));
  if v_normalized_email = '' then
    raise exception 'Email akun PMO wajib diisi.' using errcode = '22023';
  end if;

  select id into v_pmo_id
  from public.profiles
  where lower(email) = v_normalized_email
    and role = 'pmo'
  limit 1;

  if v_pmo_id is null then
    raise exception 'Akun PMO dengan email tersebut tidak ditemukan.' using errcode = 'P0002';
  end if;

  if v_pmo_id = v_caller_id then
    raise exception 'Tidak dapat menautkan akun sendiri sebagai PMO.' using errcode = '22023';
  end if;

  v_label := nullif(trim(coalesce(p_relationship_label, '')), '');

  insert into public.pmo_links (patient_id, pmo_id, relationship_label, status)
  values (v_caller_id, v_pmo_id, v_label, 'active')
  on conflict (patient_id, pmo_id) do update
    set status = 'active',
        relationship_label = coalesce(excluded.relationship_label, public.pmo_links.relationship_label),
        updated_at = now()
  returning * into v_link;

  return v_link;
end;
$$;

revoke all on function public.link_pmo_by_email(text, text) from public, anon;
grant execute on function public.link_pmo_by_email(text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 11. SECURITY DEFINER RPC #2: link_pmo_by_code
--     Called by an authenticated PMO (manual 6-char referral code or scanning ingatobat:invite:<code>).
-- ---------------------------------------------------------------------------
create or replace function public.link_pmo_by_code(
  p_invite_code text,
  p_relationship_label text default null
)
returns public.pmo_links
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller_id uuid := auth.uid();
  v_caller_role text;
  v_normalized_code text;
  v_patient_id uuid;
  v_label text;
  v_link public.pmo_links;
begin
  if v_caller_id is null then
    raise exception 'Autentikasi diperlukan untuk menautkan kode undangan.' using errcode = '42501';
  end if;

  select role into v_caller_role
  from public.profiles
  where id = v_caller_id;

  if v_caller_role <> 'pmo' then
    raise exception 'Hanya akun PMO yang dapat menautkan pasien melalui kode undangan.' using errcode = '42501';
  end if;

  v_normalized_code := upper(trim(coalesce(p_invite_code, '')));
  if v_normalized_code = '' then
    raise exception 'Kode undangan wajib diisi.' using errcode = '22023';
  end if;

  select patient_id into v_patient_id
  from public.pmo_invites
  where invite_code = v_normalized_code
    and expires_at > now()
  limit 1;

  if v_patient_id is null then
    raise exception 'Kode undangan tidak valid atau sudah kedaluwarsa.' using errcode = 'P0002';
  end if;

  if v_patient_id = v_caller_id then
    raise exception 'Tidak dapat menautkan akun sendiri.' using errcode = '22023';
  end if;

  v_label := nullif(trim(coalesce(p_relationship_label, '')), '');

  insert into public.pmo_links (patient_id, pmo_id, relationship_label, status)
  values (v_patient_id, v_caller_id, v_label, 'active')
  on conflict (patient_id, pmo_id) do update
    set status = 'active',
        relationship_label = coalesce(excluded.relationship_label, public.pmo_links.relationship_label),
        updated_at = now()
  returning * into v_link;

  return v_link;
end;
$$;

revoke all on function public.link_pmo_by_code(text, text) from public, anon;
grant execute on function public.link_pmo_by_code(text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 12. SECURITY DEFINER RPC #3: trigger_demo_escalation
--     Mutates only is_demo = true rows for the currently authenticated patient.
-- ---------------------------------------------------------------------------
create or replace function public.trigger_demo_escalation(
  p_stage text
)
returns public.medication_logs
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller_id uuid := auth.uid();
  v_caller_role text;
  v_schedule public.treatment_schedules;
  v_tz text;
  v_today_local date;
  v_slot_time text;
  v_status text;
  v_scheduled_at timestamptz;
  v_taken_at timestamptz;
  v_log public.medication_logs;
begin
  if v_caller_id is null then
    raise exception 'Autentikasi diperlukan untuk menjalankan simulasi demo.' using errcode = '42501';
  end if;

  select role into v_caller_role
  from public.profiles
  where id = v_caller_id;

  if v_caller_role <> 'patient' then
    raise exception 'Simulasi demo eskalasi hanya dapat dijalankan oleh akun pasien.' using errcode = '42501';
  end if;

  if p_stage not in ('minute_0', 'minute_15', 'minute_30', 'taken') then
    raise exception 'Tahap simulasi demo tidak valid: %', p_stage using errcode = '22023';
  end if;

  select * into v_schedule
  from public.treatment_schedules
  where patient_id = v_caller_id
    and is_active = true
  limit 1;

  if v_schedule.id is null then
    raise exception 'Pasien belum memiliki jadwal pengobatan aktif untuk simulasi demo.' using errcode = 'P0002';
  end if;

  v_tz := coalesce(nullif(v_schedule.timezone, ''), 'Asia/Jakarta');
  v_today_local := (now() at time zone v_tz)::date;
  v_slot_time := coalesce(v_schedule.reminder_times[1], '07:00');

  if p_stage = 'minute_0' then
    v_status := 'pending';
    v_scheduled_at := now();
    v_taken_at := null;
  elsif p_stage = 'minute_15' then
    v_status := 'reminded_15';
    v_scheduled_at := now() - interval '15 minutes';
    v_taken_at := null;
  elsif p_stage = 'minute_30' then
    v_status := 'escalated_30';
    v_scheduled_at := now() - interval '30 minutes';
    v_taken_at := null;
  else
    v_status := 'taken';
    v_scheduled_at := now();
    v_taken_at := now();
  end if;

  insert into public.medication_logs (
    schedule_id,
    patient_id,
    log_date,
    scheduled_time,
    scheduled_at,
    status,
    taken_at,
    is_demo
  )
  values (
    v_schedule.id,
    v_caller_id,
    v_today_local,
    v_slot_time,
    v_scheduled_at,
    v_status,
    v_taken_at,
    true
  )
  on conflict (schedule_id, log_date, scheduled_time, is_demo) do update
    set scheduled_at = excluded.scheduled_at,
        status = excluded.status,
        taken_at = excluded.taken_at,
        updated_at = now()
  returning * into v_log;

  return v_log;
end;
$$;

revoke all on function public.trigger_demo_escalation(text) from public, anon;
grant execute on function public.trigger_demo_escalation(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 13. SECURITY DEFINER RPC #4: reset_demo_logs
--     Deletes all is_demo = true rows belonging to the authenticated patient.
-- ---------------------------------------------------------------------------
create or replace function public.reset_demo_logs()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller_id uuid := auth.uid();
  v_deleted integer := 0;
begin
  if v_caller_id is null then
    raise exception 'Autentikasi diperlukan untuk mereset log demo.' using errcode = '42501';
  end if;

  delete from public.medication_logs
  where patient_id = v_caller_id
    and is_demo = true;

  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke all on function public.reset_demo_logs() from public, anon;
grant execute on function public.reset_demo_logs() to authenticated;

-- ---------------------------------------------------------------------------
-- 14. SECURITY DEFINER RPC #5: evaluate_medication_schedules
--     Server-side WIB evaluator invoked by Edge Function cron / pg_cron.
--     - Closes prior-day non-taken real logs (is_demo = false) to 'missed'
--     - Materializes today's real logs for active phase & frequency
--     - Upgrades pending -> reminded_15 (+15m) -> escalated_30 (+30m)
-- ---------------------------------------------------------------------------
create or replace function public.evaluate_medication_schedules()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_schedule record;
  v_tz text;
  v_today_local date;
  v_day_number integer;
  v_freq_type text;
  v_freq_days integer[];
  v_dow integer;
  v_is_due_today boolean;
  v_slot_time text;
  v_scheduled_at timestamptz;
  v_initial_status text;
  v_rows integer;
  v_created_count integer := 0;
  v_reminded_count integer := 0;
  v_escalated_count integer := 0;
  v_missed_count integer := 0;
  v_skipped_count integer := 0;
begin
  for v_schedule in
    select *
    from public.treatment_schedules
    where is_active = true
  loop
    begin
      -- Validate timezone against pg_timezone_names, falling back safely to Asia/Jakarta
      if v_schedule.timezone is not null and exists (
        select 1 from pg_timezone_names where name = v_schedule.timezone
      ) then
        v_tz := v_schedule.timezone;
      else
        v_tz := 'Asia/Jakarta';
      end if;

      v_today_local := (now() at time zone v_tz)::date;

      -- Close previous local days' non-taken real logs as 'missed'
      update public.medication_logs
      set status = 'missed',
          updated_at = now()
      where schedule_id = v_schedule.id
        and is_demo = false
        and log_date < v_today_local
        and status <> 'taken'
        and status <> 'missed';

      get diagnostics v_rows = row_count;
      v_missed_count := v_missed_count + v_rows;

      -- Determine whether today is within the treatment window and scheduled
      v_day_number := (v_today_local - v_schedule.start_date) + 1;

      if v_day_number >= 1 and v_day_number <= v_schedule.duration_days then
        if v_day_number <= v_schedule.intensive_days then
          v_freq_type := v_schedule.intensive_frequency_type;
          v_freq_days := v_schedule.intensive_frequency_days;
        else
          v_freq_type := v_schedule.continuation_frequency_type;
          v_freq_days := v_schedule.continuation_frequency_days;
        end if;

        v_dow := extract(dow from v_today_local)::int;
        v_is_due_today := (v_freq_type = 'daily') or (v_dow = any(v_freq_days));

        if v_is_due_today then
          foreach v_slot_time in array v_schedule.reminder_times loop
            if v_slot_time is null or v_slot_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
              continue;
            end if;

            v_scheduled_at := ((v_today_local::text || ' ' || v_slot_time)::timestamp at time zone v_tz);

            if now() >= v_scheduled_at + interval '30 minutes' then
              v_initial_status := 'escalated_30';
            elsif now() >= v_scheduled_at + interval '15 minutes' then
              v_initial_status := 'reminded_15';
            else
              v_initial_status := 'pending';
            end if;

            insert into public.medication_logs (
              schedule_id,
              patient_id,
              log_date,
              scheduled_time,
              scheduled_at,
              status,
              is_demo
            )
            values (
              v_schedule.id,
              v_schedule.patient_id,
              v_today_local,
              v_slot_time,
              v_scheduled_at,
              v_initial_status,
              false
            )
            on conflict (schedule_id, log_date, scheduled_time, is_demo) do nothing;

            get diagnostics v_rows = row_count;
            v_created_count := v_created_count + v_rows;
          end loop;
        end if;
      end if;

      -- Escalate today's non-taken real logs at >= +30 minutes
      update public.medication_logs
      set status = 'escalated_30',
          updated_at = now()
      where schedule_id = v_schedule.id
        and is_demo = false
        and log_date = v_today_local
        and status in ('pending', 'reminded_15')
        and now() >= scheduled_at + interval '30 minutes';

      get diagnostics v_rows = row_count;
      v_escalated_count := v_escalated_count + v_rows;

      -- Remind today's pending real logs at >= +15 minutes and < +30 minutes
      update public.medication_logs
      set status = 'reminded_15',
          updated_at = now()
      where schedule_id = v_schedule.id
        and is_demo = false
        and log_date = v_today_local
        and status = 'pending'
        and now() >= scheduled_at + interval '15 minutes'
        and now() < scheduled_at + interval '30 minutes';

      get diagnostics v_rows = row_count;
      v_reminded_count := v_reminded_count + v_rows;
    exception
      when others then
        v_skipped_count := v_skipped_count + 1;
        raise warning 'evaluate_medication_schedules skipped schedule %: %', v_schedule.id, sqlerrm;
    end;
  end loop;

  -- Safety sweep: close prior-day non-taken real logs even for deactivated schedules
  update public.medication_logs ml
  set status = 'missed',
      updated_at = now()
  from public.treatment_schedules s
  where ml.schedule_id = s.id
    and ml.is_demo = false
    and ml.log_date < (
      now() at time zone coalesce(
        (select name from pg_timezone_names where name = s.timezone),
        'Asia/Jakarta'
      )
    )::date
    and ml.status <> 'taken'
    and ml.status <> 'missed';

  get diagnostics v_rows = row_count;
  v_missed_count := v_missed_count + v_rows;

  return jsonb_build_object(
    'evaluated_at', now(),
    'created', v_created_count,
    'reminded_15', v_reminded_count,
    'escalated_30', v_escalated_count,
    'missed', v_missed_count,
    'skipped_schedules', v_skipped_count
  );
end;
$$;

revoke all on function public.evaluate_medication_schedules() from public, anon, authenticated;
grant execute on function public.evaluate_medication_schedules() to service_role;
