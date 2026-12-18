'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  MapPin,
  MessageCircle,
  Moon,
  Phone,
  RotateCcw,
  Sparkles,
  Stethoscope,
  Sun,
  Sunrise,
  Sunset,
  Volume2,
} from 'lucide-react';
import {
  DAILY_ENCOURAGEMENTS,
  DEFAULT_TIMEZONE,
  MASCOT_STATES,
  UNDO_WINDOW_MS,
  confirmMedicationLog,
  formatQrPayload,
  getTimeOfDayBucket,
  getTreatmentDayInfo,
  localDateTimeToUtcIso,
  normalizeIndonesianPhone,
  toLocalDateString,
  undoMedicationLog,
  type AudioLanguage,
  type MascotState,
  type MedicationLog,
  type MedicationLogStatus,
  type Profile,
  type TimeOfDayBucket,
  type TreatmentSchedule,
} from '@ingat-obat/shared';
import { LungMascot } from '@/components/LungMascot';
import { QrDisplay } from '@/components/QrDisplay';
import { playCue, stopCurrentAudio } from '@/lib/audio-engine';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';

interface UndoState {
  log: MedicationLog;
  expiresAt: number;
}

const BUCKET_META: Readonly<
  Record<TimeOfDayBucket, { label: string; greeting: string; icon: typeof Sun }>
> = {
  pagi: { label: 'Pagi', greeting: 'Selamat Pagi', icon: Sunrise },
  siang: { label: 'Siang', greeting: 'Selamat Siang', icon: Sun },
  sore: { label: 'Sore', greeting: 'Selamat Sore', icon: Sunset },
  malam: { label: 'Malam', greeting: 'Selamat Malam', icon: Moon },
};

const SLOT_STATUS_META: Readonly<
  Record<MedicationLogStatus, { label: string; badgeClass: string }>
> = {
  pending: {
    label: 'Menunggu Diminum',
    badgeClass: 'border border-[#CBD5E1] bg-[#F8FAFC] text-[#334155]',
  },
  reminded_15: {
    label: 'Pengingat Lembut (15 Menit)',
    badgeClass: 'border border-[#FCD34D] bg-[#FFFBEB] text-[#92400E]',
  },
  escalated_30: {
    label: 'Perlu Segera Diminum (30+ Menit)',
    badgeClass: 'border border-[#F59E0B] bg-[#FEF3C7] text-[#92400E]',
  },
  taken: {
    label: 'Sudah Diminum',
    badgeClass: 'border border-[#86EFAC] bg-[#DCFCE7] text-[#166534]',
  },
  missed: {
    label: 'Terlewat',
    badgeClass: 'border border-[#FCA5A5] bg-[#FEE2E2] text-[#991B1B]',
  },
};

const ACTIONABLE_PRIORITY: Readonly<Record<MedicationLogStatus, number>> = {
  escalated_30: 0,
  reminded_15: 1,
  pending: 2,
  taken: 99,
  missed: 99,
};

function getCurrentHHMMInZone(now: Date, timeZone: string): string {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = formatter.formatToParts(now);
  const rawHour = parts.find((part) => part.type === 'hour')?.value ?? '07';
  const hour = rawHour === '24' ? '00' : rawHour.padStart(2, '0');
  const minute = (
    parts.find((part) => part.type === 'minute')?.value ?? '00'
  ).padStart(2, '0');
  return `${hour}:${minute}`;
}

function getSafeExternalUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) {
    return null;
  }
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function sanitizeTelHref(rawPhone: string | null | undefined): string | null {
  if (!rawPhone) {
    return null;
  }
  const cleaned = rawPhone.replace(/[^\d+]/g, '');
  const digitsOnly = cleaned.replace(/\D/g, '');
  if (digitsOnly.length < 5) {
    return null;
  }
  return `tel:${cleaned}`;
}

