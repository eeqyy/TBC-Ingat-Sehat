import { describe, it, expect } from 'vitest';
import type { MedicationLog, TreatmentSchedule } from '../src';
import {
  toLocalDateString,
  localDateTimeToUtcIso,
  getTreatmentDayInfo,
  isScheduledOnDate,
  computeStatusAtTime,
  computeUndoStatus,
  calculateAdherenceSummary,
} from '../src';

function makeSchedule(overrides: Partial<TreatmentSchedule> = {}): TreatmentSchedule {
  return {
    id: 'sched-1',
    patient_id: 'patient-1',
    doctor_id: 'doctor-1',
    start_date: '2026-01-01',
    timezone: 'Asia/Jakarta',
    duration_days: 180,
    intensive_days: 60,
    reminder_times: ['07:00'],
    intensive_frequency_type: 'daily',
    intensive_frequency_days: [],
    continuation_frequency_type: 'specific_days',
    continuation_frequency_days: [1, 3, 5], // Mon, Wed, Fri
    doctor_notes: null,
    puskesmas_name: 'Puskesmas Garut',
    puskesmas_phone: '08123456789',
    puskesmas_maps_url: null,
    is_active: true,
    updated_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeLog(
  logDate: string,
  scheduledTime: string,
  status: MedicationLog['status'],
  overrides: Partial<MedicationLog> = {},
): MedicationLog {
  const scheduledAt = localDateTimeToUtcIso(logDate, scheduledTime, 'Asia/Jakarta');
  return {
    id: `log-${logDate}-${scheduledTime}-${overrides.is_demo ? 'demo' : 'real'}`,
    schedule_id: 'sched-1',
    patient_id: 'patient-1',
    log_date: logDate,
    scheduled_time: scheduledTime,
    scheduled_at: scheduledAt,
    status,
    taken_at: status === 'taken' ? scheduledAt : null,
    is_demo: false,
    created_at: scheduledAt,
    updated_at: scheduledAt,
    ...overrides,
  };
}

function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

describe('WIB date/time utilities', () => {
  it('evaluates 00:05 WIB as the next calendar day regardless of UTC date', () => {
    expect(toLocalDateString(new Date('2026-12-11T17:05:00.000Z'), 'Asia/Jakarta')).toBe(
      '2026-12-12',
    );
    expect(toLocalDateString(new Date('2026-12-11T16:59:59.000Z'), 'Asia/Jakarta')).toBe(
      '2026-12-11',
    );
    // Default timezone should be Asia/Jakarta
    expect(toLocalDateString(new Date('2026-12-11T17:00:00.000Z'))).toBe('2026-12-12');
  });

  it('converts WIB local date and HH:MM to exact UTC ISO string independent of host TZ', () => {
    expect(localDateTimeToUtcIso('2026-12-12', '07:00', 'Asia/Jakarta')).toBe(
      '2026-12-12T00:00:00.000Z',
    );
    expect(localDateTimeToUtcIso('2026-12-12', '00:05', 'Asia/Jakarta')).toBe(
      '2026-12-11T17:05:00.000Z',
    );
    expect(localDateTimeToUtcIso('2026-12-12', '23:30')).toBe('2026-12-12T16:30:00.000Z');
  });
});

describe('Two-phase treatment schedule engine', () => {
  it('transitions from intensive on Day 60 to continuation on Day 61', () => {
    const schedule = makeSchedule({ start_date: '2026-01-01', intensive_days: 60, duration_days: 180 });
    // 2026 is not a leap year: Jan (31) + Feb (28) = 59 days.
    // Day 1 = 2026-01-01, Day 60 = 2026-03-01 (Sunday), Day 61 = 2026-03-02 (Monday), Day 62 = 2026-03-03 (Tuesday).
    const day60 = getTreatmentDayInfo(schedule, new Date('2026-03-01T01:00:00.000Z')); // 08:00 WIB
    expect(day60).toEqual({
      dayNumber: 60,
      totalDays: 180,
      phase: 'intensive',
      isActiveDay: true,
      isCompleted: false,
    });

    const day61Mon = getTreatmentDayInfo(schedule, new Date('2026-03-02T01:00:00.000Z'));
    expect(day61Mon).toEqual({
      dayNumber: 61,
      totalDays: 180,
      phase: 'continuation',
      isActiveDay: true, // Monday is in [1, 3, 5]
      isCompleted: false,
    });

    const day62Tue = getTreatmentDayInfo(schedule, new Date('2026-03-03T01:00:00.000Z'));
    expect(day62Tue).toEqual({
      dayNumber: 62,
      totalDays: 180,
      phase: 'continuation',
      isActiveDay: false, // Tuesday is a rest day
      isCompleted: false,
    });
  });

  it('handles pre-start, final day, and post-completion dates cleanly', () => {
    const schedule = makeSchedule({ start_date: '2026-01-01', duration_days: 180 });

    const beforeStart = getTreatmentDayInfo(schedule, new Date('2025-12-31T01:00:00.000Z'));
    expect(beforeStart.dayNumber).toBe(0);
    expect(beforeStart.phase).toBe('intensive');
    expect(beforeStart.isActiveDay).toBe(false);
    expect(beforeStart.isCompleted).toBe(false);

    const day180 = getTreatmentDayInfo(schedule, new Date('2026-06-29T01:00:00.000Z'));
    expect(day180.dayNumber).toBe(180);
    expect(day180.phase).toBe('continuation');
    expect(day180.isCompleted).toBe(false);

    const day181 = getTreatmentDayInfo(schedule, new Date('2026-06-30T01:00:00.000Z'));
    expect(day181.dayNumber).toBe(180);
    expect(day181.phase).toBe('continuation');
    expect(day181.isActiveDay).toBe(false);
    expect(day181.isCompleted).toBe(true);
  });

  it('evaluates isScheduledOnDate for daily intensive and specific_days continuation phases', () => {
    const schedule = makeSchedule({ start_date: '2026-01-01', intensive_days: 60, duration_days: 180 });

    expect(isScheduledOnDate(schedule, '2025-12-31')).toBe(false);
    expect(isScheduledOnDate(schedule, '2026-01-01')).toBe(true); // Day 1 intensive daily
    expect(isScheduledOnDate(schedule, '2026-03-01')).toBe(true); // Day 60 intensive daily (Sun)
    expect(isScheduledOnDate(schedule, '2026-03-02')).toBe(true); // Day 61 continuation Mon
    expect(isScheduledOnDate(schedule, '2026-03-03')).toBe(false); // Day 62 continuation Tue (rest)
    expect(isScheduledOnDate(schedule, '2026-03-04')).toBe(true); // Day 63 continuation Wed
    expect(isScheduledOnDate(schedule, '2026-03-05')).toBe(false); // Day 64 continuation Thu (rest)
    expect(isScheduledOnDate(schedule, '2026-03-06')).toBe(true); // Day 65 continuation Fri
    expect(isScheduledOnDate(schedule, '2026-03-07')).toBe(false); // Day 66 continuation Sat (rest)
    expect(isScheduledOnDate(schedule, '2026-03-08')).toBe(false); // Day 67 continuation Sun (rest)
    expect(isScheduledOnDate(schedule, '2026-06-30')).toBe(false); // Day 181 out of range
  });
});

describe('computeStatusAtTime & computeUndoStatus', () => {
  it('returns escalated_30 at +35m, reminded_15 at +20m, pending before +15m, and missed after WIB midnight', () => {
    const log = {
      log_date: '2026-12-12',
      scheduled_at: localDateTimeToUtcIso('2026-12-12', '07:00', 'Asia/Jakarta'), // 2026-12-12T00:00:00.000Z
    };

    expect(computeUndoStatus(log, new Date('2026-12-11T23:55:00.000Z'), 'Asia/Jakarta')).toBe('pending');
    expect(computeUndoStatus(log, new Date('2026-12-12T00:14:59.000Z'), 'Asia/Jakarta')).toBe('pending');
    expect(computeUndoStatus(log, new Date('2026-12-12T00:15:00.000Z'), 'Asia/Jakarta')).toBe('reminded_15');
    expect(computeUndoStatus(log, new Date('2026-12-12T00:20:00.000Z'), 'Asia/Jakarta')).toBe('reminded_15');
    expect(computeUndoStatus(log, new Date('2026-12-12T00:30:00.000Z'), 'Asia/Jakarta')).toBe('escalated_30');
    expect(computeUndoStatus(log, new Date('2026-12-12T00:35:00.000Z'), 'Asia/Jakarta')).toBe('escalated_30');

    // 2026-12-12T17:01:00.000Z is 00:01 WIB on 2026-12-13 (> log_date 2026-12-12)
    expect(computeUndoStatus(log, new Date('2026-12-12T17:01:00.000Z'), 'Asia/Jakarta')).toBe('missed');
  });

  it('marks late-night dose as missed once WIB crosses midnight even if under 15 minutes elapsed', () => {
    const lateScheduledAt = localDateTimeToUtcIso('2026-12-11', '23:55', 'Asia/Jakarta'); // 2026-12-11T16:55:00Z
    // 10 minutes later is 00:05 WIB on 2026-12-12
    expect(
      computeStatusAtTime(lateScheduledAt, new Date('2026-12-11T17:05:00.000Z'), '2026-12-11', 'Asia/Jakarta'),
    ).toBe('missed');
  });
});

describe('calculateAdherenceSummary', () => {
  it('marks continuation non-scheduled days as rest without reducing compliancePercent or unlockedBadges', () => {
    const schedule = makeSchedule({
      start_date: '2026-01-01',
      intensive_days: 60,
      duration_days: 180,
      reminder_times: ['07:00'],
      intensive_frequency_type: 'daily',
      continuation_frequency_type: 'specific_days',
      continuation_frequency_days: [1, 3, 5],
    });

    // Generate taken logs for all scheduled days from Day 1 through Day 70 (10 full weeks)
    // Day 1..60 = 60 daily slots.
    // Day 61 (Mon Mar 2) .. Day 70 (Wed Mar 11):
    // Scheduled dates in 61..70: Mar 2 (Mon, d61), Mar 4 (Wed, d63), Mar 6 (Fri, d65), Mar 9 (Mon, d68), Mar 11 (Wed, d70) = 5 slots.
    // Total scheduled slots = 65.
    const logs: MedicationLog[] = [];
    for (let offset = 0; offset < 70; offset++) {
      const dateStr = addDays('2026-01-01', offset);
      if (isScheduledOnDate(schedule, dateStr)) {
        logs.push(makeLog(dateStr, '07:00', 'taken'));
      }
    }

    // Evaluate at end of Day 70 (2026-03-11 10:00 WIB)
    const now = new Date('2026-03-11T03:00:00.000Z');
    const summary = calculateAdherenceSummary(schedule, logs, now);

    expect(summary.totalScheduledSlots).toBe(65);
    expect(summary.takenSlots).toBe(65);
    expect(summary.compliancePercent).toBe(100);
    // Rest days in continuation phase must be 'rest'
    expect(summary.dayStatuses['2026-03-03']).toBe('rest'); // Tue (Day 62)
    expect(summary.dayStatuses['2026-03-05']).toBe('rest'); // Thu (Day 64)
    expect(summary.dayStatuses['2026-03-07']).toBe('rest'); // Sat (Day 66)
    expect(summary.dayStatuses['2026-03-08']).toBe('rest'); // Sun (Day 67)
    // Scheduled days taken must be 'full'
    expect(summary.dayStatuses['2026-03-02']).toBe('full');
    expect(summary.dayStatuses['2026-03-04']).toBe('full');
    // All 10 weeks (1..10) unlocked, including Week 9 (days 57..63) and Week 10 (days 64..70)
    expect(summary.unlockedBadges).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('completely ignores rows with is_demo: true in compliance, dayStatuses, and badges', () => {
    const schedule = makeSchedule({
      start_date: '2026-01-01',
      duration_days: 14,
      intensive_days: 10,
      reminder_times: ['07:00'],
    });

    const logs: MedicationLog[] = [
      // Real taken for days 1..6, missing day 7, plus demo taken on day 7
      makeLog('2026-01-01', '07:00', 'taken'),
      makeLog('2026-01-02', '07:00', 'taken'),
      makeLog('2026-01-03', '07:00', 'taken'),
      makeLog('2026-01-04', '07:00', 'taken'),
      makeLog('2026-01-05', '07:00', 'taken'),
      makeLog('2026-01-06', '07:00', 'taken'),
      makeLog('2026-01-07', '07:00', 'taken', { is_demo: true }),
      // Extra demo escalated row on scheduled day 8 should also be ignored
      makeLog('2026-01-08', '07:00', 'escalated_30', { is_demo: true }),
    ];

    const now = new Date('2026-01-08T01:00:00.000Z'); // Day 8 (intensive daily), 08:00 WIB
    const summary = calculateAdherenceSummary(schedule, logs, now);

    expect(summary.takenSlots).toBe(6);
    expect(summary.totalScheduledSlots).toBe(8);
    expect(summary.compliancePercent).toBe(75);
    expect(summary.dayStatuses['2026-01-07']).toBe('missed'); // demo taken ignored
    expect(summary.dayStatuses['2026-01-08']).toBe('pending'); // demo escalated ignored
    expect(summary.unlockedBadges).toEqual([]); // Week 1 not unlocked because day 7 real log not taken
  });

  it('unlocks weekly badges for active continuation weeks once all scheduled slots in that week are taken, and supports week 26', () => {
    const schedule = makeSchedule({
      start_date: '2026-01-01',
      intensive_days: 60,
      duration_days: 180,
      reminder_times: ['07:00'],
      intensive_frequency_type: 'daily',
      continuation_frequency_type: 'specific_days',
      continuation_frequency_days: [1, 3, 5],
    });

    // Take every scheduled dose across all 180 days (weeks 1..26)
    const allLogs: MedicationLog[] = [];
    for (let offset = 0; offset < 180; offset++) {
      const dateStr = addDays('2026-01-01', offset);
      if (isScheduledOnDate(schedule, dateStr)) {
        allLogs.push(makeLog(dateStr, '07:00', 'taken'));
      }
    }

    const endNow = new Date('2026-06-29T03:00:00.000Z'); // Day 180, 10:00 WIB
    const fullSummary = calculateAdherenceSummary(schedule, allLogs, endNow);
    expect(fullSummary.compliancePercent).toBe(100);
    expect(fullSummary.unlockedBadges).toHaveLength(26);
    expect(fullSummary.unlockedBadges[0]).toBe(1);
    expect(fullSummary.unlockedBadges[25]).toBe(26);
  });

  it('handles multi-slot days: full, partial, escalated, missed, and pending', () => {
    const schedule = makeSchedule({
      start_date: '2026-05-01',
      duration_days: 30,
      intensive_days: 15,
      reminder_times: ['07:00', '19:00'],
    });

    const logs: MedicationLog[] = [
      // Day 1 (May 1): 2/2 taken -> full
      makeLog('2026-05-01', '07:00', 'taken'),
      makeLog('2026-05-01', '19:00', 'taken'),
      // Day 2 (May 2): 1/2 taken -> partial
      makeLog('2026-05-02', '07:00', 'taken'),
      makeLog('2026-05-02', '19:00', 'missed'),
      // Day 3 (May 3): 0/2 taken (past) -> missed
      makeLog('2026-05-03', '07:00', 'missed'),
      makeLog('2026-05-03', '19:00', 'missed'),
      // Day 4 (May 4, today): 0/2 taken with one escalated_30 -> escalated
      makeLog('2026-05-04', '07:00', 'escalated_30'),
      makeLog('2026-05-04', '19:00', 'pending'),
    ];

    const now = new Date('2026-05-04T01:00:00.000Z'); // May 4, 08:00 WIB
    const summary = calculateAdherenceSummary(schedule, logs, now);

    expect(summary.dayStatuses['2026-05-01']).toBe('full');
    expect(summary.dayStatuses['2026-05-02']).toBe('partial');
    expect(summary.dayStatuses['2026-05-03']).toBe('missed');
    expect(summary.dayStatuses['2026-05-04']).toBe('escalated');
    expect(summary.takenSlots).toBe(3);
    expect(summary.totalScheduledSlots).toBe(8);
    expect(summary.compliancePercent).toBe(38); // Math.round(3/8 * 100)
  });

  it('marks today multi-slot day with 1 of 2 taken and 1 pending as partial', () => {
    const schedule = makeSchedule({
      start_date: '2026-05-01',
      duration_days: 30,
      intensive_days: 15,
      reminder_times: ['07:00', '19:00'],
    });

    const logs: MedicationLog[] = [
      makeLog('2026-05-01', '07:00', 'taken'),
      makeLog('2026-05-01', '19:00', 'pending'),
    ];

    const now = new Date('2026-05-01T01:00:00.000Z'); // May 1, 08:00 WIB
    const summary = calculateAdherenceSummary(schedule, logs, now);

    expect(summary.dayStatuses['2026-05-01']).toBe('partial');
    expect(summary.takenSlots).toBe(1);
    expect(summary.totalScheduledSlots).toBe(2);
    expect(summary.compliancePercent).toBe(50);
  });
});
