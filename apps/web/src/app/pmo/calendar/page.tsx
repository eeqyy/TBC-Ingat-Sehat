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
  Users,
} from 'lucide-react';
import {
  WEEKLY_BADGES,
  calculateAdherenceSummary,
  type MedicationLog,
  type TreatmentSchedule,
} from '@ingat-obat/shared';
import { ComplianceCalendar } from '@/components/ComplianceCalendar';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import {
  fetchActiveSchedule,
  fetchLinkedPatients,
  fetchPatientNonDemoLogs,
  type LinkedPatientEntry,
} from '../lib/pmo-data';

export default function PmoCalendarPage() {
  const [linkedPatients, setLinkedPatients] = useState<LinkedPatientEntry[]>(
    [],
  );
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(
    null,
  );
  const [schedule, setSchedule] = useState<TreatmentSchedule | null>(null);
  const [logs, setLogs] = useState<MedicationLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingPatient, setIsLoadingPatient] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadPatientCalendar = useCallback(async (patientId: string) => {
    setIsLoadingPatient(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const activeSchedule = await fetchActiveSchedule(supabase, patientId);
      setSchedule(activeSchedule);

      if (activeSchedule) {
        const fetchedLogs = await fetchPatientNonDemoLogs(
          supabase,
          patientId,
          activeSchedule.id,
        );
        setLogs(fetchedLogs);
      } else {
        setLogs([]);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Gagal memuat kalender kepatuhan pasien.',
      );
    } finally {
      setIsLoadingPatient(false);
    }
  }, []);

  const loadCalendarPage = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const supabase = createBrowserSupabaseClient();
      const { data: authData, error: authError } =
        await supabase.auth.getUser();
      if (authError || !authData.user) {
        throw new Error('Sesi masuk tidak ditemukan. Silakan masuk kembali.');
      }

      const patients = await fetchLinkedPatients(supabase, authData.user.id);
      setLinkedPatients(patients);

      if (patients.length > 0) {
        const initialId = patients[0].link.patient_id;
        setSelectedPatientId(initialId);
        await loadPatientCalendar(initialId);
      } else {
        setSelectedPatientId(null);
        setSchedule(null);
        setLogs([]);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Gagal memuat data kalender pantauan PMO.',
      );
    } finally {
      setIsLoading(false);
    }
  }, [loadPatientCalendar]);

  useEffect(() => {
    void loadCalendarPage();
  }, [loadCalendarPage]);

  async function handleSelectPatient(patientId: string) {
    setSelectedPatientId(patientId);
    setErrorMessage(null);
    await loadPatientCalendar(patientId);
  }

  const selectedEntry = useMemo(
    () =>
      linkedPatients.find(
        (entry) => entry.link.patient_id === selectedPatientId,
      ) ?? null,
    [linkedPatients, selectedPatientId],
  );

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
          Memuat kalender kepatuhan 180 hari...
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
            onClick={() => void loadCalendarPage()}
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

  if (linkedPatients.length === 0) {
    return (
      <div className="flex flex-col gap-4 rounded-2xl border border-[#CBD5E1] bg-white p-6 text-center shadow-sm">
        <h1 className="text-xl font-extrabold text-[#0F172A]">
          Kalender &amp; Lencana Kepatuhan
        </h1>
        <p className="text-sm leading-relaxed text-[#334155]">
          Belum ada pasien yang terhubung dengan akun PMO Anda. Hubungkan pasien
          terlebih dahulu melalui kode referral di halaman Beranda.
        </p>
        <Link
          href="/pmo"
          className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-[#0F766E] px-5 py-3 text-sm font-extrabold text-white transition-colors hover:bg-[#115E59]"
        >
          Hubungkan Pasien di Beranda
        </Link>
      </div>
    );
  }

  const unlockedSet = new Set(summary?.unlockedBadges ?? []);
  const patientName =
    selectedEntry?.patientProfile?.full_name ?? 'Pasien Terhubung';

  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-2xl border border-[#99F6E4] bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#0F766E]">
              Riwayat Kepatuhan Nyata
            </p>
            <h1 className="mt-1 text-2xl font-extrabold text-[#0F172A]">
              Kalender &amp; Lencana Kepatuhan
            </h1>
            <p className="mt-1 text-sm font-semibold text-[#334155]">
              Pasien: {patientName}
            </p>
          </div>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#CCFBF1] text-[#0F766E]">
            <Sparkles className="h-6 w-6" aria-hidden="true" />
          </span>
        </div>

        {linkedPatients.length > 1 ? (
          <div className="mt-4 border-t border-[#E2E8F0] pt-4">
            <label
              htmlFor="calendar-patient-selector"
              className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#334155]"
            >
              <Users className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
              <span>Pilih Pasien</span>
            </label>
            <select
              id="calendar-patient-selector"
              value={selectedPatientId ?? ''}
              onChange={(e) => void handleSelectPatient(e.target.value)}
              className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2.5 text-sm font-bold text-[#0F172A] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20"
            >
              {linkedPatients.map((entry) => (
                <option key={entry.link.id} value={entry.link.patient_id}>
                  {entry.patientProfile?.full_name ?? 'Pasien Terhubung'}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {isLoadingPatient ? (
          <div className="mt-4 flex items-center gap-2 text-sm font-bold text-[#0F766E]">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>Memuat kalender pasien...</span>
          </div>
        ) : summary ? (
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
                {summary.unlockedBadges.length}/{WEEKLY_BADGES.length}
              </div>
            </div>
          </div>
        ) : (
          <p className="mt-3 rounded-xl bg-[#F8FAFC] p-3 text-sm font-medium text-[#334155]">
            Jadwal pengobatan pasien belum ditetapkan oleh dokter.
          </p>
        )}
      </section>

      <ComplianceCalendar schedule={schedule} logs={logs} />

      <section
        aria-labelledby="pmo-weekly-badges-heading"
        className="flex flex-col gap-4 rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-sm"
      >
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#92400E]">
            <Award className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2
              id="pmo-weekly-badges-heading"
              className="text-lg font-extrabold text-[#0F172A]"
            >
              Lencana Mingguan Pasien ({summary?.unlockedBadges.length ?? 0}/
              {WEEKLY_BADGES.length})
            </h2>
            <p className="text-xs font-medium text-[#334155]">
              Bantu pasien meraih seluruh 26 lencana pekan tuntas
            </p>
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