function buildPuskesmasWhatsAppUrl(
  phone: string | null | undefined,
  puskesmasName: string | null | undefined,
  patientName: string,
): string | null {
  if (!phone) {
    return null;
  }
  const normalized = normalizeIndonesianPhone(phone);
  if (normalized.length < 7) {
    return null;
  }
  const clinic = puskesmasName?.trim() || 'Puskesmas';
  const msg = `Halo ${clinic}, saya ${patientName} ingin berkonsultasi mengenai jadwal minum obat TBC saya.`;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(msg)}`;
}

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

async function fetchTodayLogs(
  supabase: ReturnType<typeof createBrowserSupabaseClient>,
  patientId: string,
  scheduleId: string,
  timeZone: string,
): Promise<MedicationLog[]> {
  const todayDate = toLocalDateString(new Date(), timeZone);
  const { data, error } = await supabase
    .from('medication_logs')
    .select('*')
    .eq('patient_id', patientId)
    .eq('log_date', todayDate)
    .or(`schedule_id.eq.${scheduleId},is_demo.eq.true`);

  if (error) {
    throw new Error(error.message);
  }
  return (data ?? []) as MedicationLog[];
}

export default function PatientHomePage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [schedule, setSchedule] = useState<TreatmentSchedule | null>(null);
  const [logs, setLogs] = useState<MedicationLog[]>([]);
  const [language, setLanguage] = useState<AudioLanguage>('id');
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isConfirming, setIsConfirming] = useState(false);
  const [isUndoing, setIsUndoing] = useState(false);
  const [undoState, setUndoState] = useState<UndoState | null>(null);
  const [undoSecondsLeft, setUndoSecondsLeft] = useState(0);

  const loadPatientData = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const supabase = createBrowserSupabaseClient();
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) {
        throw new Error('Sesi masuk tidak ditemukan. Silakan masuk kembali.');
      }

      const userId = authData.user.id;
      const [profileRes, scheduleRes] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', userId).single(),
        supabase
          .from('treatment_schedules')
          .select('*')
          .eq('patient_id', userId)
          .eq('is_active', true)
          .maybeSingle(),
      ]);

      if (profileRes.error) {
        throw new Error(profileRes.error.message);
      }
      if (scheduleRes.error) {
        throw new Error(scheduleRes.error.message);
      }

      const loadedProfile = profileRes.data as Profile;
      const loadedSchedule = (scheduleRes.data as TreatmentSchedule | null) ?? null;

      setProfile(loadedProfile);
      setLanguage(loadedProfile.preferred_language === 'su' ? 'su' : 'id');
      setSchedule(loadedSchedule);

      if (loadedSchedule) {
        const tz = loadedSchedule.timezone || DEFAULT_TIMEZONE;
        const todayLogs = await fetchTodayLogs(
          supabase,
          userId,
          loadedSchedule.id,
          tz,
        );
        setLogs(todayLogs);
      } else {
        setLogs([]);
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal memuat jadwal pengobatan Anda. Silakan coba lagi.';
      setErrorMessage(msg);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPatientData();
    return () => {
      stopCurrentAudio();
    };
  }, [loadPatientData]);

  useEffect(() => {
    if (!profile?.id) {
      return;
    }

    const supabase = createBrowserSupabaseClient();
    const activeTz = schedule?.timezone || DEFAULT_TIMEZONE;
    const activeScheduleId = schedule?.id ?? null;
    const channel = supabase
      .channel(`patient-home-${profile.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'treatment_schedules',
          filter: `patient_id=eq.${profile.id}`,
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
            void fetchTodayLogs(
              supabase,
              profile.id,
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
          filter: `patient_id=eq.${profile.id}`,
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
          if (!nextLog.is_demo && nextLog.schedule_id !== activeScheduleId) {
            return;
          }
          setLogs((prev) => upsertById(prev, nextLog));
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [profile?.id, schedule?.id, schedule?.timezone]);

  useEffect(() => {
    if (!undoState) {
      setUndoSecondsLeft(0);
      return;
    }

    const updateRemaining = () => {
      const remainingMs = undoState.expiresAt - Date.now();
      if (remainingMs <= 0) {
        setUndoState(null);
        setUndoSecondsLeft(0);
        return;
      }
      setUndoSecondsLeft(Math.ceil(remainingMs / 1000));
    };

    updateRemaining();
    const interval = setInterval(updateRemaining, 250);
    return () => clearInterval(interval);
  }, [undoState]);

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

  const slotRows = useMemo(() => {
    return sortedSlots.map((slotTime) => {
      const log =
        realLogs.find((item) => item.scheduled_time === slotTime) ?? null;
      const bucket = getTimeOfDayBucket(slotTime);
      return {
        slotTime,
        bucket,
        log,
        status: log?.status ?? ('pending' as MedicationLogStatus),
      };
    });
  }, [sortedSlots, realLogs]);

  const primaryActionableSlot = useMemo(() => {
    const existingActionable = slotRows
      .filter(
        (row) =>
          row.log !== null &&
          (row.status === 'escalated_30' ||
            row.status === 'reminded_15' ||
            row.status === 'pending'),
      )
      .sort(
        (a, b) =>
          ACTIONABLE_PRIORITY[a.status] - ACTIONABLE_PRIORITY[b.status] ||
          a.slotTime.localeCompare(b.slotTime),
      );

    if (existingActionable.length > 0) {
      return existingActionable[0];
    }

    if (dayInfo?.isActiveDay) {
      const unmaterialized = slotRows.find((row) => row.log === null);
      if (unmaterialized) {
        return unmaterialized;
      }
    }

    return null;
  }, [slotRows, dayInfo?.isActiveDay]);

  const allRealDosesTaken = useMemo(() => {
    if (!dayInfo?.isActiveDay || slotRows.length === 0) {
      return false;
    }
    return slotRows.every((row) => row.status === 'taken');
  }, [dayInfo?.isActiveDay, slotRows]);

  const mascotState: MascotState = useMemo(() => {
    if (undoState !== null) {
      return 'celebrate_thumbs_up';
    }
    if (demoLog?.status === 'taken') {
      return 'celebrate_thumbs_up';
    }
    if (
      demoLog &&
      (demoLog.status === 'pending' ||
        demoLog.status === 'reminded_15' ||
        demoLog.status === 'escalated_30')
    ) {
      return 'remind_wave';
    }
    if (primaryActionableSlot !== null) {
      return 'remind_wave';
    }
    if (allRealDosesTaken) {
      return 'celebrate_thumbs_up';
    }
    return 'idle';
  }, [undoState, demoLog, primaryActionableSlot, allRealDosesTaken]);

  const greetingText = useMemo(() => {
    const currentBucket = getTimeOfDayBucket(
      getCurrentHHMMInZone(new Date(), timeZone),
    );
    return BUCKET_META[currentBucket].greeting;
  }, [timeZone]);

  const encouragement = useMemo(() => {
    const dayIndex = dayInfo && dayInfo.dayNumber >= 0 ? dayInfo.dayNumber : 0;
    const entry = DAILY_ENCOURAGEMENTS[dayIndex % DAILY_ENCOURAGEMENTS.length];
    return entry[language];
  }, [dayInfo, language]);

  async function handleLanguageToggle(nextLang: AudioLanguage) {
    setLanguage(nextLang);
    const cueKey =
      mascotState === 'celebrate_thumbs_up'
        ? nextLang === 'su'
          ? 'vo_praise_su'
          : 'vo_praise_id'
        : nextLang === 'su'
          ? 'vo_remind_su'
          : 'vo_remind_id';
    void playCue(cueKey, nextLang);

    if (profile) {
      try {
        const supabase = createBrowserSupabaseClient();
        await supabase
          .from('profiles')
          .update({ preferred_language: nextLang })
          .eq('id', profile.id);
      } catch {
        // Ignore preference persistence failures in offline/read-only mode
      }
    }
  }

  function handleManualAudioPlay() {
    const cueKey =
      mascotState === 'celebrate_thumbs_up'
        ? language === 'su'
          ? 'vo_praise_su'
          : 'vo_praise_id'
        : language === 'su'
          ? 'vo_remind_su'
          : 'vo_remind_id';
    void playCue(cueKey, language);
  }

  async function handleConfirmRealDose(slot: {
    slotTime: string;
    log: MedicationLog | null;
  }) {
    if (!schedule || !profile) {
      return;
    }

    setActionError(null);
    setIsConfirming(true);

    const praiseKey = language === 'su' ? 'vo_praise_su' : 'vo_praise_id';
    void playCue(praiseKey, language);

    try {
      const supabase = createBrowserSupabaseClient();
      const confirmed = slot.log
        ? await confirmMedicationLog(supabase, { logId: slot.log.id })
        : await confirmMedicationLog(supabase, {
            scheduleId: schedule.id,
            patientId: profile.id,
            logDate: todayDate,
            scheduledTime: slot.slotTime,
            scheduledAt: localDateTimeToUtcIso(
              todayDate,
              slot.slotTime,
              timeZone,
            ),
            isDemo: false,
          });

      setLogs((prev) => upsertById(prev, confirmed));
      setUndoState({
        log: confirmed,
        expiresAt: Date.now() + UNDO_WINDOW_MS,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal mencatat konfirmasi obat. Silakan coba lagi.';
      setActionError(msg);
    } finally {
      setIsConfirming(false);
    }
  }

  async function handleConfirmDemoDose() {
    if (!demoLog) {
      return;
    }

    setActionError(null);
    setIsConfirming(true);
    const praiseKey = language === 'su' ? 'vo_praise_su' : 'vo_praise_id';
    void playCue(praiseKey, language);

    try {
      const supabase = createBrowserSupabaseClient();
      const confirmed = await confirmMedicationLog(supabase, {
        logId: demoLog.id,
      });
      setLogs((prev) => upsertById(prev, confirmed));
      setUndoState({
        log: confirmed,
        expiresAt: Date.now() + UNDO_WINDOW_MS,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal mengonfirmasi simulasi demo.';
      setActionError(msg);
    } finally {
      setIsConfirming(false);
    }
  }

  async function handleUndoConfirmation() {
    if (!undoState) {
      return;
    }

    setActionError(null);
    setIsUndoing(true);

    try {
      const supabase = createBrowserSupabaseClient();
      const reverted = await undoMedicationLog(
        supabase,
        {
          id: undoState.log.id,
          scheduled_at: undoState.log.scheduled_at,
          log_date: undoState.log.log_date,
        },
        { timeZone },
      );

      setLogs((prev) => upsertById(prev, reverted));
      setUndoState(null);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal membatalkan konfirmasi. Silakan muat ulang halaman.';
      setActionError(msg);
    } finally {
      setIsUndoing(false);
    }
  }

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
          Memuat jadwal minum obat Anda...
        </p>
        <p className="text-sm text-[#334155]">
          Mohon tunggu sebentar, data sedang disiapkan.
        </p>
      </div>
    );
  }

  if (errorMessage || !profile) {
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
              Tidak Dapat Memuat Beranda
            </h1>
            <p className="mt-1 text-sm text-[#334155]">
              {errorMessage || 'Profil pasien tidak ditemukan.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void loadPatientData()}
            className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#B45309] px-5 py-3 text-base font-bold text-white transition-colors hover:bg-[#92400E]"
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

  if (!schedule) {
    const patientQrPayload = profile.patient_code
      ? formatQrPayload('patient', profile.patient_code)
      : null;

    return (
      <div className="flex flex-col gap-5">
        <section className="rounded-2xl border border-[#99F6E4] bg-[#F0FDFA] p-5">
          <p className="text-sm font-bold text-[#0F766E]">{greetingText}</p>
          <h1 className="mt-1 text-2xl font-extrabold text-[#0F172A]">
            {profile.full_name}
          </h1>
          <div className="mt-4 flex justify-center">
            <LungMascot state="idle" size={140} />
          </div>
          <p className="mt-3 text-center text-sm font-medium text-[#334155]">
            {MASCOT_STATES.idle.captionId}
          </p>
        </section>

        <section
          aria-labelledby="empty-schedule-heading"
          className="flex flex-col gap-4 rounded-2xl border-2 border-[#0F766E] bg-white p-6 shadow-sm"
        >
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#CCFBF1] text-[#0F766E]">
              <Stethoscope className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="empty-schedule-heading"
                className="text-xl font-extrabold text-[#0F172A]"
              >
                Menunggu Jadwal dari Dokter
              </h2>
              <p className="mt-1 text-base font-medium text-[#334155]">
                Tunjukkan ID ini ke Dokter/Pemeriksa Anda agar jadwal segera diatur
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 rounded-xl bg-[#F8FAFC] p-4">
            <div className="border-b border-[#E2E8F0] pb-3">
              <div className="text-xs font-bold uppercase tracking-wider text-[#334155]">
                Nomor Induk Kependudukan (NIK)
              </div>
              <div className="mt-1 font-mono text-xl font-extrabold tracking-wide text-[#0F172A]">
                {profile.nik || 'Belum tercatat'}
              </div>
            </div>

            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#334155]">
                Kode ID Pasien
              </div>
              <div className="mt-1 font-mono text-2xl font-extrabold tracking-wider text-[#0F766E]">
                {profile.patient_code || 'Menunggu kode'}
              </div>
            </div>
          </div>

          {patientQrPayload ? (
            <QrDisplay
              payload={patientQrPayload}
              label={`Kartu Pasien ${profile.full_name}`}
              sublabel="Dokter atau petugas Puskesmas dapat memindai kode QR ini."
            />
          ) : null}
        </section>
      </div>
    );
  }

  const telHref = sanitizeTelHref(schedule.puskesmas_phone);
  const waHref = buildPuskesmasWhatsAppUrl(
    schedule.puskesmas_phone,
    schedule.puskesmas_name,
    profile.full_name,
  );
  const mapsHref = getSafeExternalUrl(schedule.puskesmas_maps_url);

  const progressHeading =
    dayInfo && dayInfo.dayNumber >= 1
      ? `Hari ke-${dayInfo.dayNumber} dari ${dayInfo.totalDays}`
      : dayInfo?.isCompleted
        ? `Program ${dayInfo.totalDays} hari selesai`
        : `Mulai ${schedule.start_date} (${dayInfo?.totalDays ?? schedule.duration_days} hari)`;

  const phaseLabel =
    dayInfo?.phase === 'continuation' ? 'Fase Lanjutan' : 'Fase Intensif';

  const mascotCaption =
    language === 'su'
      ? MASCOT_STATES[mascotState].captionSu
      : MASCOT_STATES[mascotState].captionId;

  return (
    <div className="flex flex-col gap-5">
      {/* Greeting, Progress & Mascot Hero Card */}
      <section className="rounded-2xl border border-[#99F6E4] bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-bold text-[#0F766E]">{greetingText}</p>
            <h1 className="text-2xl font-extrabold text-[#0F172A]">
              {profile.full_name}
            </h1>
          </div>

          <span className="inline-flex items-center rounded-full border border-[#99F6E4] bg-[#F0FDFA] px-3.5 py-1.5 text-xs font-extrabold text-[#0F766E]">
            {phaseLabel}
          </span>
        </div>

        <div className="mt-3 flex items-center justify-between rounded-xl bg-[#F0FDFA] px-4 py-2.5">
          <span className="text-base font-extrabold text-[#0F172A]">
            {progressHeading}
          </span>
          <Sparkles className="h-5 w-5 text-[#0F766E]" aria-hidden="true" />
        </div>

        <div className="mt-4 flex flex-col items-center text-center">
          <LungMascot state={mascotState} size={156} />
          <p className="mt-2 text-base font-bold text-[#0F172A]">
            {mascotCaption}
          </p>
          <p className="mt-2 rounded-xl bg-[#F8FAFC] px-4 py-3 text-sm font-medium leading-relaxed text-[#334155]">
            {encouragement}
          </p>
        </div>

        {/* Audio Language Toggle & Manual Safari iOS-Safe Audio Trigger */}
        <div className="mt-4 flex flex-col gap-3 border-t border-[#E2E8F0] pt-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-[#334155]">
              Bahasa Suara
            </span>
            <div
              role="group"
              aria-label="Pilihan bahasa audio"
              className="inline-flex rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-1"
            >
              <button
                type="button"
                aria-pressed={language === 'id'}
                onClick={() => void handleLanguageToggle('id')}
                className={`min-h-[44px] rounded-lg px-4 text-sm font-extrabold transition-colors ${
                  language === 'id'
                    ? 'bg-[#0F766E] text-white'
                    : 'text-[#334155] hover:text-[#0F172A]'
                }`}
              >
                ID
              </button>
              <button
                type="button"
                aria-pressed={language === 'su'}
                onClick={() => void handleLanguageToggle('su')}
                className={`min-h-[44px] rounded-lg px-4 text-sm font-extrabold transition-colors ${
                  language === 'su'
                    ? 'bg-[#0F766E] text-white'
                    : 'text-[#334155] hover:text-[#0F172A]'
                }`}
              >
                Sunda
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={handleManualAudioPlay}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border-2 border-[#0F766E] bg-[#F0FDFA] px-4 py-2.5 text-base font-extrabold text-[#0F766E] transition-colors hover:bg-[#CCFBF1]"
          >
            <Volume2 className="h-5 w-5" aria-hidden="true" />
            <span>Putar Suara Penyemangat</span>
          </button>
        </div>
      </section>

      {/* Live Demo Escalation Card (only visible when is_demo = true log is active for today) */}
      {demoLog ? (
        <section
          aria-label="Simulasi Pengingat Demo"
          className="flex flex-col gap-3 rounded-2xl border-2 border-[#D97706] bg-[#FFFBEB] p-4 shadow-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-extrabold text-[#92400E]">
              Mode Simulasi Demo Aktif
            </span>
            <span className="rounded-full border border-[#F59E0B] bg-white px-2.5 py-0.5 text-xs font-bold text-[#92400E]">
              {SLOT_STATUS_META[demoLog.status].label}
            </span>
          </div>
          {demoLog.status !== 'taken' ? (
            <button
              type="button"
              disabled={isConfirming}
              onClick={() => void handleConfirmDemoDose()}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#B45309] px-4 py-2.5 text-base font-extrabold text-white transition-colors hover:bg-[#92400E] disabled:opacity-70"
            >
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              <span>Konfirmasi Simulasi Demo</span>
            </button>
          ) : null}
        </section>
      ) : null}

      {/* 10-Second Undo Banner */}
      {undoState ? (
        <section
          role="status"
          aria-live="polite"
          className="flex flex-col gap-3 rounded-2xl border-2 border-[#15803D] bg-[#F0FDF4] p-5 shadow-sm"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2
              className="mt-0.5 h-6 w-6 shrink-0 text-[#15803D]"
              aria-hidden="true"
            />
            <div>
              <h2 className="text-lg font-extrabold text-[#14532D]">
                Obat Jam {undoState.log.scheduled_time} Sudah Dicatat!
              </h2>
              <p className="mt-1 text-sm font-medium text-[#166534]">
                Salah pencet? Anda masih bisa membatalkan dalam{' '}
                {undoSecondsLeft} detik.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isUndoing}
            onClick={() => void handleUndoConfirmation()}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border-2 border-[#15803D] bg-white px-4 py-2.5 text-base font-extrabold text-[#166534] transition-colors hover:bg-[#DCFCE7] disabled:opacity-70"
          >
            {isUndoing ? (
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            ) : (
              <RotateCcw className="h-5 w-5" aria-hidden="true" />
            )}
            <span>Batalkan (Undo)</span>
          </button>
        </section>
      ) : null}

      {/* Action Error Alert */}
      {actionError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] p-4 text-sm font-semibold text-[#991B1B]"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      ) : null}

      {/* Today's Medication Schedule & Extra-Large Confirm Button */}
      <section
        aria-labelledby="today-schedule-heading"
        className="flex flex-col gap-4 rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-sm"
      >
        <div className="flex items-center justify-between gap-2">
          <h2
            id="today-schedule-heading"
            className="text-lg font-extrabold text-[#0F172A]"
          >
            Jadwal Obat Hari Ini
          </h2>
          <span className="text-xs font-bold text-[#334155]">
            {todayDate} (WIB)
          </span>
        </div>

        {!dayInfo?.isActiveDay && slotRows.every((row) => row.log === null) ? (
          <div className="rounded-xl bg-[#F8FAFC] p-4 text-base font-medium text-[#334155]">
            {dayInfo?.isCompleted
              ? 'Selamat! Seluruh masa pengobatan terjadwal Anda telah tuntas.'
              : 'Hari ini bukan jadwal minum obat Anda. Tetap istirahat cukup dan jaga pola makan.'}
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {slotRows.map((slot) => {
              const bucketInfo = BUCKET_META[slot.bucket];
              const BucketIcon = bucketInfo.icon;
              const statusInfo = SLOT_STATUS_META[slot.status];

              return (
                <li
                  key={slot.slotTime}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3.5"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#CCFBF1] text-[#0F766E]">
                      <BucketIcon className="h-6 w-6" aria-hidden="true" />
                    </span>
                    <div>
                      <div className="flex items-center gap-1.5 text-lg font-extrabold text-[#0F172A]">
                        <Clock
                          className="h-4 w-4 text-[#0F766E]"
                          aria-hidden="true"
                        />
                        <span>{slot.slotTime}</span>
                      </div>
                      <div className="text-sm font-semibold text-[#334155]">
                        Waktu {bucketInfo.label}
                      </div>
                    </div>
                  </div>

                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${statusInfo.badgeClass}`}
                  >
                    {statusInfo.label}
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        {primaryActionableSlot ? (
          <button
            type="button"
            disabled={isConfirming}
            onClick={() => void handleConfirmRealDose(primaryActionableSlot)}
            className="inline-flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-2xl bg-[#0F766E] px-6 py-4 text-lg font-extrabold text-white shadow-sm transition-colors hover:bg-[#115E59] disabled:opacity-70"
          >
            {isConfirming ? (
              <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            )}
            <span>Saya Sudah Minum Obat</span>
          </button>
        ) : allRealDosesTaken ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#86EFAC] bg-[#DCFCE7] px-4 py-4 text-base font-extrabold text-[#166534]">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            <span>Semua dosis hari ini sudah diminum</span>
          </div>
        ) : null}

        {schedule.doctor_notes ? (
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#0F766E]">
              Catatan Dokter
            </div>
            <p className="mt-1 text-sm font-medium leading-relaxed text-[#0F172A]">
              {schedule.doctor_notes}
            </p>
          </div>
        ) : null}
      </section>

      {/* Puskesmas Referral 1-Tap Actions */}
      <section
        aria-labelledby="referral-heading"
        className="flex flex-col gap-3 rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-sm"
      >
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#CCFBF1] text-[#0F766E]">
            <Building2 className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2
              id="referral-heading"
              className="text-lg font-extrabold text-[#0F172A]"
            >
              Rujukan Puskesmas
            </h2>
            <p className="text-sm font-semibold text-[#334155]">
              {schedule.puskesmas_name || 'Puskesmas Pendamping Anda'}
            </p>
          </div>
        </div>

        {telHref || waHref || mapsHref ? (
          <div className="grid grid-cols-1 gap-2.5">
            {telHref ? (
              <a
                href={telHref}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 py-3 text-base font-bold text-white transition-colors hover:bg-[#115E59]"
              >
                <Phone className="h-5 w-5" aria-hidden="true" />
                <span>Telepon Puskesmas</span>
              </a>
            ) : null}

            {waHref ? (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#15803D] px-4 py-3 text-base font-bold text-white transition-colors hover:bg-[#166534]"
              >
                <MessageCircle className="h-5 w-5" aria-hidden="true" />
                <span>WhatsApp Puskesmas</span>
              </a>
            ) : null}

            {mapsHref ? (
              <a
                href={mapsHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border-2 border-[#0F766E] bg-white px-4 py-3 text-base font-bold text-[#0F766E] transition-colors hover:bg-[#F0FDFA]"
              >
                <MapPin className="h-5 w-5" aria-hidden="true" />
                <span>Buka Peta Puskesmas</span>
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
            ) : null}
          </div>
        ) : (
          <p className="rounded-xl bg-[#F8FAFC] p-3 text-sm font-medium text-[#334155]">
            Kontak Puskesmas belum dilengkapi dokter. Hubungi petugas kesehatan
            terdekat bila Anda membutuhkan bantuan.
          </p>
        )}
      </section>
    </div>
  );
}
