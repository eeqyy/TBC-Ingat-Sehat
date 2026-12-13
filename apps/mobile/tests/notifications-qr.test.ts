import { describe, expect, it } from 'vitest';
import type { TreatmentSchedule } from '@ingat-obat/shared';
import { buildUpcomingNotificationPlan } from '../src/services/notifications';
import { handlePatientQrScan } from '../src/services/qr-handler';

function makeSchedule(
  overrides: Partial<TreatmentSchedule> = {},
): TreatmentSchedule {
  return {
    id: 'sched-1',
    patient_id: 'patient-1',
    doctor_id: 'doctor-1',
    start_date: '2026-12-01',
    timezone: 'Asia/Jakarta',
    duration_days: 180,
    intensive_days: 60,
    reminder_times: ['07:00', '19:00'],
    intensive_frequency_type: 'daily',
    intensive_frequency_days: [0, 1, 2, 3, 4, 5, 6],
    continuation_frequency_type: 'specific_days',
    continuation_frequency_days: [1, 3, 5],
    doctor_notes: 'Minum sesudah makan',
    puskesmas_name: 'Puskesmas Tarogong',
    puskesmas_phone: '081234567890',
    puskesmas_maps_url: 'https://maps.google.com/?q=Puskesmas+Tarogong',
    is_active: true,
    updated_at: '2026-12-01T00:00:00Z',
    ...overrides,
  };
}

describe('buildUpcomingNotificationPlan', () => {
  it('creates minute_0 and minute_15 triggers per active slot in WIB and skips past triggers', () => {
    const schedule = makeSchedule({
      start_date: '2026-12-01',
      reminder_times: ['07:00', '19:00'],
    });
    // 2026-12-01 07:05:00 WIB = 2026-12-01T00:05:00Z
    // 07:00 minute_0 is in the past (skipped), 07:00 minute_15 (07:15 WIB) is in the future!
    const now = new Date('2026-12-01T00:05:00.000Z');
    const plan = buildUpcomingNotificationPlan(schedule, now, 2);

    // Day 1 (2026-12-01): 07:15 (m15), 19:00 (m0), 19:15 (m15) -> 3 triggers
    // Day 2 (2026-12-02): 07:00 (m0), 07:15 (m15), 19:00 (m0), 19:15 (m15) -> 4 triggers
    expect(plan).toHaveLength(7);

    expect(plan[0]).toMatchObject({
      logDate: '2026-12-01',
      scheduledTime: '07:00',
      stage: 'minute_15',
    });
    expect(plan[0].triggerDate.toISOString()).toBe('2026-12-01T00:15:00.000Z');

    expect(plan[1]).toMatchObject({
      logDate: '2026-12-01',
      scheduledTime: '19:00',
      stage: 'minute_0',
    });
    expect(plan[1].triggerDate.toISOString()).toBe('2026-12-01T12:00:00.000Z');

    expect(plan[2]).toMatchObject({
      logDate: '2026-12-01',
      scheduledTime: '19:00',
      stage: 'minute_15',
    });
    expect(plan[2].triggerDate.toISOString()).toBe('2026-12-01T12:15:00.000Z');

    for (const item of plan) {
      expect(item.triggerDate.getTime()).toBeGreaterThan(now.getTime());
    }
  });

  it('respects continuation phase specific_days and skips rest days', () => {
    // Start 2026-10-01, intensive_days = 60 -> Day 60 is 2026-11-29 (Sun)
    // Day 61 = 2026-11-30 (Mon = 1), Day 62 = 2026-12-01 (Tue = 2), Day 63 = 2026-12-02 (Wed = 3)
    const schedule = makeSchedule({
      start_date: '2026-10-01',
      duration_days: 180,
      intensive_days: 60,
      reminder_times: ['08:00'],
      continuation_frequency_type: 'specific_days',
      continuation_frequency_days: [1, 3, 5],
    });

    // 2026-11-30 06:00 WIB = 2026-11-29T23:00:00Z
    const now = new Date('2026-11-29T23:00:00.000Z');
    // 7 days ahead: Nov 30 (Mon), Dec 1 (Tue-skip), Dec 2 (Wed), Dec 3 (Thu-skip), Dec 4 (Fri), Dec 5 (Sat-skip), Dec 6 (Sun-skip)
    const plan = buildUpcomingNotificationPlan(schedule, now, 7);

    const uniqueDates = Array.from(new Set(plan.map((item) => item.logDate)));
    expect(uniqueDates).toEqual(['2026-11-30', '2026-12-02', '2026-12-04']);
    expect(plan).toHaveLength(6);
  });

  it('returns empty plan when schedule is inactive or past duration_days', () => {
    const inactive = makeSchedule({ is_active: false });
    expect(
      buildUpcomingNotificationPlan(
        inactive,
        new Date('2026-12-01T00:00:00.000Z'),
        7,
      ),
    ).toEqual([]);

    const finished = makeSchedule({
      start_date: '2026-01-01',
      duration_days: 10,
    });
    expect(
      buildUpcomingNotificationPlan(
        finished,
        new Date('2026-12-01T00:00:00.000Z'),
        7,
      ),
    ).toEqual([]);
  });
});

describe('handlePatientQrScan', () => {
  it('accepts valid PMO account QR payloads and normalizes email', () => {
    expect(handlePatientQrScan('ingatobat:pmo:keluarga@example.com')).toEqual({
      ok: true,
      pmoEmail: 'keluarga@example.com',
    });

    expect(
      handlePatientQrScan('  ingatobat:pmo:Keluarga.Peduli@Example.COM  '),
    ).toEqual({
      ok: true,
      pmoEmail: 'keluarga.peduli@example.com',
    });
  });

  it('rejects patient QR, invite QR, and arbitrary URLs with friendly Indonesian messages', () => {
    const patientResult = handlePatientQrScan('ingatobat:patient:IO-123456');
    expect(patientResult.ok).toBe(false);
    if (!patientResult.ok) {
      expect(patientResult.message.length).toBeGreaterThan(10);
      expect(patientResult.message).not.toContain('—');
    }

    const inviteResult = handlePatientQrScan('ingatobat:invite:ABC123');
    expect(inviteResult.ok).toBe(false);
    if (!inviteResult.ok) {
      expect(inviteResult.message.length).toBeGreaterThan(10);
      expect(inviteResult.message).not.toContain('—');
    }

    const urlResult = handlePatientQrScan('https://example.com');
    expect(urlResult.ok).toBe(false);
    if (!urlResult.ok) {
      expect(urlResult.message.length).toBeGreaterThan(10);
      expect(urlResult.message).not.toContain('—');
    }

    const emptyResult = handlePatientQrScan('   ');
    expect(emptyResult.ok).toBe(false);
  });
});
