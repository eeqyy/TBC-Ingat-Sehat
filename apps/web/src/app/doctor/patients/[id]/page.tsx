'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  Phone,
  Radio,
  RefreshCw,
  UserRound,
} from 'lucide-react';
import {
  calculateAdherenceSummary,
  getTreatmentDayInfo,
  type MedicationLog,
  type PmoLink,
  type Profile,
  type TreatmentSchedule,
  type TwoPhaseScheduleInput,
} from '@ingat-obat/shared';
import { ComplianceCalendar } from '@/components/ComplianceCalendar';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import {
  PatientAdherenceHistory,
  type PmoLinkWithProfile,
} from '../../components/PatientAdherenceHistory';
import { ScheduleEditorForm } from '../../components/ScheduleEditorForm';
import { fetchAllNonDemoLogs } from '../../lib/fetch-logs';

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

export default function DoctorPatientDetailPage() {
  const params = useParams<{ id: string }>();
  const patientId = typeof params?.id === 'string' ? params.id : '';

  const [patient, setPatient] = useState<Profile | null>(null);
  const [activeSchedule, setActiveSchedule] =
    useState<TreatmentSchedule | null>(null);
  const [logs, setLogs] = useState<MedicationLog[]>([]);
  const [pmoLinks, setPmoLinks] = useState<PmoLinkWithProfile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [realtimeStatus, setRealtimeStatus] =
    useState<RealtimeStatus>('connecting');

  const loadPatientData = useCallback(
    async (isInitialLoad = false) => {
      if (!patientId) {
        setIsLoading(false);
        return;
      }

      if (isInitialLoad) {
        setIsLoading(true);
      } else {
        setIsRefreshing(true);
      }
      setErrorMessage(null);

      try {
        const supabase = createBrowserSupabaseClient();

        const [patientRes, scheduleRes, linksRes] = await Promise.all([
          supabase
            .from('profiles')
            .select('*')
            .eq('id', patientId)
            .eq('role', 'patient')
            .maybeSingle(),
          supabase
            .from('treatment_schedules')
            .select('*')
            .eq('patient_id', patientId)
            .eq('is_active', true)
            .maybeSingle(),
          supabase
            .from('pmo_links')
            .select('*')
            .eq('patient_id', patientId)
            .order('created_at', { ascending: false }),
        ]);

        if (patientRes.error) {
          throw new Error(patientRes.error.message);
        }
        if (scheduleRes.error) {
          throw new Error(scheduleRes.error.message);
        }
        if (linksRes.error) {
          throw new Error(linksRes.error.message);
        }

        const profileData = (patientRes.data as Profile | null) ?? null;
        const scheduleData =
          (scheduleRes.data as TreatmentSchedule | null) ?? null;
        const linkRows = (linksRes.data ?? []) as PmoLink[];

        const pmoIds = Array.from(
          new Set(linkRows.map((link) => link.pmo_id).filter(Boolean)),
        );

        const [realLogs, pmoProfilesRes] = await Promise.all([
          scheduleData
            ? fetchAllNonDemoLogs(supabase, { scheduleIds: [scheduleData.id] })
            : Promise.resolve([] as MedicationLog[]),
          pmoIds.length > 0
            ? supabase.from('profiles').select('*').in('id', pmoIds)
            : Promise.resolve({ data: [] as Profile[], error: null }),
        ]);

        if (pmoProfilesRes.error) {
          throw new Error(pmoProfilesRes.error.message);
        }

        const pmoProfileMap = new Map<string, Profile>();
        for (const pmoProfile of (pmoProfilesRes.data ?? []) as Profile[]) {
          pmoProfileMap.set(pmoProfile.id, pmoProfile);
        }

        setPatient(profileData);
        setActiveSchedule(scheduleData);
        setLogs(realLogs);
        setPmoLinks(
          linkRows.map((link) => ({
            link,
            pmoProfile: pmoProfileMap.get(link.pmo_id) ?? null,
          })),
        );
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Gagal memuat detail pasien dari server.';
        setErrorMessage(message);
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [patientId],
  );

  useEffect(() => {
    void loadPatientData(true);

    if (!patientId) {
      return;
    }

    const supabase = createBrowserSupabaseClient();
    const channel = supabase
      .channel(`doctor-patient-${patientId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'medication_logs',
          filter: `patient_id=eq.${patientId}`,
        },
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
        {
          event: '*',
          schema: 'public',
          table: 'treatment_schedules',
          filter: `patient_id=eq.${patientId}`,
        },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const oldId = (payload.old as { id?: string } | null)?.id;
            setActiveSchedule((prev) =>
              prev && oldId && prev.id === oldId ? null : prev,
            );
            return;
          }

          const nextSchedule = payload.new as TreatmentSchedule | null;
          if (!nextSchedule) {
            return;
          }

          if (nextSchedule.is_active) {
            setActiveSchedule(nextSchedule);
            void fetchAllNonDemoLogs(supabase, {
              scheduleIds: [nextSchedule.id],
            })
              .then((scheduleLogs) => {
                setLogs(scheduleLogs);
              })
              .catch(() => {
                // Keep existing logs if follow-up fetch fails; realtime continues
              });
          } else {
            setActiveSchedule((prev) =>
              prev && prev.id === nextSchedule.id ? null : prev,
            );
          }
        },
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'pmo_links',
          filter: `patient_id=eq.${patientId}`,
        },
        () => {
          void loadPatientData(false);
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
  }, [patientId, loadPatientData]);

  async function handleSaveSchedule(payload: TwoPhaseScheduleInput) {
    const supabase = createBrowserSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      throw new Error(
        'Sesi dokter tidak ditemukan. Silakan masuk kembali untuk menyimpan jadwal.',
      );
    }

    if (activeSchedule && activeSchedule.is_active) {
      // Update the existing active row in place so historical medication_logs keep their schedule_id
      const { data: updatedSchedule, error: updateError } = await supabase
        .from('treatment_schedules')
        .update({
          ...payload,
          doctor_id: user.id,
          is_active: true,
        })
        .eq('id', activeSchedule.id)
        .select('*')
        .single();

      if (updateError) {
        throw new Error(updateError.message);
      }

      setActiveSchedule(updatedSchedule as TreatmentSchedule);
      return;
    }

    // Ensure no stale active schedule violates partial unique constraint (patient_id) WHERE is_active = true
    const { error: deactivateError } = await supabase
      .from('treatment_schedules')
      .update({ is_active: false })
      .eq('patient_id', patientId)
      .eq('is_active', true);

    if (deactivateError) {
      throw new Error(deactivateError.message);
    }

    const { data: insertedSchedule, error: insertError } = await supabase
      .from('treatment_schedules')
      .insert({
        ...payload,
        patient_id: patientId,
        doctor_id: user.id,
        is_active: true,
      })
      .select('*')
      .single();

    if (insertError) {
      throw new Error(insertError.message);
    }

    setActiveSchedule(insertedSchedule as TreatmentSchedule);
  }

  const activeRealLogs = useMemo(() => {
    if (!activeSchedule) {
      return [] as MedicationLog[];
    }
    return logs.filter(
      (log) => !log.is_demo && log.schedule_id === activeSchedule.id,
    );
  }, [activeSchedule, logs]);

  const dayInfo = useMemo(() => {
    if (!activeSchedule) {
      return null;
    }
    return getTreatmentDayInfo(activeSchedule);
  }, [activeSchedule]);

  const adherenceSummary = useMemo(() => {
    if (!activeSchedule) {
      return null;
    }
    return calculateAdherenceSummary(activeSchedule, activeRealLogs);
  }, [activeSchedule, activeRealLogs]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/doctor"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 text-sm font-bold text-[#0F172A] transition-colors hover:border-[#0F766E] hover:bg-[#F0FDFA] hover:text-[#0F766E]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Kembali ke Daftar Pasien</span>
        </Link>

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
            onClick={() => void loadPatientData(false)}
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
              Gagal Memuat Data Pasien
            </p>
            <p className="mt-0.5 text-sm">{errorMessage}</p>
          </div>
          <button
            type="button"
            onClick={() => void loadPatientData(true)}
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
          aria-label="Memuat detail pasien"
          className="space-y-6"
        >
          <div className="h-40 animate-pulse rounded-3xl border border-[#CBD5E1] bg-white p-6" />
          <div className="h-80 animate-pulse rounded-3xl border border-[#CBD5E1] bg-white p-6" />
          <div className="h-96 animate-pulse rounded-3xl border border-[#CBD5E1] bg-white p-6" />
        </div>
      ) : !patient ? (
        <div className="rounded-3xl border border-dashed border-[#CBD5E1] bg-white p-10 text-center shadow-sm">
          <UserRound
            className="mx-auto h-10 w-10 text-[#475569]"
            aria-hidden="true"
          />
          <h1 className="mt-3 text-xl font-extrabold text-[#0F172A]">
            Pasien Tidak Ditemukan
          </h1>
          <p className="mx-auto mt-1 max-w-md text-sm text-[#475569]">
            Data pasien tidak tersedia atau Anda tidak memiliki akses ke akun
            tersebut.
          </p>
          <Link
            href="/doctor"
            className="mt-5 inline-flex min-h-[44px] items-center rounded-xl bg-[#0F766E] px-5 text-sm font-bold text-white hover:bg-[#115E59]"
          >
            Kembali ke Daftar Pasien
          </Link>
        </div>
      ) : (
        <>
          <section
            aria-label="Ringkasan profil dan kepatuhan pasien"
            className="rounded-3xl border border-[#CCFBF1] bg-[#F0FDFA] p-5 sm:p-6"
          >
            <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center rounded-lg bg-white px-3 py-1 font-mono text-xs font-extrabold text-[#0F766E] ring-1 ring-[#99F6E4]">
                    {patient.patient_code ?? 'Belum ada kode'}
                  </span>
                  <span className="inline-flex items-center rounded-lg bg-white px-3 py-1 text-xs font-bold text-[#334155] ring-1 ring-[#CBD5E1]">
                    {patient.preferred_language === 'su'
                      ? 'Audio: Basa Sunda'
                      : 'Audio: Bahasa Indonesia'}
                  </span>
                </div>

                <h1 className="text-2xl font-extrabold tracking-tight text-[#0F172A] sm:text-3xl">
                  {patient.full_name}
                </h1>

                <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-[#334155]">
                  <span>
                    NIK:{' '}
                    <strong className="font-mono text-[#0F172A]">
                      {patient.nik ?? 'Tidak tersedia'}
                    </strong>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-[#0F766E]" aria-hidden="true" />
                    <span>{patient.phone || patient.email}</span>
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:min-w-[340px]">
                <div className="rounded-2xl border border-[#99F6E4] bg-white p-4">
                  <p className="text-xs font-bold text-[#475569]">
                    Status Fase Pengobatan
                  </p>
                  {dayInfo && activeSchedule ? (
                    <>
                      <p className="mt-1 text-base font-extrabold text-[#0F766E]">
                        {dayInfo.isCompleted
                          ? 'Program Selesai'
                          : dayInfo.phase === 'intensive'
                            ? 'Fase Intensif'
                            : 'Fase Lanjutan'}
                      </p>
                      <p className="mt-0.5 text-xs font-medium text-[#475569]">
                        Hari ke-{dayInfo.dayNumber} dari {dayInfo.totalDays} hari
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="mt-1 text-base font-extrabold text-[#B45309]">
                        Menunggu Jadwal
                      </p>
                      <p className="mt-0.5 text-xs font-medium text-[#475569]">
                        Atur jadwal di editor di bawah
                      </p>
                    </>
                  )}
                </div>

                <div className="rounded-2xl border border-[#99F6E4] bg-white p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-[#475569]">
                      Kepatuhan Nyata
                    </p>
                    <CheckCircle2
                      className="h-4 w-4 text-[#15803D]"
                      aria-hidden="true"
                    />
                  </div>
                  {adherenceSummary ? (
                    <>
                      <p
                        className={`mt-1 text-2xl font-extrabold ${
                          adherenceSummary.compliancePercent < 80
                            ? 'text-[#B45309]'
                            : 'text-[#15803D]'
                        }`}
                      >
                        {adherenceSummary.compliancePercent}%
                      </p>
                      <p className="mt-0.5 text-xs font-medium text-[#475569]">
                        {adherenceSummary.takenSlots}/
                        {adherenceSummary.totalScheduledSlots} dosis terjadwal
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="mt-1 text-xl font-extrabold text-[#475569]">
                        0%
                      </p>
                      <p className="mt-0.5 text-xs font-medium text-[#475569]">
                        Belum ada jadwal aktif
                      </p>
                    </>
                  )}
                </div>
              </div>
            </div>
          </section>

          <ComplianceCalendar schedule={activeSchedule} logs={activeRealLogs} />

          <ScheduleEditorForm
            patientId={patient.id}
            initialSchedule={activeSchedule}
            onSave={handleSaveSchedule}
          />

          <PatientAdherenceHistory
            schedule={activeSchedule}
            logs={activeRealLogs}
            pmoLinks={pmoLinks}
          />
        </>
      )}
    </div>
  );
}
