import { DEFAULT_TIMEZONE } from './constants';
import type {
  MedicationLog,
  MedicationLogStatus,
  TreatmentSchedule,
} from './types';

const MS_PER_DAY = 86_400_000;
const MS_PER_MINUTE = 60_000;
const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Evaluated treatment progress and active phase for a specific moment. */
export interface TreatmentDayInfo {
  dayNumber: number;
  totalDays: number;
  phase: 'intensive' | 'continuation';
  isActiveDay: boolean;
  isCompleted: boolean;
}

function getDatePartsInTimeZone(
  date: Date,
  timeZone: string,
): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });

  const parts = formatter.formatToParts(date);
  const lookup = (type: Intl.DateTimeFormatPartTypes): number => {
    const found = parts.find((p) => p.type === type);
    return found ? Number(found.value) : 0;
  };

  const rawHour = lookup('hour');
  return {
    year: lookup('year'),
    month: lookup('month'),
    day: lookup('day'),
    hour: rawHour === 24 ? 0 : rawHour,
    minute: lookup('minute'),
    second: lookup('second'),
  };
}

function getTimeZoneOffsetMs(utcMs: number, timeZone: string): number {
  const p = getDatePartsInTimeZone(new Date(utcMs), timeZone);
  const asUtcMs = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, 0);
  return asUtcMs - utcMs;
}

function parseDateStringToUtcMs(dateStr: string): number {
  const match = DATE_REGEX.exec(dateStr);
  if (!match) {
    throw new Error(`Invalid YYYY-MM-DD date string: ${dateStr}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return Date.UTC(year, month - 1, day);
}

/** Formats a Date instance to YYYY-MM-DD in the given IANA timezone (default Asia/Jakarta / WIB). */
export function toLocalDateString(
  date: Date,
  timeZone: string = DEFAULT_TIMEZONE,
): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = formatter.formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value ?? '0000';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

/** Converts a local YYYY-MM-DD date and HH:MM clock time in timeZone to a UTC ISO timestamp. */
export function localDateTimeToUtcIso(
  logDate: string,
  hhmm: string,
  timeZone: string = DEFAULT_TIMEZONE,
): string {
  const dateMatch = DATE_REGEX.exec(logDate);
  if (!dateMatch) {
    throw new Error(`Invalid YYYY-MM-DD date string: ${logDate}`);
  }
  const timeMatch = TIME_REGEX.exec(hhmm);
  if (!timeMatch) {
    throw new Error(`Invalid HH:MM time string: ${hhmm}`);
  }

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);

  const utcGuess = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const offsetFirstPass = getTimeZoneOffsetMs(utcGuess, timeZone);
  const adjustedMs = utcGuess - offsetFirstPass;
  const offsetSecondPass = getTimeZoneOffsetMs(adjustedMs, timeZone);
  const finalUtcMs = utcGuess - offsetSecondPass;

  return new Date(finalUtcMs).toISOString();
}

/** Adds calendar days to a YYYY-MM-DD string using pure UTC calendar math. */
export function addDaysToDateString(dateStr: string, days: number): string {
  const utcMs = parseDateStringToUtcMs(dateStr) + days * MS_PER_DAY;
  return new Date(utcMs).toISOString().slice(0, 10);
}

/** Returns signed calendar day difference (toDate - fromDate) between two YYYY-MM-DD strings. */
export function diffCalendarDays(fromDate: string, toDate: string): number {
  const fromMs = parseDateStringToUtcMs(fromDate);
  const toMs = parseDateStringToUtcMs(toDate);
  return Math.round((toMs - fromMs) / MS_PER_DAY);
}

/** Returns day-of-week index (0 = Sunday .. 6 = Saturday) for a YYYY-MM-DD calendar date. */
export function getDayOfWeekFromDateString(dateStr: string): number {
  return new Date(parseDateStringToUtcMs(dateStr)).getUTCDay();
}

/** Determines whether a given YYYY-MM-DD calendar date requires dosing under the two-phase schedule. */
export function isScheduledOnDate(
  schedule: TreatmentSchedule,
  logDate: string,
): boolean {
  const dayNumber = diffCalendarDays(schedule.start_date, logDate) + 1;
  if (dayNumber < 1 || dayNumber > schedule.duration_days) {
    return false;
  }

  const isIntensive = dayNumber <= schedule.intensive_days;
  const frequencyType = isIntensive
    ? schedule.intensive_frequency_type
    : schedule.continuation_frequency_type;
  const frequencyDays = isIntensive
    ? schedule.intensive_frequency_days
    : schedule.continuation_frequency_days;

  if (frequencyType === 'daily') {
    return true;
  }

  const dayOfWeek = getDayOfWeekFromDateString(logDate);
  return frequencyDays.includes(dayOfWeek);
}

/** Returns the patient's current treatment day number, phase, active-day flag, and completion flag in WIB. */
export function getTreatmentDayInfo(
  schedule: TreatmentSchedule,
  now: Date = new Date(),
): TreatmentDayInfo {
  const timeZone = schedule.timezone || DEFAULT_TIMEZONE;
  const todayDate = toLocalDateString(now, timeZone);
  const rawDayNumber = diffCalendarDays(schedule.start_date, todayDate) + 1;

  const isCompleted = rawDayNumber > schedule.duration_days;
  const dayNumber =
    rawDayNumber < 1 ? 0 : Math.min(rawDayNumber, schedule.duration_days);
  const phase: 'intensive' | 'continuation' =
    rawDayNumber <= schedule.intensive_days ? 'intensive' : 'continuation';
  const isActiveDay =
    schedule.is_active &&
    rawDayNumber >= 1 &&
    rawDayNumber <= schedule.duration_days &&
    isScheduledOnDate(schedule, todayDate);

  return {
    dayNumber,
    totalDays: schedule.duration_days,
    phase,
    isActiveDay,
    isCompleted,
  };
}

/** Computes the non-taken status for a scheduled dose at a given instant in WIB. */
export function computeStatusAtTime(
  scheduledAtIso: string,
  now: Date,
  logDate: string,
  timeZone: string = DEFAULT_TIMEZONE,
): Exclude<MedicationLogStatus, 'taken'> {
  const todayLocal = toLocalDateString(now, timeZone);
  if (todayLocal > logDate) {
    return 'missed';
  }

  const scheduledMs = new Date(scheduledAtIso).getTime();
  const elapsedMs = now.getTime() - scheduledMs;

  if (elapsedMs >= 30 * MS_PER_MINUTE) {
    return 'escalated_30';
  }
  if (elapsedMs >= 15 * MS_PER_MINUTE) {
    return 'reminded_15';
  }
  return 'pending';
}

/** Computes the accurate restored status when a patient undoes an accidental dose confirmation. */
export function computeUndoStatus(
  log: Pick<MedicationLog, 'scheduled_at' | 'log_date'>,
  now: Date,
  timeZone: string = DEFAULT_TIMEZONE,
): Exclude<MedicationLogStatus, 'taken'> {
  return computeStatusAtTime(log.scheduled_at, now, log.log_date, timeZone);
}
