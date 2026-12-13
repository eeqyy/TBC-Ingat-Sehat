'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import {
  calculateAdherenceSummary,
  DEFAULT_TIMEZONE,
  getTreatmentDayInfo,
  isScheduledOnDate,
  toLocalDateString,
  type MedicationLog,
  type Profile,
  type TreatmentDayInfo,
  type TreatmentSchedule,
} from '@ingat-obat/shared';
import type { DoctorDashboardStatsData } from './DashboardStats';

/** Raw patient record joined with active treatment schedule and medication logs. */
export interface DoctorPatientItem {
  profile: Profile;
  activeSchedule: TreatmentSchedule | null;
  logs: MedicationLog[];
}

export type TodayPatientStatus =
  | 'awaiting_schedule'
  | 'taken'
  | 'partial'
  | 'pending'
  | 'reminded_15'
  | 'escalated_30'
  | 'missed'
  | 'rest'
  | 'completed';

export type PatientFilterTab = 'all' | 'awaiting_schedule' | 'needs_attention';

/** Derived adherence and today status metrics for a single patient (excluding is_demo logs). */
export interface EvaluatedDoctorPatient {
  profile: Profile;
  activeSchedule: TreatmentSchedule | null;
  hasActiveSchedule: boolean;
  compliancePercent: number | null;
  takenSlots: number;
  totalScheduledSlots: number;
  todayTakenCount: number;
  todayScheduledCount: number;
  todayStatus: TodayPatientStatus;
  dayInfo: TreatmentDayInfo | null;
  needsAttention: boolean;
}

export interface PatientSearchTableProps {
  patients: DoctorPatientItem[];
  now?: Date;
}

const STATUS_BADGE_MAP: Readonly<
  Record<TodayPatientStatus, { label: string; className: string }>
> = {
  awaiting_schedule: {
    label: 'Menunggu Jadwal',
    className: 'border border-[#99F6E4] bg-[#F0FDFA] text-[#0F766E]',
  },
  taken: {
    label: 'Sudah Diminum',
    className: 'border border-[#86EFAC] bg-[#DCFCE7] text-[#15803D]',
  },
  partial: {
    label: 'Sebagian Diminum',
    className: 'border border-[#99F6E4] bg-[#F0FDFA] text-[#0F766E]',
  },
  pending: {
    label: 'Menunggu Konfirmasi',
    className: 'border border-[#CBD5E1] bg-[#F8FAFC] text-[#334155]',
  },
  reminded_15: {
    label: 'Pengingat 15 Menit',
    className: 'border border-[#FCD34D] bg-[#FFFBEB] text-[#92400E]',
  },
  escalated_30: {
    label: 'Eskalasi 30 Menit',
    className: 'border border-[#F59E0B] bg-[#FEF3C7] text-[#92400E]',
  },
  missed: {
    label: 'Terlewat',
    className: 'border border-[#FCD34D] bg-[#FFFBEB] text-[#92400E]',
  },
  rest: {
    label: 'Hari Istirahat',
    className: 'border border-[#CBD5E1] bg-[#F1F5F9] text-[#334155]',
  },
  completed: {
    label: 'Program Selesai',
    className: 'border border-[#86EFAC] bg-[#DCFCE7] text-[#15803D]',
  },
};

function normalizeSlot(time: string): string {
  return time.trim().slice(0, 5);
}

