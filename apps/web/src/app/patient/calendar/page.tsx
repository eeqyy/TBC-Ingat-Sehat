'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Loader2,
  Lock,
  Sparkles,
} from 'lucide-react';
import {
  WEEKLY_BADGES,
  calculateAdherenceSummary,
  type IngatObatSupabaseClient,
  type MedicationLog,
  type TreatmentSchedule,
} from '@ingat-obat/shared';
import { ComplianceCalendar } from '@/components/ComplianceCalendar';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';

const LOGS_PAGE_SIZE = 1000;

async function fetchPatientNonDemoLogs(
  supabase: IngatObatSupabaseClient,
  patientId: string,
  scheduleId: string,
): Promise<MedicationLog[]> {
  const allLogs: MedicationLog[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from('medication_logs')
      .select('*')
      .eq('patient_id', patientId)
      .eq('schedule_id', scheduleId)
      .eq('is_demo', false)
      .order('log_date', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + LOGS_PAGE_SIZE - 1);

    if (error) {
      throw new Error(error.message);
    }

    const rows = ((data ?? []) as MedicationLog[]).filter(
      (row) => !row.is_demo,
    );
    allLogs.push(...rows);

    if (!data || data.length < LOGS_PAGE_SIZE) {
      break;
    }

    from += LOGS_PAGE_SIZE;
  }

  return allLogs;
}

