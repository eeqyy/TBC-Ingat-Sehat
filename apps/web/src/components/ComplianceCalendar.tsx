'use client';

import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  addDaysToDateString,
  calculateAdherenceSummary,
  DEFAULT_TIMEZONE,
  diffCalendarDays,
  toLocalDateString,
  type AdherenceDayStatus,
  type MedicationLog,
  type TreatmentSchedule,
} from '@ingat-obat/shared';

export interface ComplianceCalendarProps {
  schedule: TreatmentSchedule | null;
  logs: MedicationLog[];
  now?: Date;
}

const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

const WEEKDAY_HEADERS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'] as const;

const DAY_STATUS_CONFIG: Readonly<
  Record<
    AdherenceDayStatus,
    {
      label: string;
      shortLabel: string;
      cellClass: string;
      dotClass: string;
    }
  >
> = {
  full: {
    label: 'Patuh Penuh',
    shortLabel: 'Penuh',
    cellClass: 'border-[#86EFAC] bg-[#DCFCE7] text-[#15803D]',
    dotClass: 'bg-[#15803D]',
  },
  partial: {
    label: 'Sebagian',
    shortLabel: 'Sebagian',
    cellClass: 'border-[#5EEAD4] bg-[#F0FDFA] text-[#0F766E]',
    dotClass: 'bg-[#0F766E]',
  },
  escalated: {
    label: 'Lewat 30 mnt',
    shortLabel: '>30 mnt',
    cellClass: 'border-[#D97706] bg-[#FEF3C7] text-[#92400E]',
    dotClass: 'bg-[#B45309]',
  },
  missed: {
    label: 'Terlewat',
    shortLabel: 'Terlewat',
    cellClass: 'border-[#FCA5A5] bg-[#FEE2E2] text-[#991B1B]',
    dotClass: 'bg-[#B91C1C]',
  },
  pending: {
    label: 'Menunggu',
    shortLabel: 'Menunggu',
    cellClass: 'border-[#CBD5E1] bg-[#F8FAFC] text-[#334155]',
    dotClass: 'bg-[#475569]',
  },
  rest: {
    label: 'Hari Istirahat',
    shortLabel: 'Istirahat',
    cellClass: 'border-[#E2E8F0] bg-[#F1F5F9] text-[#475569]',
    dotClass: 'bg-[#94A3B8]',
  },
};

function parseYearMonth(dateStr: string): { year: number; month: number } {
  const [y, m] = dateStr.split('-').map(Number);
  return { year: y || 2026, month: m || 1 };
}

function resolveInitialMonth(
  schedule: TreatmentSchedule | null,
  todayLocal: string,
): { year: number; month: number } {
  if (!schedule) {
    return parseYearMonth(todayLocal);
  }
  const endDate = addDaysToDateString(
    schedule.start_date,
    Math.max(0, schedule.duration_days - 1),
  );
  if (todayLocal < schedule.start_date) {
    return parseYearMonth(schedule.start_date);
  }
  if (todayLocal > endDate) {
    return parseYearMonth(endDate);
  }
  return parseYearMonth(todayLocal);
}

function padTwo(value: number): string {
  return String(value).padStart(2, '0');
}

function shiftYearMonth(
  current: { year: number; month: number },
  delta: number,
): { year: number; month: number } {
  const totalMonths = current.year * 12 + (current.month - 1) + delta;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = (totalMonths % 12) + 1;
  return { year: nextYear, month: nextMonth };
}

