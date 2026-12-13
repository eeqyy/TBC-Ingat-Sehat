import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as NotificationsModule from 'expo-notifications';
import type { TreatmentSchedule } from '@ingat-obat/shared';
import {
  __setNotificationsModuleForTest,
  buildUpcomingNotificationPlan,
  registerNotificationTapListener,
  syncScheduleNotifications,
} from '../src/services/notifications';
import { handlePatientQrScan } from '../src/services/qr-handler';

const mockSetNotificationHandler = vi.fn();
const mockSetNotificationChannelAsync = vi.fn();
const mockGetPermissionsAsync = vi.fn();
const mockRequestPermissionsAsync = vi.fn();
const mockCancelAllScheduledNotificationsAsync = vi.fn();
const mockScheduleNotificationAsync = vi.fn();
const mockAddNotificationResponseReceivedListener = vi.fn();
const mockGetLastNotificationResponseAsync = vi.fn();

const mockNotificationsModule = {
  AndroidImportance: { HIGH: 4 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  setNotificationHandler: mockSetNotificationHandler,
  setNotificationChannelAsync: mockSetNotificationChannelAsync,
  getPermissionsAsync: mockGetPermissionsAsync,
  requestPermissionsAsync: mockRequestPermissionsAsync,
  cancelAllScheduledNotificationsAsync: mockCancelAllScheduledNotificationsAsync,
  scheduleNotificationAsync: mockScheduleNotificationAsync,
  addNotificationResponseReceivedListener:
    mockAddNotificationResponseReceivedListener,
  getLastNotificationResponseAsync: mockGetLastNotificationResponseAsync,
} as unknown as typeof NotificationsModule;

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

describe('syncScheduleNotifications serialization & cold-start tap listener', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    __setNotificationsModuleForTest(mockNotificationsModule);
    mockSetNotificationChannelAsync.mockResolvedValue(undefined);
    mockGetPermissionsAsync.mockResolvedValue({ granted: true });
    mockRequestPermissionsAsync.mockResolvedValue({ granted: true });
    mockCancelAllScheduledNotificationsAsync.mockResolvedValue(undefined);
    mockScheduleNotificationAsync.mockResolvedValue('notif-id');
    mockAddNotificationResponseReceivedListener.mockReturnValue({
      remove: vi.fn(),
    });
    mockGetLastNotificationResponseAsync.mockResolvedValue(null);
  });

  afterEach(() => {
    __setNotificationsModuleForTest(null);
    vi.useRealTimers();
  });

  it('prevents an earlier slow sync(null) call from cancelling alarms scheduled by a newer sync(schedule) call', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-12-01T00:00:00.000Z'));

    let resolveSlowPermission!: (val: { granted: boolean }) => void;
    const slowPermissionPromise = new Promise<{ granted: boolean }>(
      (resolve) => {
        resolveSlowPermission = resolve;
      },
    );

    mockGetPermissionsAsync
      .mockReturnValueOnce(slowPermissionPromise)
      .mockResolvedValue({ granted: true });

    const activeSchedule = makeSchedule({
      start_date: '2026-12-01',
      reminder_times: ['08:00'],
    });

    // Call 1 (stale null) stalls inside permission check while Call 2 (activeSchedule) is issued.
    const firstCall = syncScheduleNotifications(null, 1);
    const secondCall = syncScheduleNotifications(activeSchedule, 1);

    resolveSlowPermission({ granted: true });
    const [firstResult, secondResult] = await Promise.all([
      firstCall,
      secondCall,
    ]);

    expect(firstResult.scheduledCount).toBe(0);
    expect(secondResult.permissionGranted).toBe(true);
    expect(secondResult.scheduledCount).toBe(2);
    expect(mockCancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(1);
    expect(mockScheduleNotificationAsync).toHaveBeenCalledTimes(2);
  });

  it('handles cold-start getLastNotificationResponseAsync once and ignores duplicate trigger IDs', async () => {
    const coldStartResponse = {
      actionIdentifier: 'default',
      notification: {
        request: {
          identifier: 'cold-start-notif-1',
          content: {
            data: {
              scheduleId: 'sched-1',
              logDate: '2026-12-01',
              scheduledTime: '07:00',
              stage: 'minute_0',
            },
          },
        },
      },
    };
    mockGetLastNotificationResponseAsync.mockResolvedValue(coldStartResponse);

    const onTap = vi.fn();
    const remove1 = registerNotificationTapListener(onTap);

    await vi.waitFor(() => {
      expect(onTap).toHaveBeenCalledTimes(1);
    });
    expect(onTap).toHaveBeenCalledWith({
      scheduleId: 'sched-1',
      logDate: '2026-12-01',
      scheduledTime: '07:00',
      stage: 'minute_0',
    });

    remove1();

    // Re-registering does not fire the same cold-start response a second time.
    const remove2 = registerNotificationTapListener(onTap);
    await Promise.resolve();
    await Promise.resolve();
    expect(onTap).toHaveBeenCalledTimes(1);
    remove2();
  });
});
