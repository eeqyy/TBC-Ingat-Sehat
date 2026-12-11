import { describe, expect, it, vi } from 'vitest';
import {
  confirmMedicationLog,
  linkPmoByCode,
  linkPmoByEmail,
  resetDemoLogs,
  triggerDemoEscalation,
  undoMedicationLog,
  type IngatObatSupabaseClient,
} from '../src/supabase';
import type { MedicationLog, PmoLink } from '../src/types';

function createMockClient() {
  const rpc = vi.fn();
  const single = vi.fn();
  const select = vi.fn(() => ({ single }));
  const eq = vi.fn(() => ({ select }));
  const update = vi.fn(() => ({ eq }));
  const upsert = vi.fn(() => ({ select }));
  const from = vi.fn(() => ({ update, upsert }));

  return {
    client: { rpc, from } as unknown as IngatObatSupabaseClient,
    mocks: { rpc, from, update, eq, upsert, select, single },
  };
}

describe('Supabase RPC and medication log helpers', () => {
  it('calls link_pmo_by_email with trimmed lowercase email and relationship label', async () => {
    const { client, mocks } = createMockClient();
    const expected: PmoLink = {
      id: 'link-1',
      patient_id: 'pat-1',
      pmo_id: 'pmo-1',
      relationship_label: 'Ibu',
      status: 'active',
      created_at: '2026-12-11T00:00:00.000Z',
      updated_at: '2026-12-11T00:00:00.000Z',
    };
    mocks.rpc.mockResolvedValueOnce({ data: expected, error: null });

    const result = await linkPmoByEmail(client, '  PMO@Example.com ', ' Ibu ');

    expect(mocks.rpc).toHaveBeenCalledWith('link_pmo_by_email', {
      p_pmo_email: 'pmo@example.com',
      p_relationship_label: 'Ibu',
    });
    expect(result).toEqual(expected);
  });

  it('calls link_pmo_by_code with trimmed uppercase invite code', async () => {
    const { client, mocks } = createMockClient();
    const expected: PmoLink = {
      id: 'link-2',
      patient_id: 'pat-1',
      pmo_id: 'pmo-2',
      relationship_label: null,
      status: 'active',
      created_at: '2026-12-11T00:00:00.000Z',
      updated_at: '2026-12-11T00:00:00.000Z',
    };
    mocks.rpc.mockResolvedValueOnce({ data: expected, error: null });

    const result = await linkPmoByCode(client, ' ab12cd ');

    expect(mocks.rpc).toHaveBeenCalledWith('link_pmo_by_code', {
      p_invite_code: 'AB12CD',
      p_relationship_label: null,
    });
    expect(result).toEqual(expected);
  });

  it('calls trigger_demo_escalation and reset_demo_logs', async () => {
    const { client, mocks } = createMockClient();
    const demoLog: MedicationLog = {
      id: 'log-demo',
      schedule_id: 'sched-1',
      patient_id: 'pat-1',
      log_date: '2026-12-11',
      scheduled_time: '07:00',
      scheduled_at: '2026-12-11T00:00:00.000Z',
      status: 'escalated_30',
      taken_at: null,
      is_demo: true,
      created_at: '2026-12-11T00:00:00.000Z',
      updated_at: '2026-12-11T00:30:00.000Z',
    };

    mocks.rpc.mockResolvedValueOnce({ data: demoLog, error: null });
    const triggered = await triggerDemoEscalation(client, 'minute_30');
    expect(mocks.rpc).toHaveBeenCalledWith('trigger_demo_escalation', {
      p_stage: 'minute_30',
    });
    expect(triggered).toEqual(demoLog);

    mocks.rpc.mockResolvedValueOnce({ data: 2, error: null });
    const deletedCount = await resetDemoLogs(client);
    expect(mocks.rpc).toHaveBeenCalledWith('reset_demo_logs');
    expect(deletedCount).toBe(2);
  });

  it('confirms an existing medication log by logId', async () => {
    const { client, mocks } = createMockClient();
    const now = new Date('2026-12-11T00:10:00.000Z');
    const updated: MedicationLog = {
      id: 'log-1',
      schedule_id: 'sched-1',
      patient_id: 'pat-1',
      log_date: '2026-12-11',
      scheduled_time: '07:00',
      scheduled_at: '2026-12-11T00:00:00.000Z',
      status: 'taken',
      taken_at: now.toISOString(),
      is_demo: false,
      created_at: '2026-12-11T00:00:00.000Z',
      updated_at: now.toISOString(),
    };
    mocks.single.mockResolvedValueOnce({ data: updated, error: null });

    const result = await confirmMedicationLog(client, {
      logId: 'log-1',
      now,
    });

    expect(mocks.from).toHaveBeenCalledWith('medication_logs');
    expect(mocks.update).toHaveBeenCalledWith({
      status: 'taken',
      taken_at: now.toISOString(),
      updated_at: now.toISOString(),
    });
    expect(mocks.eq).toHaveBeenCalledWith('id', 'log-1');
    expect(result).toEqual(updated);
  });

  it('confirms by upserting when log row does not yet exist', async () => {
    const { client, mocks } = createMockClient();
    const now = new Date('2026-12-11T00:02:00.000Z');
    const upserted: MedicationLog = {
      id: 'log-2',
      schedule_id: 'sched-1',
      patient_id: 'pat-1',
      log_date: '2026-12-11',
      scheduled_time: '07:00',
      scheduled_at: '2026-12-11T00:00:00.000Z',
      status: 'taken',
      taken_at: now.toISOString(),
      is_demo: false,
      created_at: now.toISOString(),
      updated_at: now.toISOString(),
    };
    mocks.single.mockResolvedValueOnce({ data: upserted, error: null });

    const result = await confirmMedicationLog(client, {
      scheduleId: 'sched-1',
      patientId: 'pat-1',
      logDate: '2026-12-11',
      scheduledTime: '07:00',
      scheduledAt: '2026-12-11T00:00:00.000Z',
      now,
    });

    expect(mocks.upsert).toHaveBeenCalledWith(
      {
        schedule_id: 'sched-1',
        patient_id: 'pat-1',
        log_date: '2026-12-11',
        scheduled_time: '07:00',
        scheduled_at: '2026-12-11T00:00:00.000Z',
        status: 'taken',
        taken_at: now.toISOString(),
        is_demo: false,
        updated_at: now.toISOString(),
      },
      { onConflict: 'schedule_id,log_date,scheduled_time,is_demo' },
    );
    expect(result).toEqual(upserted);
  });

  it('undoes a medication log and restores its accurate WIB time-based status', async () => {
    const { client, mocks } = createMockClient();
    // 07:20 WIB = 00:20 UTC -> 20 minutes after 07:00 WIB => reminded_15
    const now = new Date('2026-12-11T00:20:00.000Z');
    const restored: MedicationLog = {
      id: 'log-1',
      schedule_id: 'sched-1',
      patient_id: 'pat-1',
      log_date: '2026-12-11',
      scheduled_time: '07:00',
      scheduled_at: '2026-12-11T00:00:00.000Z',
      status: 'reminded_15',
      taken_at: null,
      is_demo: false,
      created_at: '2026-12-11T00:00:00.000Z',
      updated_at: now.toISOString(),
    };
    mocks.single.mockResolvedValueOnce({ data: restored, error: null });

    const result = await undoMedicationLog(
      client,
      {
        id: 'log-1',
        log_date: '2026-12-11',
        scheduled_at: '2026-12-11T00:00:00.000Z',
      },
      { now, timeZone: 'Asia/Jakarta' },
    );

    expect(mocks.update).toHaveBeenCalledWith({
      status: 'reminded_15',
      taken_at: null,
      updated_at: now.toISOString(),
    });
    expect(mocks.eq).toHaveBeenCalledWith('id', 'log-1');
    expect(result.status).toBe('reminded_15');
    expect(result.taken_at).toBeNull();
  });

  it('throws descriptive error when Supabase RPC fails', async () => {
    const { client, mocks } = createMockClient();
    mocks.rpc.mockResolvedValueOnce({
      data: null,
      error: { message: 'Akun PMO tidak ditemukan' },
    });

    await expect(
      linkPmoByEmail(client, 'missing@example.com'),
    ).rejects.toThrow('Akun PMO tidak ditemukan');
  });
});