export default function PatientCalendarPage() {
  const [schedule, setSchedule] = useState<TreatmentSchedule | null>(null);
  const [logs, setLogs] = useState<MedicationLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadCalendarData = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const supabase = createBrowserSupabaseClient();
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) {
        throw new Error('Sesi masuk tidak ditemukan. Silakan masuk kembali.');
      }

      const userId = authData.user.id;
      const { data: activeSchedule, error: scheduleError } = await supabase
        .from('treatment_schedules')
        .select('*')
        .eq('patient_id', userId)
        .eq('is_active', true)
        .maybeSingle();

      if (scheduleError) {
        throw new Error(scheduleError.message);
      }

      const typedSchedule =
        (activeSchedule as TreatmentSchedule | null) ?? null;
      setSchedule(typedSchedule);

      if (typedSchedule) {
        const fetchedLogs = await fetchPatientNonDemoLogs(
          supabase,
          userId,
          typedSchedule.id,
        );
        setLogs(fetchedLogs);
      } else {
        setLogs([]);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Gagal memuat kalender kepatuhan Anda. Silakan coba lagi.',
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCalendarData();
  }, [loadCalendarData]);

  const summary = useMemo(() => {
    if (!schedule) {
      return null;
    }
    return calculateAdherenceSummary(schedule, logs);
  }, [schedule, logs]);

  if (isLoading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-[#CBD5E1] bg-white px-6 py-12 text-center shadow-sm"
      >
        <Loader2
          className="h-10 w-10 animate-spin text-[#0F766E]"
          aria-hidden="true"
        />
        <p className="text-base font-bold text-[#0F172A]">
          Memuat kalender 180 hari dan lencana mingguan...
        </p>
      </div>
    );
  }

  if (errorMessage) {
    return (
      <div
        role="alert"
        className="flex flex-col gap-4 rounded-2xl border border-[#FCA5A5] bg-white p-6 shadow-sm"
      >
        <div className="flex items-start gap-3">
          <AlertCircle
            className="mt-0.5 h-6 w-6 shrink-0 text-[#991B1B]"
            aria-hidden="true"
          />
          <div>
            <h1 className="text-lg font-extrabold text-[#0F172A]">
              Gagal Memuat Kalender
            </h1>
            <p className="mt-1 text-sm text-[#334155]">{errorMessage}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void loadCalendarData()}
            className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-xl bg-[#B45309] px-5 py-3 text-base font-bold text-white transition-colors hover:bg-[#92400E]"
          >
            Coba Lagi
          </button>
          <Link
            href="/login"
            className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-[#CBD5E1] bg-white px-5 py-3 text-sm font-bold text-[#0F172A] hover:bg-[#F8FAFC]"
          >
            Masuk Ulang
          </Link>
        </div>
      </div>
    );
  }

  const unlockedSet = new Set(summary?.unlockedBadges ?? []);

  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-2xl border border-[#99F6E4] bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#0F766E]">
              Perjalanan Pengobatan 180 Hari
            </p>
            <h1 className="mt-1 text-2xl font-extrabold text-[#0F172A]">
              Kalender &amp; Lencana
            </h1>
          </div>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#CCFBF1] text-[#0F766E]">
            <Sparkles className="h-6 w-6" aria-hidden="true" />
          </span>
        </div>

        {summary ? (
          <div className="mt-4 grid grid-cols-3 gap-2.5">
            <div className="rounded-xl border border-[#99F6E4] bg-[#F0FDFA] p-3 text-center">
              <div className="text-xs font-bold text-[#0F766E]">Kepatuhan</div>
              <div className="mt-1 text-2xl font-extrabold text-[#0F172A]">
                {summary.compliancePercent}%
              </div>
            </div>
            <div className="rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-3 text-center">
              <div className="text-xs font-bold text-[#334155]">Dosis</div>
              <div className="mt-1 text-sm font-extrabold text-[#0F172A]">
                {summary.takenSlots}/{summary.totalScheduledSlots} dosis
              </div>
            </div>
            <div className="rounded-xl border border-[#FCD34D] bg-[#FFFBEB] p-3 text-center">
              <div className="text-xs font-bold text-[#92400E]">Lencana</div>
              <div className="mt-1 text-xl font-extrabold text-[#92400E]">
                {summary.unlockedBadges.length}/26
              </div>
            </div>
          </div>
        ) : (
          <p className="mt-3 rounded-xl bg-[#F8FAFC] p-3 text-sm font-medium text-[#334155]">
            Jadwal pengobatan belum ditetapkan dokter. Setelah jadwal aktif,
            persentase kepatuhan nyata dan lencana mingguan akan otomatis terisi.
          </p>
        )}
      </section>

      <ComplianceCalendar schedule={schedule} logs={logs} />

      <section
        aria-labelledby="weekly-badges-heading"
        className="flex flex-col gap-4 rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-sm"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#92400E]">
              <Award className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="weekly-badges-heading"
                className="text-lg font-extrabold text-[#0F172A]"
              >
                Galeri 26 Lencana Mingguan
              </h2>
              <p className="text-xs font-medium text-[#334155]">
                Terbuka otomatis setiap pekan tuntas tanpa jadwal terlewat
              </p>
            </div>
          </div>
        </div>

        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {WEEKLY_BADGES.map((badge) => {
            const isUnlocked = unlockedSet.has(badge.week);
            const phaseLabel =
              badge.phase === 'intensive' ? 'Fase Intensif' : 'Fase Lanjutan';

            return (
              <li
                key={badge.week}
                aria-label={`Pekan ${badge.week}: ${badge.title} - ${
                  isUnlocked ? 'Terbuka' : 'Terkunci'
                }`}
                className={`flex flex-col justify-between gap-2.5 rounded-2xl border p-4 transition-colors ${
                  isUnlocked
                    ? 'border-[#5EEAD4] bg-[#F0FDFA]'
                    : 'border-[#E2E8F0] bg-[#F8FAFC]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                      isUnlocked
                        ? 'bg-[#0F766E] text-white'
                        : 'border border-[#CBD5E1] bg-white text-[#334155]'
                    }`}
                  >
                    {isUnlocked ? (
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>Pekan {badge.week}</span>
                  </span>

                  <span
                    className={`text-[11px] font-bold ${
                      isUnlocked ? 'text-[#0F766E]' : 'text-[#475569]'
                    }`}
                  >
                    {isUnlocked ? 'Terbuka' : 'Terkunci'}
                  </span>
                </div>

                <div>
                  <h3 className="text-base font-extrabold text-[#0F172A]">
                    {badge.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#334155]">
                    {badge.description}
                  </p>
                </div>

                <div className="text-[11px] font-bold uppercase tracking-wide text-[#475569]">
                  {phaseLabel}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
