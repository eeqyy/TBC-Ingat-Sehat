import type { IngatObatSupabaseClient, MedicationLog } from '@ingat-obat/shared';

export const DEFAULT_LOGS_PAGE_SIZE = 1000;
const SCHEDULE_ID_CHUNK_SIZE = 100;

export interface FetchNonDemoLogsOptions {
  scheduleIds?: string[];
  pageSize?: number;
}

async function fetchPaginatedBatch(
  supabase: IngatObatSupabaseClient,
  pageSize: number,
  scheduleIdsChunk?: string[],
): Promise<MedicationLog[]> {
  const results: MedicationLog[] = [];
  let from = 0;

  while (true) {
    let query = supabase
      .from('medication_logs')
      .select('*')
      .eq('is_demo', false);

    if (scheduleIdsChunk && scheduleIdsChunk.length > 0) {
      query = query.in('schedule_id', scheduleIdsChunk);
    }

    const { data, error } = await query
      .order('log_date', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + pageSize - 1);

    if (error) {
      throw new Error(error.message);
    }

    const pageRows = ((data ?? []) as MedicationLog[]).filter(
      (row) => !row.is_demo,
    );
    results.push(...pageRows);

    if (!data || data.length < pageSize) {
      break;
    }

    from += pageSize;
  }

  return results;
}

/**
 * Fetches all non-demo medication logs using deterministic range pagination
 * so clinic-wide dashboards never silently truncate at PostgREST's 1,000-row cap.
 */
export async function fetchAllNonDemoLogs(
  supabase: IngatObatSupabaseClient,
  options: FetchNonDemoLogsOptions = {},
): Promise<MedicationLog[]> {
  const pageSize = Math.max(1, options.pageSize ?? DEFAULT_LOGS_PAGE_SIZE);
  const { scheduleIds } = options;

  if (scheduleIds !== undefined) {
    if (scheduleIds.length === 0) {
      return [];
    }

    const allLogs: MedicationLog[] = [];
    for (let i = 0; i < scheduleIds.length; i += SCHEDULE_ID_CHUNK_SIZE) {
      const chunk = scheduleIds.slice(i, i + SCHEDULE_ID_CHUNK_SIZE);
      const batchLogs = await fetchPaginatedBatch(supabase, pageSize, chunk);
      allLogs.push(...batchLogs);
    }
    return allLogs;
  }

  return fetchPaginatedBatch(supabase, pageSize);
}
