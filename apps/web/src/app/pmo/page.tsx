'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  BellRing,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  HeartHandshake,
  Loader2,
  MessageCircle,
  Phone,
  Sparkles,
  Stethoscope,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  DEFAULT_TIMEZONE,
  buildSupportiveWhatsAppUrl,
  getTreatmentDayInfo,
  linkPmoByCode,
  normalizeIndonesianPhone,
  parseQrPayload,
  toLocalDateString,
  type MedicationLog,
  type MedicationLogStatus,
  type Profile,
  type TreatmentSchedule,
} from '@ingat-obat/shared';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import {
  fetchActiveSchedule,
  fetchLinkedPatients,
  fetchPatientTodayLogs,
  formatTimeInZone,
  removeById,
  sanitizeTelHref,
  upsertById,
  type LinkedPatientEntry,
} from './lib/pmo-data';

const REFERRAL_CODE_REGEX = /^[A-Z0-9]{6}$/;

const SLOT_STATUS_DISPLAY: Readonly<
  Record<MedicationLogStatus, { label: string; badgeClass: string }>
> = {
  pending: {
    label: 'Menunggu',
    badgeClass: 'border border-[#CBD5E1] bg-[#F8FAFC] text-[#334155]',
  },
  reminded_15: {
    label: 'Menunggu (Pengingat 15 Menit)',
    badgeClass: 'border border-[#FCD34D] bg-[#FFFBEB] text-[#92400E]',
  },
  escalated_30: {
    label: 'Perlu Perhatian - Lewat 30 Menit',
    badgeClass: 'border border-[#D97706] bg-[#FEF3C7] text-[#92400E]',
  },
  taken: {
    label: 'Sudah Minum',
    badgeClass: 'border border-[#86EFAC] bg-[#DCFCE7] text-[#166534]',
  },
  missed: {
    label: 'Terlewat',
    badgeClass: 'border border-[#FCA5A5] bg-[#FEE2E2] text-[#991B1B]',
  },
};

function resolveConnectCode(
  rawInput: string,
): { ok: true; code: string } | { ok: false; error: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      ok: false,
      error:
        'Masukkan kode referral 6 karakter atau tempel kode QR undangan dari pasien.',
    };
  }

  if (trimmed.includes(':')) {
    const parsed = parseQrPayload(trimmed);
    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }
    if (parsed.kind !== 'invite') {
      return {
        ok: false,
        error:
          'Kode QR ini bukan kode undangan pasien. Gunakan QR Undangan (ingatobat:invite:...) atau ketik 6 karakter kode referral.',
      };
    }
    const normalized = parsed.value.trim().toUpperCase();
    if (!REFERRAL_CODE_REGEX.test(normalized)) {
      return {
        ok: false,
        error:
          'Kode undangan pada QR harus terdiri dari 6 karakter huruf atau angka.',
      };
    }
    return { ok: true, code: normalized };
  }

  const normalized = trimmed.replace(/\s+/g, '').toUpperCase();
  if (!REFERRAL_CODE_REGEX.test(normalized)) {
    return {
      ok: false,
      error: 'Kode referral harus terdiri dari 6 karakter huruf atau angka.',
    };
  }
  return { ok: true, code: normalized };
}

