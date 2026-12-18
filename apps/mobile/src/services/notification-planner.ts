import {
  DEFAULT_TIMEZONE,
  addDaysToDateString,
  diffCalendarDays,
  isScheduledOnDate,
  localDateTimeToUtcIso,
  toLocalDateString,
  type TreatmentSchedule,
} from '@ingat-obat/shared';

export type PlannedNotificationStage = 'minute_0' | 'minute_15';

export interface PlannedNotification {
  id: string;
  scheduleId: string;
  logDate: string;
  scheduledTime: string;
  stage: PlannedNotificationStage;
  triggerDate: Date;
  title: string;
  body: string;
}

const MS_PER_MINUTE = 60_000;
const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

function normalizeSlotTimes(reminderTimes: readonly string[]): string[] {
  const unique = new Set<string>();
  for (const raw of reminderTimes) {
    const normalized = raw.trim().slice(0, 5);
    if (TIME_HHMM_REGEX.test(normalized)) {
      unique.add(normalized);
    }
  }
  return Array.from(unique).sort((a, b) => a.localeCompare(b));
}

/**
 * Builds deterministic 0-minute and 15-minute local reminder triggers for the next `daysAhead` days.
 * Respects WIB (or schedule.timezone), active intensive/continuation day schedules, and skips past timestamps.
 */
export function buildUpcomingNotificationPlan(
  schedule: TreatmentSchedule,
  now: Date = new Date(),
  daysAhead: number = 7,
): PlannedNotification[] {
  if (!schedule.is_active || schedule.duration_days <= 0 || daysAhead <= 0) {
    return [];
  }

  const timeZone = schedule.timezone || DEFAULT_TIMEZONE;
  const todayLocal = toLocalDateString(now, timeZone);
  const slotTimes = normalizeSlotTimes(schedule.reminder_times);
  if (slotTimes.length === 0) {
    return [];
  }

  const nowMs = now.getTime();
  const planned: PlannedNotification[] = [];

  for (let offset = 0; offset < daysAhead; offset += 1) {
    const logDate = addDaysToDateString(todayLocal, offset);
    const dayNumber = diffCalendarDays(schedule.start_date, logDate) + 1;

    if (dayNumber < 1 || dayNumber > schedule.duration_days) {
      continue;
    }
    if (!isScheduledOnDate(schedule, logDate)) {
      continue;
    }

    for (const scheduledTime of slotTimes) {
      const scheduledAtIso = localDateTimeToUtcIso(
        logDate,
        scheduledTime,
        timeZone,
      );
      const scheduledMs = new Date(scheduledAtIso).getTime();

      const minute0Date = new Date(scheduledMs);
      if (minute0Date.getTime() > nowMs) {
        planned.push({
          id: `${schedule.id}:${logDate}:${scheduledTime}:minute_0`,
          scheduleId: schedule.id,
          logDate,
          scheduledTime,
          stage: 'minute_0',
          triggerDate: minute0Date,
          title: 'Waktunya Minum Obat TBC',
          body: `Jadwal pukul ${scheduledTime} WIB (Hari ke-${dayNumber}). Siapkan air putih dan catat setelah diminum.`,
        });
      }

      const minute15Date = new Date(scheduledMs + 15 * MS_PER_MINUTE);
      if (minute15Date.getTime() > nowMs) {
        planned.push({
          id: `${schedule.id}:${logDate}:${scheduledTime}:minute_15`,
          scheduleId: schedule.id,
          logDate,
          scheduledTime,
          stage: 'minute_15',
          triggerDate: minute15Date,
          title: 'Pengingat Lembut Minum Obat',
          body: `Sudah 15 menit dari jadwal pukul ${scheduledTime} WIB. Jangan lupa minum obat dan tekan tombol konfirmasi.`,
        });
      }
    }
  }

  planned.sort((a, b) => a.triggerDate.getTime() - b.triggerDate.getTime());
  return planned;
}