/** Reusable two-phase medication adherence calendar shared by Doctor, Patient, and PMO portals. */
export function ComplianceCalendar({
  schedule,
  logs,
  now,
}: ComplianceCalendarProps) {
  const referenceNow = useMemo(() => now ?? new Date(), [now]);
  const timeZone = schedule?.timezone || DEFAULT_TIMEZONE;
  const todayLocal = useMemo(
    () => toLocalDateString(referenceNow, timeZone),
    [referenceNow, timeZone],
  );

  const [displayMonth, setDisplayMonth] = useState<{
    year: number;
    month: number;
  }>(() => resolveInitialMonth(schedule, todayLocal));

  useEffect(() => {
    setDisplayMonth(resolveInitialMonth(schedule, todayLocal));
  }, [schedule?.id, schedule?.start_date, todayLocal]);

  const summary = useMemo(() => {
    if (!schedule) {
      return null;
    }
    return calculateAdherenceSummary(schedule, logs, referenceNow);
  }, [schedule, logs, referenceNow]);

  const calendarCells = useMemo(() => {
    const { year, month } = displayMonth;
    const firstUtcDay = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
    // Monday-first offset: Monday (1) -> 0 ... Sunday (0) -> 6
    const leadingEmptyCount = (firstUtcDay + 6) % 7;
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

    const cells: Array<{
      key: string;
      dayOfMonth: number | null;
      dateStr: string | null;
    }> = [];

    for (let i = 0; i < leadingEmptyCount; i++) {
      cells.push({ key: `empty-start-${i}`, dayOfMonth: null, dateStr: null });
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${padTwo(month)}-${padTwo(day)}`;
      cells.push({ key: dateStr, dayOfMonth: day, dateStr });
    }

    const trailingEmptyCount = (7 - (cells.length % 7)) % 7;
    for (let i = 0; i < trailingEmptyCount; i++) {
      cells.push({ key: `empty-end-${i}`, dayOfMonth: null, dateStr: null });
    }

    return cells;
  }, [displayMonth]);

  if (!schedule || !summary) {
    return (
      <section
        aria-label="Kalender kepatuhan minum obat"
        className="rounded-3xl border border-[#CBD5E1] bg-white p-6 shadow-sm"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F0FDFA] text-[#0F766E]">
            <CalendarDays className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-lg font-extrabold text-[#0F172A]">
              Kalender Kepatuhan
            </h2>
            <p className="text-sm text-[#475569]">
              Belum ada jadwal pengobatan aktif untuk menampilkan kalender
              harian.
            </p>
          </div>
        </div>
      </section>
    );
  }

  const monthTitle = `${INDONESIAN_MONTHS[displayMonth.month - 1]} ${displayMonth.year}`;

  return (
    <section
      aria-label="Kalender kepatuhan minum obat"
      className="rounded-3xl border border-[#CBD5E1] bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-col gap-4 border-b border-[#E2E8F0] pb-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F0FDFA] text-[#0F766E]">
              <CalendarDays className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-lg font-extrabold text-[#0F172A]">
                Kalender Kepatuhan Pengobatan
              </h2>
              <p className="text-xs font-medium text-[#475569]">
                Kepatuhan nyata: {summary.compliancePercent}% ({summary.takenSlots}/
                {summary.totalScheduledSlots} dosis terjadwal),{' '}
                {summary.unlockedBadges.length} lencana mingguan terbuka
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 sm:justify-end">
          <button
            type="button"
            onClick={() => setDisplayMonth((prev) => shiftYearMonth(prev, -1))}
            aria-label="Bulan Sebelumnya"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-sm font-bold text-[#0F172A] transition-colors hover:border-[#0F766E] hover:bg-[#F0FDFA] hover:text-[#0F766E]"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Bulan Sebelumnya</span>
          </button>

          <p
            aria-live="polite"
            className="min-w-[140px] text-center text-base font-extrabold text-[#0F172A]"
          >
            {monthTitle}
          </p>

          <button
            type="button"
            onClick={() => setDisplayMonth((prev) => shiftYearMonth(prev, 1))}
            aria-label="Bulan Berikutnya"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-sm font-bold text-[#0F172A] transition-colors hover:border-[#0F766E] hover:bg-[#F0FDFA] hover:text-[#0F766E]"
          >
            <span className="hidden sm:inline">Bulan Berikutnya</span>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-7 gap-1.5 text-center sm:gap-2">
        {WEEKDAY_HEADERS.map((dayName) => (
          <div
            key={dayName}
            className="py-1.5 text-xs font-bold tracking-wide text-[#475569] uppercase"
          >
            {dayName}
          </div>
        ))}

        {calendarCells.map((cell) => {
          if (!cell.dateStr || cell.dayOfMonth === null) {
            return (
              <div
                key={cell.key}
                aria-hidden="true"
                className="min-h-[64px] rounded-xl bg-[#F8FAFC]/50 sm:min-h-[76px]"
              />
            );
          }

          const status = summary.dayStatuses[cell.dateStr];
          const statusMeta = status ? DAY_STATUS_CONFIG[status] : null;
          const isToday = cell.dateStr === todayLocal;
          const dayNumber = diffCalendarDays(schedule.start_date, cell.dateStr) + 1;
          const inTreatment =
            dayNumber >= 1 && dayNumber <= schedule.duration_days;
          const phaseText =
            inTreatment && dayNumber <= schedule.intensive_days
              ? 'Fase Intensif'
              : inTreatment
                ? 'Fase Lanjutan'
                : 'Di luar periode jadwal';

          const ariaLabel = statusMeta
            ? `${cell.dateStr}, Hari ke-${dayNumber} (${phaseText}), Status: ${statusMeta.label}${isToday ? ', Hari ini' : ''}`
            : `${cell.dateStr}, ${phaseText}${isToday ? ', Hari ini' : ''}`;

          return (
            <div
              key={cell.key}
              aria-label={ariaLabel}
              title={ariaLabel}
              className={`flex min-h-[64px] flex-col justify-between rounded-xl border p-1.5 text-left transition-colors sm:min-h-[76px] sm:p-2 ${
                statusMeta
                  ? statusMeta.cellClass
                  : 'border-[#E2E8F0] bg-white text-[#94A3B8]'
              } ${isToday ? 'ring-2 ring-[#0F766E] ring-offset-1' : ''}`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-extrabold sm:text-sm">
                  {cell.dayOfMonth}
                </span>
                {isToday ? (
                  <span className="rounded bg-[#0F766E] px-1.5 py-0.5 text-[10px] font-bold text-white">
                    Hari Ini
                  </span>
                ) : inTreatment ? (
                  <span className="hidden text-[10px] font-semibold opacity-80 sm:inline">
                    H{dayNumber}
                  </span>
                ) : null}
              </div>

              {statusMeta ? (
                <div className="mt-1 flex items-center gap-1">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${statusMeta.dotClass}`}
                    aria-hidden="true"
                  />
                  <span className="truncate text-[10px] font-bold sm:text-[11px]">
                    {statusMeta.shortLabel}
                  </span>
                </div>
              ) : (
                <span className="text-[10px] font-medium text-[#94A3B8]">
                  Non-jadwal
                </span>
              )}
            </div>
          );
        })}
      </div>

      <div
        aria-label="Keterangan status kalender"
        className="mt-5 flex flex-wrap gap-3 border-t border-[#E2E8F0] pt-4 text-xs font-semibold text-[#334155]"
      >
        {(Object.keys(DAY_STATUS_CONFIG) as AdherenceDayStatus[]).map((key) => {
          const item = DAY_STATUS_CONFIG[key];
          return (
            <div key={key} className="inline-flex items-center gap-1.5">
              <span
                className={`h-2.5 w-2.5 rounded-full ${item.dotClass}`}
                aria-hidden="true"
              />
              <span>{item.label}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