export default function PmoHomePage() {
  const [pmoProfile, setPmoProfile] = useState<Profile | null>(null);
  const [linkedPatients, setLinkedPatients] = useState<LinkedPatientEntry[]>(
    [],
  );
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(
    null,
  );
  const selectedPatientIdRef = useRef<string | null>(null);
  const [schedule, setSchedule] = useState<TreatmentSchedule | null>(null);
  const [logs, setLogs] = useState<MedicationLog[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingPatient, setIsLoadingPatient] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [isAddFormOpen, setIsAddFormOpen] = useState(false);
  const [inviteInput, setInviteInput] = useState('');
  const [relationshipLabel, setRelationshipLabel] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadSelectedPatientData = useCallback(async (patientId: string) => {
    setIsLoadingPatient(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const activeSchedule = await fetchActiveSchedule(supabase, patientId);
      setSchedule(activeSchedule);

      const tz = activeSchedule?.timezone || DEFAULT_TIMEZONE;
      const todayLogs = await fetchPatientTodayLogs(
        supabase,
        patientId,
        activeSchedule?.id ?? null,
        tz,
      );
      setLogs(todayLogs);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Gagal memuat jadwal dan status pasien.',
      );
    } finally {
      setIsLoadingPatient(false);
    }
  }, []);

  const loadPmoDashboard = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const supabase = createBrowserSupabaseClient();
      const { data: authData, error: authError } =
        await supabase.auth.getUser();
      if (authError || !authData.user) {
        throw new Error('Sesi masuk tidak ditemukan. Silakan masuk kembali.');
      }

      const pmoId = authData.user.id;
      const [profileRes, patients] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', pmoId).single(),
        fetchLinkedPatients(supabase, pmoId),
      ]);

      if (profileRes.error) {
        throw new Error(profileRes.error.message);
      }

      setPmoProfile(profileRes.data as Profile);
      setLinkedPatients(patients);

      if (patients.length > 0) {
        const initialId = patients[0].link.patient_id;
        setSelectedPatientId(initialId);
        await loadSelectedPatientData(initialId);
      } else {
        setSelectedPatientId(null);
        setSchedule(null);
        setLogs([]);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Gagal memuat beranda PMO. Silakan coba lagi.',
      );
    } finally {
      setIsLoading(false);
    }
  }, [loadSelectedPatientData]);

  useEffect(() => {
    void loadPmoDashboard();
  }, [loadPmoDashboard]);

  useEffect(() => {
    selectedPatientIdRef.current = selectedPatientId;
  }, [selectedPatientId]);

  // Subscribe to pmo_links updates for this PMO
  useEffect(() => {
    if (!pmoProfile?.id) {
      return;
    }

    let isCancelled = false;
    const supabase = createBrowserSupabaseClient();
    const channel = supabase
      .channel(`pmo-links-${pmoProfile.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'pmo_links',
          filter: `pmo_id=eq.${pmoProfile.id}`,
        },
        () => {
          void fetchLinkedPatients(supabase, pmoProfile.id)
            .then((patients) => {
              if (isCancelled) {
                return;
              }
              setLinkedPatients(patients);
              const currentSelectedId = selectedPatientIdRef.current;
              const stillExists = Boolean(
                currentSelectedId &&
                  patients.some(
                    (entry) => entry.link.patient_id === currentSelectedId,
                  ),
              );

              if (stillExists) {
                return;
              }

              const nextId = patients[0]?.link.patient_id ?? null;
              selectedPatientIdRef.current = nextId;
              setSelectedPatientId(nextId);

              if (nextId) {
                void loadSelectedPatientData(nextId);
              } else {
                setSchedule(null);
                setLogs([]);
              }
            })
            .catch(() => {});
        },
      )
      .subscribe();

    return () => {
      isCancelled = true;
      void supabase.removeChannel(channel);
    };
  }, [pmoProfile?.id, loadSelectedPatientData]);

  // Subscribe to Realtime medication_logs & treatment_schedules for the selected patient
  useEffect(() => {
    if (!selectedPatientId) {
      return;
    }

    const supabase = createBrowserSupabaseClient();
    const activeTz = schedule?.timezone || DEFAULT_TIMEZONE;
    const activeScheduleId = schedule?.id ?? null;

    const channel = supabase
      .channel(`pmo-monitor-${selectedPatientId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'treatment_schedules',
          filter: `patient_id=eq.${selectedPatientId}`,
        },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const deletedId = (payload.old as { id?: string } | null)?.id;
            setSchedule((prev) =>
              prev && prev.id === deletedId ? null : prev,
            );
            return;
          }

          const nextSchedule = payload.new as TreatmentSchedule | null;
          if (!nextSchedule) {
            return;
          }
          if (nextSchedule.is_active) {
            setSchedule(nextSchedule);
            const nextTz = nextSchedule.timezone || DEFAULT_TIMEZONE;
            void fetchPatientTodayLogs(
              supabase,
              selectedPatientId,
              nextSchedule.id,
              nextTz,
            )
              .then((todayLogs) => setLogs(todayLogs))
              .catch(() => {});
          } else {
            setSchedule((prev) =>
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
          table: 'medication_logs',
          filter: `patient_id=eq.${selectedPatientId}`,
        },
        (payload) => {
          const todayDate = toLocalDateString(new Date(), activeTz);
          if (payload.eventType === 'DELETE') {
            const deletedId = (payload.old as { id?: string } | null)?.id;
            if (deletedId) {
              setLogs((prev) => removeById(prev, deletedId));
            }
            return;
          }

          const nextLog = payload.new as MedicationLog | null;
          if (!nextLog || nextLog.log_date !== todayDate) {
            return;
          }
          if (
            !nextLog.is_demo &&
            activeScheduleId &&
            nextLog.schedule_id !== activeScheduleId
          ) {
            return;
          }
          setLogs((prev) => upsertById(prev, nextLog));
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [selectedPatientId, schedule?.id, schedule?.timezone]);

  async function handleSelectPatient(patientId: string) {
    setSelectedPatientId(patientId);
    setFormError(null);
    await loadSelectedPatientData(patientId);
  }

  async function handleConnectPatient(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pmoProfile) {
      return;
    }

    setFormError(null);
    setFormSuccess(null);

    const resolved = resolveConnectCode(inviteInput);
    if (!resolved.ok) {
      setFormError(resolved.error);
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const newLink = await linkPmoByCode(
        supabase,
        resolved.code,
        relationshipLabel.trim(),
      );
      const updatedPatients = await fetchLinkedPatients(
        supabase,
        pmoProfile.id,
      );
      setLinkedPatients(updatedPatients);

      const targetPatientId =
        newLink?.patient_id ?? updatedPatients[0]?.link.patient_id ?? null;
      if (targetPatientId) {
        setSelectedPatientId(targetPatientId);
        await loadSelectedPatientData(targetPatientId);
      }

      const linkedEntry = updatedPatients.find(
        (item) => item.link.patient_id === targetPatientId,
      );
      const patientName =
        linkedEntry?.patientProfile?.full_name ?? 'pasien baru';

      setInviteInput('');
      setRelationshipLabel('');
      setIsAddFormOpen(false);
      setFormSuccess(`Berhasil terhubung untuk mendampingi ${patientName}.`);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Gagal menghubungkan pasien. Periksa kembali kode referral atau QR undangan.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  const selectedEntry = useMemo(
    () =>
      linkedPatients.find(
        (entry) => entry.link.patient_id === selectedPatientId,
      ) ?? null,
    [linkedPatients, selectedPatientId],
  );

  const now = new Date();
  const timeZone = schedule?.timezone || DEFAULT_TIMEZONE;
  const todayDate = toLocalDateString(now, timeZone);

  const dayInfo = useMemo(() => {
    if (!schedule) {
      return null;
    }
    return getTreatmentDayInfo(schedule, now);
  }, [schedule, todayDate]);

  const sortedSlots = useMemo(() => {
    if (!schedule) {
      return [];
    }
    return schedule.reminder_times.slice().sort((a, b) => a.localeCompare(b));
  }, [schedule]);

  const realLogs = useMemo(() => {
    if (!schedule) {
      return [];
    }
    return logs.filter(
      (log) =>
        !log.is_demo &&
        log.log_date === todayDate &&
        log.schedule_id === schedule.id,
    );
  }, [logs, schedule, todayDate]);

  const demoLog = useMemo(
    () =>
      logs.find(
        (log) =>
          log.is_demo &&
          log.log_date === todayDate &&
          (!schedule || log.schedule_id === schedule.id),
      ) ?? null,
    [logs, schedule, todayDate],
  );

  const escalatedLogs = useMemo(
    () =>
      logs.filter(
        (log) =>
          log.log_date === todayDate &&
          (log.is_demo || !schedule || log.schedule_id === schedule.id) &&
          log.status === 'escalated_30',
      ),
    [logs, schedule, todayDate],
  );

  const slotRows = useMemo(() => {
    return sortedSlots.map((slotTime) => {
      const log =
        realLogs.find((item) => item.scheduled_time === slotTime) ?? null;
      return {
        slotTime,
        log,
        status: log?.status ?? ('pending' as MedicationLogStatus),
      };
    });
  }, [sortedSlots, realLogs]);

  const todayOverallStatus = useMemo(() => {
    if (escalatedLogs.length > 0) {
      return {
        label: 'Perlu Perhatian - Lewat 30 Menit',
        badgeClass: 'border border-[#D97706] bg-[#FEF3C7] text-[#92400E]',
      };
    }

    if (demoLog?.status === 'taken') {
      const takenTime = formatTimeInZone(demoLog.taken_at, timeZone);
      return {
        label: takenTime ? `Sudah Minum (${takenTime} WIB)` : 'Sudah Minum',
        badgeClass: 'border border-[#86EFAC] bg-[#DCFCE7] text-[#166534]',
      };
    }

    if (
      dayInfo?.isActiveDay &&
      slotRows.length > 0 &&
      slotRows.every((row) => row.status === 'taken')
    ) {
      const latestTakenAt = slotRows
        .map((row) => row.log?.taken_at ?? null)
        .filter((val): val is string => Boolean(val))
        .sort()
        .pop();
      const takenTime = formatTimeInZone(latestTakenAt, timeZone);
      return {
        label: takenTime ? `Sudah Minum (${takenTime} WIB)` : 'Sudah Minum',
        badgeClass: 'border border-[#86EFAC] bg-[#DCFCE7] text-[#166534]',
      };
    }

    if (slotRows.some((row) => row.status === 'missed')) {
      return {
        label: 'Terlewat',
        badgeClass: 'border border-[#FCA5A5] bg-[#FEE2E2] text-[#991B1B]',
      };
    }

    if (dayInfo && !dayInfo.isActiveDay && slotRows.every((row) => !row.log)) {
      return {
        label: dayInfo.isCompleted ? 'Program Selesai' : 'Hari Istirahat',
        badgeClass: 'border border-[#CBD5E1] bg-[#F8FAFC] text-[#334155]',
      };
    }

    return {
      label: 'Menunggu',
      badgeClass: 'border border-[#CBD5E1] bg-[#F8FAFC] text-[#334155]',
    };
  }, [escalatedLogs.length, demoLog, dayInfo, slotRows, timeZone]);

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
          Memuat pantauan pasien PMO...
        </p>
      </div>
    );
  }

  if (errorMessage || !pmoProfile) {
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
              Tidak Dapat Memuat Beranda PMO
            </h1>
            <p className="mt-1 text-sm text-[#334155]">
              {errorMessage || 'Profil PMO tidak ditemukan.'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void loadPmoDashboard()}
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

  const showConnectForm = linkedPatients.length === 0 || isAddFormOpen;
  const patientName =
    selectedEntry?.patientProfile?.full_name || 'Pasien Terhubung';
  const patientPhone = selectedEntry?.patientProfile?.phone ?? null;
  const telHref = sanitizeTelHref(patientPhone);
  const hasWhatsAppPhone =
    Boolean(patientPhone) &&
    normalizeIndonesianPhone(patientPhone ?? '').length >= 7;
  const waIdUrl = hasWhatsAppPhone
    ? buildSupportiveWhatsAppUrl(patientPhone ?? '', patientName, 'id')
    : null;
  const waSuUrl = hasWhatsAppPhone
    ? buildSupportiveWhatsAppUrl(patientPhone ?? '', patientName, 'su')
    : null;

  const progressHeading =
    dayInfo && dayInfo.dayNumber >= 1
      ? `Hari ke-${dayInfo.dayNumber} dari ${dayInfo.totalDays}`
      : dayInfo?.isCompleted
        ? `Program ${dayInfo.totalDays} hari selesai`
        : schedule
          ? `Mulai ${schedule.start_date} (${dayInfo?.totalDays ?? schedule.duration_days} hari)`
          : 'Menunggu jadwal dari dokter';

  const phaseLabel =
    dayInfo?.phase === 'continuation' ? 'Fase Lanjutan' : 'Fase Intensif';

  const escalatedSlotText = escalatedLogs
    .map((item) => item.scheduled_time)
    .join(', ');
  const hasDemoEscalation = escalatedLogs.some((item) => item.is_demo);

  return (
    <div className="flex flex-col gap-5">
      {/* PMO Welcome & Add Patient Toggle */}
      <section className="rounded-2xl border border-[#99F6E4] bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#0F766E]">
              Pengawas Menelan Obat
            </p>
            <h1 className="mt-1 text-2xl font-extrabold text-[#0F172A]">
              Halo, {pmoProfile.full_name}
            </h1>
            <p className="mt-1 text-sm text-[#334155]">
              Pantau jadwal minum obat pasien secara langsung dan beri dukungan
              hangat setiap hari.
            </p>
          </div>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#CCFBF1] text-[#0F766E]">
            <HeartHandshake className="h-6 w-6" aria-hidden="true" />
          </span>
        </div>

        {linkedPatients.length > 0 ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-4">
            <span className="text-xs font-bold text-[#334155]">
              Pasien dipantau: {linkedPatients.length}
            </span>
            <button
              type="button"
              aria-expanded={isAddFormOpen}
              onClick={() => {
                setFormError(null);
                setFormSuccess(null);
                setIsAddFormOpen((prev) => !prev);
              }}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#0F766E] bg-[#F0FDFA] px-4 py-2 text-sm font-extrabold text-[#0F766E] transition-colors hover:bg-[#CCFBF1]"
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>
                {isAddFormOpen ? 'Tutup Form Tautan' : 'Tambah Pasien'}
              </span>
            </button>
          </div>
        ) : null}
      </section>

      {formSuccess ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-start gap-2.5 rounded-xl border border-[#86EFAC] bg-[#DCFCE7] p-4 text-sm font-bold text-[#166534]"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{formSuccess}</span>
        </div>
      ) : null}

      {formError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] p-4 text-sm font-bold text-[#991B1B]"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{formError}</span>
        </div>
      ) : null}

      {/* Connect Patient Form */}
      {showConnectForm ? (
        <section
          aria-labelledby="connect-patient-heading"
          className="flex flex-col gap-4 rounded-2xl border-2 border-[#0F766E] bg-white p-5 shadow-sm"
        >
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#CCFBF1] text-[#0F766E]">
              <UserPlus className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="connect-patient-heading"
                className="text-lg font-extrabold text-[#0F172A]"
              >
                Hubungkan dengan Pasien
              </h2>
              <p className="text-xs font-medium text-[#334155]">
                Masukkan kode referral 6 huruf/angka atau tempel QR undangan
                dari halaman Kelola PMO pasien
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => void handleConnectPatient(e)}
            className="flex flex-col gap-3.5"
          >
            <div>
              <label
                htmlFor="invite-code-input"
                className="block text-sm font-bold text-[#0F172A]"
              >
                Kode Referral 6 Karakter atau Kode QR Undangan
              </label>
              <input
                id="invite-code-input"
                type="text"
                value={inviteInput}
                onChange={(e) => setInviteInput(e.target.value)}
                placeholder="Contoh: ABC234 atau ingatobat:invite:ABC234"
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-base text-[#0F172A] placeholder:text-[#64748B] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20"
              />
            </div>

            <div>
              <label
                htmlFor="relationship-label-input"
                className="block text-sm font-bold text-[#0F172A]"
              >
                Hubungan dengan Pasien (Opsional)
              </label>
              <input
                id="relationship-label-input"
                type="text"
                value={relationshipLabel}
                onChange={(e) => setRelationshipLabel(e.target.value)}
                placeholder="Contoh: Suami, Istri, Anak, Kader Puskesmas"
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-base text-[#0F172A] placeholder:text-[#64748B] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 py-3 text-base font-extrabold text-white transition-colors hover:bg-[#115E59] disabled:opacity-70"
            >
              {isSubmitting ? (
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              ) : (
                <UserPlus className="h-5 w-5" aria-hidden="true" />
              )}
              <span>Hubungkan Pasien</span>
            </button>
          </form>
        </section>
      ) : null}

      {/* Multi-Patient Selector */}
      {linkedPatients.length > 1 ? (
        <section className="rounded-2xl border border-[#CBD5E1] bg-white p-4 shadow-sm">
          <label
            htmlFor="patient-selector"
            className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A]"
          >
            <Users className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
            <span>Pilih Pasien yang Dipantau</span>
          </label>
          <select
            id="patient-selector"
            value={selectedPatientId ?? ''}
            onChange={(e) => void handleSelectPatient(e.target.value)}
            className="mt-2 min-h-[48px] w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2.5 text-base font-bold text-[#0F172A] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20"
          >
            {linkedPatients.map((entry) => {
              const name =
                entry.patientProfile?.full_name ?? 'Pasien Terhubung';
              const rel = entry.link.relationship_label
                ? ` (${entry.link.relationship_label})`
                : '';
              return (
                <option key={entry.link.id} value={entry.link.patient_id}>
                  {name}
                  {rel}
                </option>
              );
            })}
          </select>
        </section>
      ) : null}

      {/* Selected Patient Monitoring View */}
      {selectedEntry ? (
        isLoadingPatient ? (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-center gap-3 rounded-2xl border border-[#CBD5E1] bg-white px-5 py-10 shadow-sm"
          >
            <Loader2
              className="h-6 w-6 animate-spin text-[#0F766E]"
              aria-hidden="true"
            />
            <span className="text-sm font-bold text-[#0F172A]">
              Memuat status pengobatan {patientName}...
            </span>
          </div>
        ) : (
          <>
            {/* Realtime 30-Minute Escalation Banner */}
            {escalatedLogs.length > 0 ? (
              <section
                role="alert"
                aria-labelledby="escalation-banner-heading"
                className="flex flex-col gap-3.5 rounded-2xl border-2 border-[#D97706] bg-[#FFFBEB] p-5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#B45309] text-white">
                      <BellRing className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <h2
                        id="escalation-banner-heading"
                        className="text-lg font-extrabold text-[#92400E]"
                      >
                        Perlu Perhatian (Lewat 30 Menit)
                      </h2>
                      <p className="mt-1 text-sm font-medium leading-relaxed text-[#0F172A]">
                        {patientName} belum mengonfirmasi jadwal minum obat jam{' '}
                        <span className="font-extrabold">
                          {escalatedSlotText}
                        </span>
                        . Mari sapa dengan hangat dan penuh dukungan agar tetap
                        nyaman minum obat hari ini.
                      </p>
                    </div>
                  </div>

                  {hasDemoEscalation ? (
                    <span className="shrink-0 rounded-full border border-[#D97706] bg-white px-2.5 py-0.5 text-[11px] font-extrabold text-[#92400E]">
                      Simulasi Demo
                    </span>
                  ) : null}
                </div>

                {telHref || (waIdUrl && waSuUrl) ? (
                  <div className="flex flex-col gap-2.5">
                    {telHref ? (
                      <a
                        href={telHref}
                        className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#B45309] px-4 py-3 text-base font-extrabold text-white transition-colors hover:bg-[#92400E]"
                      >
                        <Phone className="h-5 w-5" aria-hidden="true" />
                        <span>Telepon {patientName}</span>
                      </a>
                    ) : null}

                    {waIdUrl && waSuUrl ? (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <a
                          href={waIdUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#92400E] px-4 py-2.5 text-sm font-extrabold text-white transition-colors hover:bg-[#78350F]"
                        >
                          <MessageCircle
                            className="h-4 w-4 shrink-0"
                            aria-hidden="true"
                          />
                          <span>WhatsApp (Bahasa Indonesia)</span>
                        </a>
                        <a
                          href={waSuUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#92400E] px-4 py-2.5 text-sm font-extrabold text-white transition-colors hover:bg-[#78350F]"
                        >
                          <MessageCircle
                            className="h-4 w-4 shrink-0"
                            aria-hidden="true"
                          />
                          <span>WhatsApp (Basa Sunda)</span>
                        </a>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <p className="rounded-xl border border-[#FCD34D] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#92400E]">
                    Nomor telepon pasien belum tersedia. Sapa pasien secara
                    langsung atau ingatkan pasien untuk melengkapi nomor HP.
                  </p>
                )}
              </section>
            ) : null}

            {/* Patient Today Summary Card */}
            <section
              aria-labelledby="patient-summary-heading"
              className="flex flex-col gap-4 rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2
                      id="patient-summary-heading"
                      className="text-xl font-extrabold text-[#0F172A]"
                    >
                      {patientName}
                    </h2>
                    {selectedEntry.link.relationship_label ? (
                      <span className="rounded-full border border-[#99F6E4] bg-[#F0FDFA] px-2.5 py-0.5 text-xs font-bold text-[#0F766E]">
                        {selectedEntry.link.relationship_label}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs font-semibold text-[#334155]">
                    Status Hari Ini ({todayDate} WIB)
                  </p>
                </div>

                <span
                  className={`rounded-full px-3 py-1 text-xs font-extrabold ${todayOverallStatus.badgeClass}`}
                >
                  {todayOverallStatus.label}
                </span>
              </div>

              {schedule ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F0FDFA] px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Sparkles
                        className="h-5 w-5 text-[#0F766E]"
                        aria-hidden="true"
                      />
                      <span className="text-base font-extrabold text-[#0F172A]">
                        {progressHeading}
                      </span>
                    </div>
                    <span className="rounded-full border border-[#99F6E4] bg-white px-3 py-1 text-xs font-extrabold text-[#0F766E]">
                      {phaseLabel}
                    </span>
                  </div>

                  {/* Today's dose slots */}
                  <div>
                    <h3 className="text-sm font-extrabold text-[#0F172A]">
                      Jadwal Minum Obat Hari Ini
                    </h3>
                    {!dayInfo?.isActiveDay &&
                    slotRows.every((row) => row.log === null) ? (
                      <p className="mt-2 rounded-xl bg-[#F8FAFC] p-3.5 text-sm font-medium text-[#334155]">
                        {dayInfo?.isCompleted
                          ? 'Seluruh masa pengobatan terjadwal pasien telah selesai.'
                          : 'Hari ini bukan jadwal minum obat pasien (hari istirahat).'}
                      </p>
                    ) : (
                      <ul className="mt-2 flex flex-col gap-2.5">
                        {slotRows.map((slot) => {
                          const meta = SLOT_STATUS_DISPLAY[slot.status];
                          const takenTime =
                            slot.status === 'taken'
                              ? formatTimeInZone(slot.log?.taken_at, timeZone)
                              : null;

                          return (
                            <li
                              key={slot.slotTime}
                              className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3"
                            >
                              <div className="flex items-center gap-2 text-base font-extrabold text-[#0F172A]">
                                <Clock
                                  className="h-4 w-4 text-[#0F766E]"
                                  aria-hidden="true"
                                />
                                <span>{slot.slotTime} WIB</span>
                              </div>
                              <span
                                className={`rounded-full px-3 py-1 text-xs font-bold ${meta.badgeClass}`}
                              >
                                {takenTime
                                  ? `${meta.label} (${takenTime})`
                                  : meta.label}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>

                  {schedule.doctor_notes ? (
                    <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                      <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#0F766E]">
                        <Stethoscope className="h-4 w-4" aria-hidden="true" />
                        <span>Catatan Dokter</span>
                      </div>
                      <p className="mt-1.5 text-sm font-medium leading-relaxed text-[#0F172A]">
                        {schedule.doctor_notes}
                      </p>
                    </div>
                  ) : null}

                  {schedule.puskesmas_name ? (
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-sm">
                      <div className="flex items-center gap-2 font-semibold text-[#0F172A]">
                        <Building2
                          className="h-4 w-4 text-[#0F766E]"
                          aria-hidden="true"
                        />
                        <span>{schedule.puskesmas_name}</span>
                      </div>
                      {sanitizeTelHref(schedule.puskesmas_phone) ? (
                        <a
                          href={sanitizeTelHref(schedule.puskesmas_phone) ?? '#'}
                          className="inline-flex min-h-[44px] items-center font-bold text-[#0F766E] underline"
                        >
                          {schedule.puskesmas_phone}
                        </a>
                      ) : null}
                    </div>
                  ) : null}

                  <Link
                    href="/pmo/calendar"
                    className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border-2 border-[#0F766E] bg-[#F0FDFA] px-4 py-3 text-sm font-extrabold text-[#0F766E] transition-colors hover:bg-[#CCFBF1]"
                  >
                    <CalendarDays className="h-4 w-4" aria-hidden="true" />
                    <span>Lihat Kalender Kepatuhan 180 Hari</span>
                  </Link>
                </>
              ) : (
                <div className="flex items-start gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-sm text-[#334155]">
                  <Stethoscope
                    className="mt-0.5 h-5 w-5 shrink-0 text-[#0F766E]"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-bold text-[#0F172A]">
                      Jadwal Belum Diatur Dokter
                    </p>
                    <p className="mt-1">
                      Pasien sudah terhubung. Jadwal minum obat akan muncul
                      otomatis setelah dokter menetapkannya.
                    </p>
                  </div>
                </div>
              )}
            </section>
          </>
        )
      ) : null}
    </div>
  );
}
