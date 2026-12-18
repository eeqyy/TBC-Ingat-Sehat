import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = resolve(import.meta.dirname, '../../..');
const SCHEMA_SQL_PATH = resolve(
  REPO_ROOT,
  'supabase/migrations/202612110001_initial_schema.sql',
);
const RLS_RPC_SQL_PATH = resolve(
  REPO_ROOT,
  'supabase/migrations/202612110002_rls_and_rpcs.sql',
);
const SEED_SQL_PATH = resolve(REPO_ROOT, 'supabase/seed.sql');
const CRON_FN_PATH = resolve(
  REPO_ROOT,
  'supabase/functions/escalation-cron/index.ts',
);

function readSql(path: string): string {
  return readFileSync(path, 'utf8');
}

describe('Supabase initial schema migration contract', () => {
  it('defines all 6 core tables with required constraints and indexes', () => {
    const sql = readSql(SCHEMA_SQL_PATH);
    const normalized = sql.toLowerCase();

    for (const table of [
      'public.profiles',
      'public.treatment_schedules',
      'public.medication_logs',
      'public.pmo_links',
      'public.pmo_invites',
      'public.education_videos',
    ]) {
      expect(normalized).toContain(`create table if not exists ${table}`);
    }

    expect(normalized).toMatch(
      /timezone\s+text\s+not\s+null\s+default\s+'asia\/jakarta'/,
    );
    expect(normalized).toMatch(
      /create\s+unique\s+index\s+if\s+not\s+exists\s+\w+\s+on\s+public\.treatment_schedules\s*\(\s*patient_id\s*\)\s+where\s*\(\s*is_active\s*=\s*true\s*\)/,
    );
    expect(normalized).toMatch(
      /unique\s*\(\s*schedule_id\s*,\s*log_date\s*,\s*scheduled_time\s*,\s*is_demo\s*\)/,
    );
    expect(normalized).toMatch(/unique\s*\(\s*patient_id\s*,\s*pmo_id\s*\)/);

    expect(normalized).toMatch(
      /create\s+index\s+if\s+not\s+exists\s+\w+\s+on\s+public\.profiles\s*\(\s*nik\s*\)/,
    );
    expect(normalized).toMatch(
      /create\s+index\s+if\s+not\s+exists\s+\w+\s+on\s+public\.profiles\s*\(\s*patient_code\s*\)/,
    );
    expect(normalized).toMatch(
      /create\s+unique\s+index\s+if\s+not\s+exists\s+\w+\s+on\s+public\.profiles\s*\(\s*lower\s*\(\s*email\s*\)\s*\)/,
    );
    expect(normalized).toContain('validate_treatment_schedule_fields');
    expect(normalized).toContain('pg_timezone_names');
  });

  it('enables Supabase Realtime and REPLICA IDENTITY FULL for live cross-device sync', () => {
    const sql = readSql(SCHEMA_SQL_PATH).toLowerCase();

    expect(sql).toContain(
      'alter table public.medication_logs replica identity full',
    );
    expect(sql).toContain(
      'alter table public.treatment_schedules replica identity full',
    );
    expect(sql).toContain(
      'alter table public.pmo_links replica identity full',
    );
    expect(sql).toContain(
      'alter publication supabase_realtime add table public.profiles',
    );
    expect(sql).toContain(
      'alter publication supabase_realtime add table public.treatment_schedules',
    );
    expect(sql).toContain(
      'alter publication supabase_realtime add table public.medication_logs',
    );
    expect(sql).toContain(
      'alter publication supabase_realtime add table public.pmo_links',
    );
  });
});