/** Evaluates adherence, treatment day, and today's real status for a patient while excluding is_demo rows. */
export function evaluateDoctorPatient(
  item: DoctorPatientItem,
  now: Date = new Date(),
): EvaluatedDoctorPatient {
  const activeSchedule =
    item.activeSchedule && item.activeSchedule.is_active
      ? item.activeSchedule
      : null;

  const realLogs = item.logs.filter((log) => !log.is_demo);

  if (!activeSchedule) {
    return {
      profile: item.profile,
      activeSchedule: null,
      hasActiveSchedule: false,
      compliancePercent: null,
      takenSlots: 0,
      totalScheduledSlots: 0,
      todayTakenCount: 0,
      todayScheduledCount: 0,
      todayStatus: 'awaiting_schedule',
      dayInfo: null,
      needsAttention: false,
    };
  }

  const timeZone = activeSchedule.timezone || DEFAULT_TIMEZONE;
  const todayLocal = toLocalDateString(now, timeZone);
  const scheduleRealLogs = realLogs.filter(
    (log) => log.schedule_id === activeSchedule.id,
  );

  const adherence = calculateAdherenceSummary(
    activeSchedule,
    scheduleRealLogs,
    now,
  );
  const dayInfo = getTreatmentDayInfo(activeSchedule, now);
  const scheduledToday = isScheduledOnDate(activeSchedule, todayLocal);
  const normalizedSlots = activeSchedule.reminder_times.map(normalizeSlot);
  const todayScheduledCount = scheduledToday ? normalizedSlots.length : 0;

  const todayLogs = scheduleRealLogs.filter(
    (log) => log.log_date === todayLocal,
  );

  const latestTodayBySlot = new Map<string, MedicationLog>();
  for (const log of todayLogs) {
    const slotKey = normalizeSlot(log.scheduled_time);
    const existing = latestTodayBySlot.get(slotKey);
    if (
      !existing ||
      (log.status === 'taken' && existing.status !== 'taken') ||
      (log.status === existing.status && log.updated_at > existing.updated_at)
    ) {
      latestTodayBySlot.set(slotKey, log);
    }
  }

  let todayTakenCount = 0;
  let hasEscalatedSlot = false;
  let hasMissedSlot = false;
  let hasRemindedSlot = false;

  for (const slot of normalizedSlots) {
    const slotLog = latestTodayBySlot.get(slot);
    if (!slotLog) {
      continue;
    }
    if (slotLog.status === 'taken') {
      todayTakenCount += 1;
    } else if (slotLog.status === 'escalated_30') {
      hasEscalatedSlot = true;
    } else if (slotLog.status === 'missed') {
      hasMissedSlot = true;
    } else if (slotLog.status === 'reminded_15') {
      hasRemindedSlot = true;
    }
  }

  const anyEscalatedToday =
    hasEscalatedSlot ||
    todayLogs.some((log) => log.status === 'escalated_30');

  let todayStatus: TodayPatientStatus;
  if (anyEscalatedToday) {
    todayStatus = 'escalated_30';
  } else if (dayInfo.isCompleted) {
    todayStatus = 'completed';
  } else if (!scheduledToday) {
    todayStatus = 'rest';
  } else if (todayScheduledCount > 0 && todayTakenCount >= todayScheduledCount) {
    todayStatus = 'taken';
  } else if (todayTakenCount > 0) {
    todayStatus = 'partial';
  } else if (hasMissedSlot) {
    todayStatus = 'missed';
  } else if (hasRemindedSlot) {
    todayStatus = 'reminded_15';
  } else {
    todayStatus = 'pending';
  }

  const hasEvaluatedCompliance = adherence.totalScheduledSlots > 0;
  const needsAttention =
    todayStatus === 'escalated_30' ||
    (hasEvaluatedCompliance && adherence.compliancePercent < 80);

  return {
    profile: item.profile,
    activeSchedule,
    hasActiveSchedule: true,
    compliancePercent: adherence.compliancePercent,
    takenSlots: adherence.takenSlots,
    totalScheduledSlots: adherence.totalScheduledSlots,
    todayTakenCount,
    todayScheduledCount,
    todayStatus,
    dayInfo,
    needsAttention,
  };
}

/** Computes clinic-wide KPI stats from evaluated patient records (excluding is_demo rows). */
export function computeDoctorDashboardStats(
  evaluated: EvaluatedDoctorPatient[],
): DoctorDashboardStatsData {
  let scheduledPatientsCount = 0;
  let totalTakenSlots = 0;
  let totalScheduledSlots = 0;
  let todayTakenCount = 0;
  let todayScheduledCount = 0;
  let needsAttentionCount = 0;
  let awaitingScheduleCount = 0;

  for (const row of evaluated) {
    if (!row.hasActiveSchedule) {
      awaitingScheduleCount += 1;
      continue;
    }

    scheduledPatientsCount += 1;
    totalTakenSlots += row.takenSlots;
    totalScheduledSlots += row.totalScheduledSlots;
    todayTakenCount += row.todayTakenCount;
    todayScheduledCount += row.todayScheduledCount;

    if (row.needsAttention) {
      needsAttentionCount += 1;
    }
  }

  const averageCompliancePercent =
    totalScheduledSlots === 0
      ? 0
      : Math.round((totalTakenSlots / totalScheduledSlots) * 100);

  return {
    totalPatients: evaluated.length,
    scheduledPatientsCount,
    averageCompliancePercent,
    todayTakenCount,
    todayScheduledCount,
    needsAttentionCount,
    awaitingScheduleCount,
  };
}

