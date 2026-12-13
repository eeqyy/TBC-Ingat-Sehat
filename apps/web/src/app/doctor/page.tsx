'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Radio, Stethoscope } from 'lucide-react';
import type {
  MedicationLog,
  Profile,
  TreatmentSchedule,
} from '@ingat-obat/shared';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { DashboardStats } from './components/DashboardStats';
import {
  computeDoctorDashboardStats,
  evaluateDoctorPatient,
  PatientSearchTable,
  type DoctorPatientItem,
} from './components/PatientSearchTable';
import { fetchAllNonDemoLogs } from './lib/fetch-logs';

type RealtimeStatus = 'connecting' | 'live' | 'error';

function upsertById<T extends { id: string }>(items: T[], nextItem: T): T[] {
  const index = items.findIndex((item) => item.id === nextItem.id);
  if (index === -1) {
    return [nextItem, ...items];
  }
  const copy = items.slice();
  copy[index] = nextItem;
  return copy;
}

function removeById<T extends { id: string }>(items: T[], id: string): T[] {
  return items.filter((item) => item.id !== id);
}

export default function DoctorDashboardPage() {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [schedules, setSchedules] = useState<TreatmentSchedule[]>([]);
  const [logs, setLogs] = useState<MedicationLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [realtimeStatus, setRealtimeStatus] =
    useState<RealtimeStatus>('connecting');

  const fetchDashboardData = useCallback(async (isInitialLoad = false) => {
    if (isInitialLoad) {
      setIsLoading(true);
    } else {
      setIsRefreshing(true);
    }
    setErrorMessage(null);

    try {
      const supabase = createBrowserSupabaseClient();
      const [profilesRes, schedulesRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('*')
          .eq('role', 'patient')
          .order('created_at', { ascending: false }),
        supabase
          .from('treatment_schedules')
          .select('*')
          .eq('is_active', true),
      ]);

      if (profilesRes.error) {
        throw new Error(profilesRes.error.message);
      }
      if (schedulesRes.error) {
        throw new Error(schedulesRes.error.message);
      }

      const activeSchedules = (schedulesRes.data ?? []) as TreatmentSchedule[];
      const activeScheduleIds = activeSchedules.map((schedule) => schedule.id);
      const realLogs = await fetchAllNonDemoLogs(supabase, {
        scheduleIds: activeScheduleIds,
      });

      setProfiles((profilesRes.data ?? []) as Profile[]);
      setSchedules(activeSchedules);
      setLogs(realLogs);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Gagal memuat data pasien dari server. Silakan coba lagi.';
      setErrorMessage(message);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchDashboardData(true);

    const supabase = createBrowserSupabaseClient();
    const channel = supabase
      .channel('doctor-dashboard-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'medication_logs' },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const oldId = (payload.old as { id?: string } | null)?.id;
            if (oldId) {
              setLogs((prev) => removeById(prev, oldId));
            }
            return;
          }

          const nextLog = payload.new as MedicationLog | null;
          if (!nextLog || nextLog.is_demo) {
            if (nextLog?.id) {
              setLogs((prev) => removeById(prev, nextLog.id));
            }
            return;
          }
          setLogs((prev) => upsertById(prev, nextLog));
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'treatment_schedules' },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const oldId = (payload.old as { id?: string } | null)?.id;
            if (oldId) {
              setSchedules((prev) => removeById(prev, oldId));
            }
            return;
          }

          const nextSchedule = payload.new as TreatmentSchedule | null;
          if (!nextSchedule) {
            return;
          }
          setSchedules((prev) => {
            if (!nextSchedule.is_active) {
              return removeById(prev, nextSchedule.id);
            }
            // Ensure at most one active schedule per patient in client state
            const withoutOldPatientActive = prev.filter(
              (item) =>
                item.id === nextSchedule.id ||
                item.patient_id !== nextSchedule.patient_id,
            );
            return upsertById(withoutOldPatientActive, nextSchedule);
          });

          if (nextSchedule.is_active) {
            void fetchAllNonDemoLogs(supabase, {
              scheduleIds: [nextSchedule.id],
            })
              .then((scheduleLogs) => {
                if (scheduleLogs.length === 0) {
                  return;
                }
                setLogs((prev) => {
                  let updated = prev;
                  for (const log of scheduleLogs) {
                    updated = upsertById(updated, log);
                  }
                  return updated;
                });
              })
              .catch(() => {
                // Realtime medication_logs channel will continue delivering subsequent updates
              });
          }
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles' },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const oldId = (payload.old as { id?: string } | null)?.id;
            if (oldId) {
              setProfiles((prev) => removeById(prev, oldId));
            }
            return;
          }

          const nextProfile = payload.new as Profile | null;
          if (!nextProfile) {
            return;
          }
          setProfiles((prev) => {
            if (nextProfile.role !== 'patient') {
              return removeById(prev, nextProfile.id);
            }
            return upsertById(prev, nextProfile);
          });
        },
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setRealtimeStatus('live');
        } else if (
          status === 'CHANNEL_ERROR' ||
          status === 'TIMED_OUT' ||
          status === 'CLOSED'
        ) {
          setRealtimeStatus('error');
        }
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [fetchDashboardData]);

  const patientItems = useMemo<DoctorPatientItem[]>(() => {
    const activeScheduleByPatient = new Map<string, TreatmentSchedule>();
    for (const schedule of schedules) {
      if (schedule.is_active) {
        activeScheduleByPatient.set(schedule.patient_id, schedule);
      }
    }

    const realLogsByPatient = new Map<string, MedicationLog[]>();
    for (const log of logs) {
      if (log.is_demo) {
        continue;
      }
      const existing = realLogsByPatient.get(log.patient_id);
      if (existing) {
        existing.push(log);
      } else {
        realLogsByPatient.set(log.patient_id, [log]);
      }
    }

    return profiles.map((profile) => ({
      profile,
      activeSchedule: activeScheduleByPatient.get(profile.id) ?? null,
      logs: realLogsByPatient.get(profile.id) ?? [],
    }));
  }, [profiles, schedules, logs]);

  const stats = useMemo(() => {
    const evaluated = patientItems.map((item) => evaluateDoctorPatient(item));
    return computeDoctorDashboardStats(evaluated);
  }, [patientItems]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-3xl border border-[#CCFBF1] bg-[#F0FDFA] p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-lg bg-white px-3 py-1 text-xs font-bold text-[#0F766E] ring-1 ring-[#99F6E4]">
            <Stethoscope className="h-4 w-4" aria-hidden="true" />
            <span>Pemantauan Pengobatan TBC</span>
          </div>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-[#0F172A] sm:text-3xl">
            Ringkasan Kepatuhan Pasien
          </h1>
          <p className="mt-1 text-sm leading-relaxed text-[#334155] sm:text-base">
            Cari pasien berdasarkan nama, NIK, atau kode ID, kelola jadwal 2
            fase, dan pantau eskalasi dosis harian secara langsung.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span
            aria-live="polite"
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3.5 text-xs font-bold ${
              realtimeStatus === 'live'
                ? 'bg-[#DCFCE7] text-[#15803D]'
                : realtimeStatus === 'error'
                  ? 'bg-[#FFFBEB] text-[#92400E]'
                  : 'bg-white text-[#334155] ring-1 ring-[#CBD5E1]'
            }`}
          >
            <Radio className="h-4 w-4" aria-hidden="true" />
            <span>
              {realtimeStatus === 'live'
                ? 'Sinkronisasi Langsung Aktif'
                : realtimeStatus === 'error'
                  ? 'Sinkronisasi Terputus'
                  : 'Menghubungkan...'}
            </span>
          </span>

          <button
            type="button"
            onClick={() => void fetchDashboardData(false)}
            disabled={isLoading || isRefreshing}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0F766E] px-4 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#115E59] disabled:opacity-70"
          >
            <RefreshCw
              className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{isRefreshing ? 'Memuat...' : 'Muat Ulang'}</span>
          </button>
        </div>
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-[#F59E0B] bg-[#FFFBEB] p-5 text-[#92400E] sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <p className="text-sm font-extrabold">
              Gagal Memuat Data Dashboard Dokter
            </p>
            <p className="mt-0.5 text-sm">{errorMessage}</p>
          </div>
          <button
            type="button"
            onClick={() => void fetchDashboardData(true)}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl bg-[#B45309] px-4 text-sm font-bold text-white hover:bg-[#92400E]"
          >
            Coba Lagi
          </button>
        </div>
      ) : null}

      {isLoading ? (
        <div
          role="status"
          aria-busy="true"
          aria-label="Memuat data kepatuhan pasien"
          className="space-y-6"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-32 animate-pulse rounded-2xl border border-[#CBD5E1] bg-white p-5"
              >
                <div className="h-4 w-24 rounded bg-[#E2E8F0]" />
                <div className="mt-4 h-8 w-16 rounded bg-[#E2E8F0]" />
                <div className="mt-3 h-3 w-36 rounded bg-[#F1F5F9]" />
              </div>
            ))}
          </div>
          <div className="h-72 animate-pulse rounded-3xl border border-[#CBD5E1] bg-white p-6">
            <div className="h-10 w-72 rounded-xl bg-[#E2E8F0]" />
            <div className="mt-6 space-y-3">
              <div className="h-12 rounded-xl bg-[#F1F5F9]" />
              <div className="h-12 rounded-xl bg-[#F1F5F9]" />
              <div className="h-12 rounded-xl bg-[#F1F5F9]" />
            </div>
          </div>
        </div>
      ) : (
        <>
          <DashboardStats stats={stats} />
          <PatientSearchTable patients={patientItems} />
        </>
      )}
    </div>
  );
}
