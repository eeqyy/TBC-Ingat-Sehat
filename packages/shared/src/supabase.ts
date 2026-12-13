import {
  createClient,
  type SupabaseClient,
  type SupabaseClientOptions,
} from '@supabase/supabase-js';
import { DEFAULT_TIMEZONE } from './constants';
import { computeUndoStatus } from './schedule';
import type { MedicationLog, PmoLink } from './types';

/** Compatible Supabase client type shared across apps/web and apps/mobile. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type IngatObatSupabaseClient = SupabaseClient<any, any, any>;

/** Supported live showcase simulation stages for trigger_demo_escalation(). */
export type DemoEscalationStage = 'minute_0' | 'minute_15' | 'minute_30' | 'taken';

/** Parameters for confirming a medication dose by existing log ID or slot upsert. */
export type ConfirmMedicationLogParams =
  | {
      logId: string;
      now?: Date;
    }
  | {
      scheduleId: string;
      patientId: string;
      logDate: string;
      scheduledTime: string;
      scheduledAt: string;
      isDemo?: boolean;
      now?: Date;
    };

/** Optional clock/timezone overrides when undoing a medication confirmation. */
export interface UndoMedicationLogOptions {
  now?: Date;
  timeZone?: string;
}

/** Factory for creating a configured Supabase client instance. */
export function createIngatObatClient(
  supabaseUrl: string,
  supabaseAnonKey: string,
  options?: SupabaseClientOptions<'public'>,
): IngatObatSupabaseClient {
  return createClient(supabaseUrl, supabaseAnonKey, options);
}

function normalizeOptionalLabel(label?: string | null): string | null {
  const trimmed = label?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : null;
}

/** Links an authenticated patient to an existing PMO account by email (or PMO QR payload). */
export async function linkPmoByEmail(
  client: IngatObatSupabaseClient,
  pmoEmail: string,
  relationshipLabel?: string | null,
): Promise<PmoLink> {
  const normalizedEmail = pmoEmail.trim().toLowerCase();
  const { data, error } = await client.rpc('link_pmo_by_email', {
    p_pmo_email: normalizedEmail,
    p_relationship_label: normalizeOptionalLabel(relationshipLabel),
  });

  if (error) {
    throw new Error(error.message);
  }

  return data as PmoLink;
}

/** Links an authenticated PMO to a patient using a 6-character referral invite code (or invite QR). */
export async function linkPmoByCode(
  client: IngatObatSupabaseClient,
  inviteCode: string,
  relationshipLabel?: string | null,
): Promise<PmoLink> {
  const normalizedCode = inviteCode.trim().toUpperCase();
  const { data, error } = await client.rpc('link_pmo_by_code', {
    p_invite_code: normalizedCode,
    p_relationship_label: normalizeOptionalLabel(relationshipLabel),
  });

  if (error) {
    throw new Error(error.message);
  }

  return data as PmoLink;
}

/** Triggers a live cross-device demo escalation state on is_demo = true rows for the current patient. */
export async function triggerDemoEscalation(
  client: IngatObatSupabaseClient,
  stage: DemoEscalationStage,
): Promise<MedicationLog> {
  const { data, error } = await client.rpc('trigger_demo_escalation', {
    p_stage: stage,
  });

  if (error) {
    throw new Error(error.message);
  }

  return data as MedicationLog;
}

/** Deletes all is_demo = true rows belonging to the currently authenticated patient. */
export async function resetDemoLogs(
  client: IngatObatSupabaseClient,
): Promise<number> {
  const { data, error } = await client.rpc('reset_demo_logs');

  if (error) {
    throw new Error(error.message);
  }

  return typeof data === 'number' ? data : Number(data ?? 0);
}

/** Confirms a scheduled dose as taken (updates existing log or upserts slot if cron has not materialized it yet). */
export async function confirmMedicationLog(
  client: IngatObatSupabaseClient,
  params: ConfirmMedicationLogParams,
): Promise<MedicationLog> {
  const nowIso = (params.now ?? new Date()).toISOString();

  if ('logId' in params) {
    const { data, error } = await client
      .from('medication_logs')
      .update({
        status: 'taken',
        taken_at: nowIso,
        updated_at: nowIso,
      })
      .eq('id', params.logId)
      .select()
      .single();

    if (error) {
      throw new Error(error.message);
    }

    return data as MedicationLog;
  }

  const { data, error } = await client
    .from('medication_logs')
    .upsert(
      {
        schedule_id: params.scheduleId,
        patient_id: params.patientId,
        log_date: params.logDate,
        scheduled_time: params.scheduledTime,
        scheduled_at: params.scheduledAt,
        status: 'taken',
        taken_at: nowIso,
        is_demo: params.isDemo ?? false,
        updated_at: nowIso,
      },
      { onConflict: 'schedule_id,log_date,scheduled_time,is_demo' },
    )
    .select()
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return data as MedicationLog;
}

/** Reverts an accidental dose confirmation and restores its time-accurate WIB status (clearing taken_at). */
export async function undoMedicationLog(
  client: IngatObatSupabaseClient,
  log: Pick<MedicationLog, 'id' | 'scheduled_at' | 'log_date'>,
  options: UndoMedicationLogOptions = {},
): Promise<MedicationLog> {
  const now = options.now ?? new Date();
  const timeZone = options.timeZone ?? DEFAULT_TIMEZONE;
  const restoredStatus = computeUndoStatus(log, now, timeZone);

  const { data, error } = await client
    .from('medication_logs')
    .update({
      status: restoredStatus,
      taken_at: null,
      updated_at: now.toISOString(),
    })
    .eq('id', log.id)
    .select()
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return data as MedicationLog;
}