function matchesPatientQuery(profile: Profile, normalizedQuery: string): boolean {
  if (!normalizedQuery) {
    return true;
  }
  const fullName = profile.full_name.toLowerCase();
  const nik = (profile.nik ?? '').toLowerCase();
  const patientCode = (profile.patient_code ?? '').toLowerCase();
  const email = profile.email.toLowerCase();

  return (
    fullName.includes(normalizedQuery) ||
    nik.includes(normalizedQuery) ||
    patientCode.includes(normalizedQuery) ||
    email.includes(normalizedQuery)
  );
}

/** Interactive searchable and filterable patient table for the Doctor dashboard. */
export function PatientSearchTable({ patients, now }: PatientSearchTableProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<PatientFilterTab>('all');

  const evaluatedPatients = useMemo(
    () => patients.map((item) => evaluateDoctorPatient(item, now)),
    [patients, now],
  );

  const tabCounts = useMemo(() => {
    let awaiting = 0;
    let attention = 0;
    for (const row of evaluatedPatients) {
      if (!row.hasActiveSchedule) {
        awaiting += 1;
      }
      if (row.needsAttention) {
        attention += 1;
      }
    }
    return {
      all: evaluatedPatients.length,
      awaiting_schedule: awaiting,
      needs_attention: attention,
    };
  }, [evaluatedPatients]);

  const filteredPatients = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();

    return evaluatedPatients.filter((row) => {
      if (activeTab === 'awaiting_schedule' && row.hasActiveSchedule) {
        return false;
      }
      if (activeTab === 'needs_attention' && !row.needsAttention) {
        return false;
      }
      return matchesPatientQuery(row.profile, normalizedQuery);
    });
  }, [evaluatedPatients, activeTab, searchQuery]);

  const tabs: readonly { id: PatientFilterTab; label: string; count: number }[] =
    [
      { id: 'all', label: 'Semua Pasien', count: tabCounts.all },
      {
        id: 'awaiting_schedule',
        label: 'Menunggu Jadwal',
        count: tabCounts.awaiting_schedule,
      },
      {
        id: 'needs_attention',
        label: 'Perlu Perhatian',
        count: tabCounts.needs_attention,
      },
    ];

  return (
    <section
      aria-label="Daftar dan pencarian pasien TBC"
      className="rounded-3xl border border-[#CBD5E1] bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-col gap-4 border-b border-[#E2E8F0] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="w-full lg:max-w-md">
          <label
            htmlFor="patient-search-input"
            className="block text-sm font-bold text-[#0F172A]"
          >
            Cari Pasien (Nama, NIK 16 Digit, atau Kode ID)
          </label>
          <div className="relative mt-2">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-[#475569]"
              aria-hidden="true"
            />
            <input
              id="patient-search-input"
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Contoh: 3205010101800001 atau IO-240601"
              className="min-h-[48px] w-full rounded-xl border border-[#94A3B8] bg-white py-2 pr-11 pl-11 text-base text-[#0F172A] placeholder:text-[#64748B] focus:border-[#0F766E]"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus kata kunci pencarian"
                className="absolute top-1/2 right-1.5 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Filter status pasien"
          className="flex flex-wrap gap-2"
        >
          {tabs.map((tab) => {
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex min-h-[48px] items-center gap-2 rounded-xl px-4 text-sm font-bold transition-colors ${
                  isSelected
                    ? 'bg-[#0F766E] text-white shadow-sm'
                    : 'border border-[#CBD5E1] bg-[#F8FAFC] text-[#0F172A] hover:bg-[#F0FDFA] hover:text-[#0F766E]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-extrabold ${
                    isSelected
                      ? 'bg-white text-[#0F766E]'
                      : 'bg-white text-[#334155] ring-1 ring-[#CBD5E1]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div role="tabpanel" className="mt-5">
        {patients.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-6 py-12 text-center">
            <UserCheck
              className="mx-auto h-10 w-10 text-[#0F766E]"
              aria-hidden="true"
            />
            <h2 className="mt-3 text-lg font-bold text-[#0F172A]">
              Belum Ada Pasien Terdaftar
            </h2>
            <p className="mx-auto mt-1 max-w-md text-sm text-[#475569]">
              Pasien yang membuat akun baru akan otomatis muncul di daftar ini
              untuk segera dibuatkan jadwal pengobatan TBC.
            </p>
          </div>
        ) : filteredPatients.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-6 py-10 text-center">
            <h2 className="text-base font-bold text-[#0F172A]">
              Tidak Ada Pasien yang Cocok
            </h2>
            <p className="mx-auto mt-1 max-w-md text-sm text-[#475569]">
              {searchQuery.trim()
                ? `Tidak ditemukan pasien dengan kata kunci "${searchQuery.trim()}" pada filter ini.`
                : 'Belum ada pasien pada kategori filter ini saat ini.'}
            </p>
            {(searchQuery.trim() || activeTab !== 'all') ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setActiveTab('all');
                }}
                className="mt-4 inline-flex min-h-[44px] items-center rounded-xl border border-[#0F766E] px-4 text-sm font-bold text-[#0F766E] hover:bg-[#F0FDFA]"
              >
                Tampilkan Semua Pasien
              </button>
            ) : null}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-xs font-bold tracking-wide text-[#475569] uppercase">
                  <th scope="col" className="py-3 pr-4">
                    Nama Pasien
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Kode ID & NIK
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Fase Pengobatan
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Status Hari Ini
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Kepatuhan
                  </th>
                  <th scope="col" className="py-3 pl-4 text-right">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-sm">
                {filteredPatients.map((row) => {
                  const statusBadge = STATUS_BADGE_MAP[row.todayStatus];
                  const detailHref = `/doctor/patients/${row.profile.id}`;
                  const phaseLabel = row.dayInfo
                    ? row.dayInfo.phase === 'intensive'
                      ? 'Fase Intensif'
                      : 'Fase Lanjutan'
                    : 'Belum dijadwalkan';

                  return (
                    <tr
                      key={row.profile.id}
                      className="transition-colors hover:bg-[#F8FAFC]"
                    >
                      <td className="py-4 pr-4 align-top">
                        <Link
                          href={detailHref}
                          className="text-base font-bold text-[#0F766E] underline-offset-4 hover:text-[#115E59] hover:underline"
                        >
                          {row.profile.full_name}
                        </Link>
                        <p className="mt-0.5 text-xs text-[#475569]">
                          {row.profile.phone || row.profile.email}
                        </p>
                      </td>

                      <td className="px-4 py-4 align-top">
                        <p className="font-mono text-xs font-bold text-[#0F172A]">
                          {row.profile.patient_code ?? 'Belum ada kode'}
                        </p>
                        <p className="mt-1 font-mono text-xs text-[#475569]">
                          NIK: {row.profile.nik ?? 'Tidak tersedia'}
                        </p>
                      </td>

                      <td className="px-4 py-4 align-top">
                        <p className="font-semibold text-[#0F172A]">
                          {phaseLabel}
                        </p>
                        {row.dayInfo ? (
                          <p className="mt-0.5 text-xs text-[#475569]">
                            Hari ke-{row.dayInfo.dayNumber} dari{' '}
                            {row.dayInfo.totalDays}
                          </p>
                        ) : (
                          <p className="mt-0.5 text-xs text-[#475569]">
                            Atur jadwal awal pasien
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-4 align-top">
                        <span
                          className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold ${statusBadge.className}`}
                        >
                          {statusBadge.label}
                        </span>
                      </td>

                      <td className="px-4 py-4 align-top">
                        {row.compliancePercent === null ? (
                          <span className="text-xs font-medium text-[#64748B]">
                            Belum ada data
                          </span>
                        ) : (
                          <div>
                            <p
                              className={`text-base font-extrabold ${
                                row.compliancePercent < 80
                                  ? 'text-[#B45309]'
                                  : 'text-[#15803D]'
                              }`}
                            >
                              {row.compliancePercent}%
                            </p>
                            <p className="text-xs text-[#475569]">
                              {row.takenSlots}/{row.totalScheduledSlots} dosis
                            </p>
                          </div>
                        )}
                      </td>

                      <td className="py-4 pl-4 text-right align-top">
                        <Link
                          href={detailHref}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#0F766E] px-3.5 text-xs font-bold text-[#0F766E] transition-colors hover:bg-[#F0FDFA]"
                        >
                          <span>
                            {row.hasActiveSchedule
                              ? 'Lihat Detail'
                              : 'Buat Jadwal'}
                          </span>
                          <ArrowRight
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
