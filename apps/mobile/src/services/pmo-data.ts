import {
  DEFAULT_TIMEZONE,
  toLocalDateString,
  type IngatObatSupabaseClient,
  type MedicationLog,
  type PmoLink,
  type Profile,
  type TreatmentSchedule,
} from '@ingat-obat/shared';
import { handlePmoQrScan } from './qr-handler';

const LOGS_PAGE_SIZE = 1000;
const REFERRAL_CODE_REGEX = /^[A-Z0-9]{6}$/;

export interface LinkedPatientEntry {
  link: PmoLink;
  patientProfile: Profile | null;
}

/** Fetches active patient links belonging to the authenticated PMO and their patient profiles. */
export async function fetchLinkedPatients(
  supabase: IngatObatSupabaseClient,
  pmoId: string,
): Promise<LinkedPatientEntry[]> {
  const { data: linksData, error: linksError } = await supabase
    .from('pmo_links')
    .select('*')
    .eq('pmo_id', pmoId)
    .eq('status', 'active')
    .order('created_at', { ascending: false });

  if (linksError) {
    throw new Error(linksError.message);
  }

  const activeLinks = (linksData as PmoLink[] | null) ?? [];
  if (activeLinks.length === 0) {
    return [];
  }

  const patientIds = Array.from(
    new Set(activeLinks.map((item) => item.patient_id)),
  );
  const { data: profilesData, error: profilesError } = await supabase
    .from('profiles')
    .select('*')
    .in('id', patientIds);

  if (profilesError) {
    throw new Error(profilesError.message);
  }

  const profileMap = new Map<string, Profile>();
  for (const row of (profilesData as Profile[] | null) ?? []) {
    profileMap.set(row.id, row);
  }

  return activeLinks.map((link) => ({
    link,
    patientProfile: profileMap.get(link.patient_id) ?? null,
  }));
}

/** Fetches the active treatment schedule for a linked patient, or null if none exists yet. */
export async function fetchActiveSchedule(
  supabase: IngatObatSupabaseClient,
  patientId: string,
): Promise<TreatmentSchedule | null> {
  const { data, error } = await supabase
    .from('treatment_schedules')
    .select('*')
    .eq('patient_id', patientId)
    .eq('is_active', true)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return (data as TreatmentSchedule | null) ?? null;
}

/** Fetches today's real logs (for the active schedule) and any active demo logs for the patient. */
export async function fetchPatientTodayLogs(
  supabase: IngatObatSupabaseClient,
  patientId: string,
  scheduleId: string | null,
  timeZone: string = DEFAULT_TIMEZONE,
): Promise<MedicationLog[]> {
  const todayDate = toLocalDateString(new Date(), timeZone);
  const query = supabase
    .from('medication_logs')
    .select('*')
    .eq('patient_id', patientId)
    .eq('log_date', todayDate);

  const { data, error } = scheduleId
    ? await query.or(`schedule_id.eq.${scheduleId},is_demo.eq.true`)
    : await query.eq('is_demo', true);

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as MedicationLog[];
}

/** Fetches all non-demo medication logs for a schedule in pages of 1000 rows. */
export async function fetchPatientNonDemoLogs(
  supabase: IngatObatSupabaseClient,
  patientId: string,
  scheduleId: string,
): Promise<MedicationLog[]> {
  const allLogs: MedicationLog[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from('medication_logs')
      .select('*')
      .eq('patient_id', patientId)
      .eq('schedule_id', scheduleId)
      .eq('is_demo', false)
      .order('log_date', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + LOGS_PAGE_SIZE - 1);

    if (error) {
      throw new Error(error.message);
    }

    const rows = ((data ?? []) as MedicationLog[]).filter(
      (row) => !row.is_demo,
    );
    allLogs.push(...rows);

    if (!data || data.length < LOGS_PAGE_SIZE) {
      break;
    }

    from += LOGS_PAGE_SIZE;
  }

  return allLogs;
}

/** Parses manual 6-char referral input or pasted `ingatobat:invite:...` QR strings. */
export function resolvePmoInviteInput(
  rawInput: string,
): { ok: true; inviteCode: string } | { ok: false; message: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      ok: false,
      message:
        'Masukkan kode referral 6 karakter atau tempel kode QR undangan dari pasien.',
    };
  }

  if (trimmed.includes(':')) {
    return handlePmoQrScan(trimmed);
  }

  const normalized = trimmed.replace(/\s+/g, '').toUpperCase();
  if (!REFERRAL_CODE_REGEX.test(normalized)) {
    return {
      ok: false,
      message: 'Kode referral harus terdiri dari 6 karakter huruf atau angka.',
    };
  }

  return { ok: true, inviteCode: normalized };
}

/** Validates and formats a raw phone string into a safe tel: URI. */
export function sanitizeTelHref(
  rawPhone: string | null | undefined,
): string | null {
  if (!rawPhone) {
    return null;
  }
  const cleaned = rawPhone.replace(/[^\d+]/g, '');
  const digitsOnly = cleaned.replace(/\D/g, '');
  if (digitsOnly.length < 5) {
    return null;
  }
  return `tel:${cleaned}`;
}

/** Formats an ISO timestamp as HH:MM in the target IANA timezone (default Asia/Jakarta). */
export function formatTimeInZone(
  isoString: string | null | undefined,
  timeZone: string = DEFAULT_TIMEZONE,
): string | null {
  if (!isoString) {
    return null;
  }
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = formatter.formatToParts(parsed);
  const rawHour = parts.find((part) => part.type === 'hour')?.value ?? '00';
  const hour = rawHour === '24' ? '00' : rawHour.padStart(2, '0');
  const minute = (
    parts.find((part) => part.type === 'minute')?.value ?? '00'
  ).padStart(2, '0');
  return `${hour}:${minute}`;
}

/** Inserts or updates an item in an array by its unique id. */
export function upsertById<T extends { id: string }>(
  items: T[],
  nextItem: T,
): T[] {
  const index = items.findIndex((item) => item.id === nextItem.id);
  if (index === -1) {
    return [nextItem, ...items];
  }
  const copy = items.slice();
  copy[index] = nextItem;
  return copy;
}

/** Removes an item from an array by its unique id. */
export function removeById<T extends { id: string }>(
  items: T[],
  id: string,
): T[] {
  return items.filter((item) => item.id !== id);
}
