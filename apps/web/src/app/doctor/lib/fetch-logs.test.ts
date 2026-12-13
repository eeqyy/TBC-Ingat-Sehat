import { describe, expect, it, vi } from 'vitest';
import type { IngatObatSupabaseClient, MedicationLog } from '@ingat-obat/shared';
import {
  DEFAULT_LOGS_PAGE_SIZE,
  fetchAllNonDemoLogs,
} from './fetch-logs';

function makeLog(index: number, overrides: Partial<MedicationLog> = {}): MedicationLog {
  const day = String((index % 28) + 1).padStart(2, '0');
  return {
    id: `log-${String(index).padStart(4, '0')}`,
    schedule_id: 'sched-1',
    patient_id: 'patient-1',
    log_date: `2026-12-${day}`,
    scheduled_time: '07:00',
    scheduled_at: `2026-12-${day}T00:00:00.000Z`,
    status: 'taken',
    taken_at: `2026-12-${day}T00:05:00.000Z`,
    is_demo: false,
    created_at: `2026-12-${day}T00:00:00.000Z`,
    updated_at: `2026-12-${day}T00:05:00.000Z`,
    ...overrides,
  };
}

function createMockSupabaseForLogs(rows: MedicationLog[]) {
  const calls: Array<{
    from: number;
    to: number;
    orders: Array<{ col: string; ascending: boolean }>;
    eqCalls: Array<[string, unknown]>;
    inCalls: Array<[string, unknown[]]>;
  }> = [];

  const client = {
    from: vi.fn(() => {
      const orders: Array<{ col: string; ascending: boolean }> = [];
      const eqCalls: Array<[string, unknown]> = [];
      const inCalls: Array<[string, unknown[]]> = [];

      const builder = {
        select: vi.fn(() => builder),
        eq: vi.fn((col: string, val: unknown) => {
          eqCalls.push([col, val]);
          return builder;
        }),
        in: vi.fn((col: string, vals: unknown[]) => {
          inCalls.push([col, vals]);
          return builder;
        }),
        order: vi.fn((col: string, opts?: { ascending?: boolean }) => {
          orders.push({ col, ascending: opts?.ascending ?? true });
          return builder;
        }),
        range: vi.fn(async (from: number, to: number) => {
          calls.push({ from, to, orders: [...orders], eqCalls: [...eqCalls], inCalls: [...inCalls] });
          let filtered = rows;
          for (const [col, val] of eqCalls) {
            if (col === 'is_demo') {
              filtered = filtered.filter((r) => r.is_demo === val);
            }
          }
          for (const [col, vals] of inCalls) {
            if (col === 'schedule_id') {
              filtered = filtered.filter((r) => vals.includes(r.schedule_id));
            }
          }
          return {
            data: filtered.slice(from, to + 1),
            error: null,
          };
        }),
      };

      return builder;
    }),
  };

  return {
    client: client as unknown as IngatObatSupabaseClient,
    calls,
  };
}

describe('fetchAllNonDemoLogs', () => {
  it('paginates across multiple pages (>1000 rows) with deterministic ordering and no truncation', async () => {
    const totalRows = 2050;
    const dataset = Array.from({ length: totalRows }, (_, i) => makeLog(i));
    const { client, calls } = createMockSupabaseForLogs(dataset);

    const result = await fetchAllNonDemoLogs(client);

    expect(DEFAULT_LOGS_PAGE_SIZE).toBe(1000);
    expect(result).toHaveLength(totalRows);
    expect(result[0]?.id).toBe('log-0000');
    expect(result[1000]?.id).toBe('log-1000');
    expect(result[2049]?.id).toBe('log-2049');

    expect(calls).toHaveLength(3);
    expect(calls[0]).toMatchObject({
      from: 0,
      to: 999,
      orders: [
        { col: 'log_date', ascending: true },
        { col: 'id', ascending: true },
      ],
      eqCalls: [['is_demo', false]],
    });
    expect(calls[1]).toMatchObject({ from: 1000, to: 1999 });
    expect(calls[2]).toMatchObject({ from: 2000, to: 2999 });
  });

  it('handles exact page-size multiples (e.g. 2000 rows) without losing or duplicating rows', async () => {
    const dataset = Array.from({ length: 2000 }, (_, i) => makeLog(i));
    const { client, calls } = createMockSupabaseForLogs(dataset);

    const result = await fetchAllNonDemoLogs(client, { pageSize: 1000 });

    expect(result).toHaveLength(2000);
    expect(new Set(result.map((r) => r.id)).size).toBe(2000);
    expect(calls).toHaveLength(3);
    expect(calls[2]).toMatchObject({ from: 2000, to: 2999 });
  });

  it('returns empty array immediately when scheduleIds is explicitly empty', async () => {
    const dataset = [makeLog(0)];
    const { client, calls } = createMockSupabaseForLogs(dataset);

    const result = await fetchAllNonDemoLogs(client, { scheduleIds: [] });

    expect(result).toEqual([]);
    expect(calls).toHaveLength(0);
  });

  it('filters by scheduleIds and excludes any is_demo rows', async () => {
    const dataset = [
      makeLog(0, { schedule_id: 'sched-a', is_demo: false }),
      makeLog(1, { schedule_id: 'sched-a', is_demo: true }),
      makeLog(2, { schedule_id: 'sched-b', is_demo: false }),
    ];
    const { client, calls } = createMockSupabaseForLogs(dataset);

    const result = await fetchAllNonDemoLogs(client, {
      scheduleIds: ['sched-a'],
      pageSize: 500,
    });

    expect(result).toHaveLength(1);
    expect(result[0]?.id).toBe('log-0000');
    expect(calls[0]?.inCalls).toEqual([['schedule_id', ['sched-a']]]);
  });
});