describe('Supabase RLS and SECURITY DEFINER RPC contract', () => {
  it('enables RLS on all 6 tables and prevents recursive policy queries via get_my_role()', () => {
    const sql = readSql(RLS_RPC_SQL_PATH).toLowerCase();

    for (const table of [
      'public.profiles',
      'public.treatment_schedules',
      'public.medication_logs',
      'public.pmo_links',
      'public.pmo_invites',
      'public.education_videos',
    ]) {
      expect(sql).toContain(`alter table ${table} enable row level security`);
    }

    expect(sql).toMatch(
      /create\s+or\s+replace\s+function\s+public\.get_my_role\s*\(\s*\)/,
    );
    expect(sql).toContain('security definer');
    expect(sql).toContain('set search_path = public');
  });

  it('blocks doctor self-registration in handle_new_user and generates IO-XXXXXX patient codes', () => {
    const sql = readSql(RLS_RPC_SQL_PATH).toLowerCase();

    expect(sql).toMatch(
      /create\s+or\s+replace\s+function\s+public\.handle_new_user\s*\(\s*\)/,
    );
    expect(sql).toContain("in ('patient', 'pmo')");
    expect(sql).toContain('raise exception');
    expect(sql).toContain('io-');
    expect(sql).toContain('on auth.users');
  });

  it('prevents role modification on profiles UPDATE and scopes PMO/Patient/Education policies', () => {
    const sql = readSql(RLS_RPC_SQL_PATH).toLowerCase();

    expect(sql).toMatch(
      /for\s+update[\s\S]*?with\s+check\s*\([\s\S]*?auth\.uid\(\)\s*=\s*id[\s\S]*?role\s*=\s*public\.get_my_role\(\)/,
    );
    expect(sql).toContain('prevent_profile_identity_mutation');
    expect(sql).toMatch(/new\.email\s+is\s+distinct\s+from\s+old\.email/);
    expect(sql).toMatch(/new\.patient_code\s+is\s+distinct\s+from\s+old\.patient_code/);
    expect(sql).toMatch(/new\.created_at\s+is\s+distinct\s+from\s+old\.created_at/);
    expect(sql).toMatch(
      /p_patient_id\s*=\s*auth\.uid\(\)\s+or\s+p_pmo_id\s*=\s*auth\.uid\(\)\s+or\s+public\.get_my_role\(\)\s*=\s*'doctor'/,
    );
    expect(sql).toMatch(/is_linked_active_pmo\s*\(\s*auth\.uid\(\)\s*,\s*id\s*\)/);
    expect(sql).toMatch(/is_linked_active_pmo\s*\(\s*id\s*,\s*auth\.uid\(\)\s*\)/);

    expect(sql).toMatch(
      /on\s+public\.education_videos\s+for\s+select\s+to\s+authenticated\s+using\s*\(\s*true\s*\)/,
    );
    expect(sql).toMatch(
      /on\s+public\.education_videos\s+for\s+insert\s+to\s+authenticated[\s\S]*?public\.get_my_role\(\)\s*=\s*'doctor'/,
    );
  });

  it('blocks non-doctor direct updates to medication_logs slot identity and is_demo using current_user', () => {
    const sql = readSql(RLS_RPC_SQL_PATH).toLowerCase();

    expect(sql).toContain('prevent_patient_log_identity_mutation');
    expect(sql).toContain("current_user in ('authenticated', 'anon')");
    expect(sql).toMatch(/new\.patient_id\s+is\s+distinct\s+from\s+old\.patient_id/);
    expect(sql).toMatch(/new\.schedule_id\s+is\s+distinct\s+from\s+old\.schedule_id/);
    expect(sql).toMatch(/new\.log_date\s+is\s+distinct\s+from\s+old\.log_date/);
    expect(sql).toMatch(/new\.scheduled_time\s+is\s+distinct\s+from\s+old\.scheduled_time/);
    expect(sql).toMatch(/new\.is_demo\s+is\s+distinct\s+from\s+old\.is_demo/);
    expect(sql).toMatch(
      /create\s+trigger\s+trg_medication_logs_immutable_identity[\s\S]*?before\s+update\s+on\s+public\.medication_logs[\s\S]*?execute\s+function\s+public\.prevent_patient_log_identity_mutation\(\)/,
    );
  });

  it('defines all 5 SECURITY DEFINER RPC functions with timezone-aware evaluation', () => {
    const sql = readSql(RLS_RPC_SQL_PATH).toLowerCase();

    expect(sql).toMatch(
      /create\s+or\s+replace\s+function\s+public\.link_pmo_by_email\s*\(\s*p_pmo_email\s+text\s*,\s*p_relationship_label\s+text/,
    );
    expect(sql).toMatch(
      /create\s+or\s+replace\s+function\s+public\.link_pmo_by_code\s*\(\s*p_invite_code\s+text\s*,\s*p_relationship_label\s+text/,
    );
    expect(sql).toMatch(
      /create\s+or\s+replace\s+function\s+public\.trigger_demo_escalation\s*\(\s*p_stage\s+text\s*\)/,
    );
    expect(sql).toMatch(
      /create\s+or\s+replace\s+function\s+public\.reset_demo_logs\s*\(\s*\)/,
    );
    expect(sql).toMatch(
      /create\s+or\s+replace\s+function\s+public\.evaluate_medication_schedules\s*\(\s*\)/,
    );

    expect(sql).toContain('at time zone');
    expect(sql).toContain('pg_timezone_names');
    expect(sql).toContain('exception');
    expect(sql).toContain('when others then');
    expect(sql).toContain("'skipped_schedules'");
    expect(sql).toContain('on conflict (patient_id, pmo_id) do update');
    expect(sql).toContain("status = 'missed'");
    expect(sql).toContain("status = 'reminded_15'");
    expect(sql).toContain("status = 'escalated_30'");
    expect(sql).toContain('is_demo = true');
    expect(sql).toContain('is_demo = false');
  });
});

describe('Supabase seed and escalation cron Edge Function contract', () => {
  it('seeds 3 education_videos and demo doctor account dokter@ingatobat.id', () => {
    const sql = readSql(SEED_SQL_PATH);
    const lower = sql.toLowerCase();

    expect(lower).toContain('insert into public.education_videos');
    expect(lower).toContain('edu-pengobatan-tuntas');
    expect(lower).toContain('edu-efek-ringan');
    expect(lower).toContain('edu-peran-pmo');
    expect(lower).toContain('dokter@ingatobat.id');
    expect(lower).toContain('provisioned_role');
  });

  it('invokes evaluate_medication_schedules using SUPABASE_SERVICE_ROLE_KEY and fails closed on x-cron-secret', () => {
    const ts = readSql(CRON_FN_PATH);

    expect(ts).toContain('SUPABASE_URL');
    expect(ts).toContain('SUPABASE_SERVICE_ROLE_KEY');
    expect(ts).toContain("rpc('evaluate_medication_schedules')");
    expect(ts).toContain('CRON_SECRET');
    expect(ts).toContain("req.headers.get('x-cron-secret')");
    expect(ts).not.toContain("req.headers.get('Authorization')");
    expect(ts).toContain('CRON_SECRET environment variable is required');
  });
});
