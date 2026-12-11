import { DEFAULT_TIMEZONE, WEEKLY_BADGES } from './constants';
import {
  addDaysToDateString,
  diffCalendarDays,
  isScheduledOnDate,
  toLocalDateString,
} from './schedule';
import type { MedicationLog, TreatmentSchedule } from './types';

/** Calendar day adherence status rendered across patient, PMO, and doctor dashboards. */
export type AdherenceDayStatus =
  | 'full'
  | 'partial'
  | 'pending'
  | 'escalated'
  | 'missed'
  | 'rest';

/** Aggregated adherence metrics, unlocked weekly badges, and daily status map. */
export interface AdherenceSummary {
  compliancePercent: number;
  takenSlots: number;
  totalScheduledSlots: number;
  unlockedBadges: number[];
  dayStatuses: Record<string, AdherenceDayStatus>;
}

function normalizeSlotTime(time: string): string {
  return time.trim().slice(0, 5);
}

/** Calculates adherence summary, weekly badges, and per-day status while strictly excluding demo logs. */
export function calculateAdherenceSummary(
  schedule: TreatmentSchedule,
  logs: MedicationLog[],
  now: Date = new Date(),
): AdherenceSummary {
  const realLogs = logs.filter((log) => !log.is_demo);

  const timeZone = schedule.timezone || DEFAULT_TIMEZONE;
  const todayLocal = toLocalDateString(now, timeZone);
  const currentDayNumber = diffCalendarDays(schedule.start_date, todayLocal) + 1;

  // Group real logs by date and normalized HH:MM slot (preferring 'taken', then latest updated_at).
  const logsByDate = new Map<string, Map<string, MedicationLog>>();
  for (const log of realLogs) {
    let slotMap = logsByDate.get(log.log_date);
    if (!slotMap) {
      slotMap = new Map<string, MedicationLog>();
      logsByDate.set(log.log_date, slotMap);
    }
    const slotKey = normalizeSlotTime(log.scheduled_time);
    const existing = slotMap.get(slotKey);
    if (
      !existing ||
      (log.status === 'taken' && existing.status !== 'taken') ||
      (log.status === existing.status && log.updated_at > existing.updated_at)
    ) {
      slotMap.set(slotKey, log);
    }
  }

  const normalizedSlots = schedule.reminder_times.map(normalizeSlotTime);
  const slotsPerScheduledDay = normalizedSlots.length;

  const dayStatuses: Record<string, AdherenceDayStatus> = {};
  const daySlotStats = new Map<number, { scheduled: number; taken: number }>();

  let totalScheduledSlots = 0;
  let takenSlots = 0;

  for (let day = 1; day <= schedule.duration_days; day++) {
    const dateStr = addDaysToDateString(schedule.start_date, day - 1);

    if (!isScheduledOnDate(schedule, dateStr)) {
      dayStatuses[dateStr] = 'rest';
      daySlotStats.set(day, { scheduled: 0, taken: 0 });
      continue;
    }

    const slotMap = logsByDate.get(dateStr);
    let takenCount = 0;
    let hasEscalated = false;
    let hasMissed = false;

    for (const slotTime of normalizedSlots) {
      const slotLog = slotMap?.get(slotTime);
      if (!slotLog) {
        continue;
      }
      if (slotLog.status === 'taken') {
        takenCount += 1;
      } else if (slotLog.status === 'escalated_30') {
        hasEscalated = true;
      } else if (slotLog.status === 'missed') {
        hasMissed = true;
      }
    }

    let status: AdherenceDayStatus;
    if (slotsPerScheduledDay > 0 && takenCount === slotsPerScheduledDay) {
      status = 'full';
    } else if (takenCount > 0) {
      status = 'partial';
    } else if (hasEscalated) {
      status = 'escalated';
    } else if (dateStr < todayLocal || hasMissed) {
      status = 'missed';
    } else {
      status = 'pending';
    }

    dayStatuses[dateStr] = status;
    daySlotStats.set(day, { scheduled: slotsPerScheduledDay, taken: takenCount });

    if (dateStr <= todayLocal) {
      totalScheduledSlots += slotsPerScheduledDay;
      takenSlots += takenCount;
    }
  }

  const unlockedBadges: number[] = [];
  const totalWeeks = Math.min(
    WEEKLY_BADGES.length,
    Math.ceil(schedule.duration_days / 7),
  );

  for (let week = 1; week <= totalWeeks; week++) {
    const weekStartDay = (week - 1) * 7 + 1;
    if (weekStartDay > currentDayNumber) {
      break;
    }

    const weekEndDay = Math.min(week * 7, schedule.duration_days);
    let weekScheduled = 0;
    let weekTaken = 0;

    for (let day = weekStartDay; day <= weekEndDay; day++) {
      const stats = daySlotStats.get(day);
      if (stats) {
        weekScheduled += stats.scheduled;
        weekTaken += stats.taken;
      }
    }

    if (weekScheduled > 0 && weekTaken === weekScheduled) {
      unlockedBadges.push(week);
    }
  }

  const compliancePercent =
    totalScheduledSlots === 0
      ? 0
      : Math.round((takenSlots / totalScheduledSlots) * 100);

  return {
    compliancePercent,
    takenSlots,
    totalScheduledSlots,
    unlockedBadges,
    dayStatuses,
  };
}
