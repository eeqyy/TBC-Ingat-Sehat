import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { type Href, useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import QRCode from 'react-native-qrcode-svg';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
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
} from 'lucide-react-native';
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
import { LungMascotNative } from '@/components/LungMascotNative';
import { mobileSupabase } from '@/lib/supabase';
import { playNativeCue, stopNativeAudio } from '@/services/audio';
import {
  confirmDoseWithFeedback,
  shouldUseSilentRefresh,
} from '@/services/dose-confirmation';
import {
  registerNotificationTapListener,
  syncScheduleNotifications,
} from '@/services/notifications';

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
  Record<
    MedicationLogStatus,
    { label: string; bg: string; border: string; text: string }
  >
> = {
  pending: {
    label: 'Menunggu Diminum',
    bg: '#F8FAFC',
    border: '#CBD5E1',
    text: '#334155',
  },
  reminded_15: {
    label: 'Pengingat Lembut (15 Mnt)',
    bg: '#FFFBEB',
    border: '#FCD34D',
    text: '#92400E',
  },
  escalated_30: {
    label: 'Segera Diminum (30+ Mnt)',
    bg: '#FEF3C7',
    border: '#F59E0B',
    text: '#92400E',
  },
  taken: {
    label: 'Sudah Diminum',
    bg: '#DCFCE7',
    border: '#86EFAC',
    text: '#166534',
  },
  missed: {
    label: 'Terlewat',
    bg: '#FEE2E2',
    border: '#FCA5A5',
    text: '#991B1B',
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
  patientId: string,
  scheduleId: string,
  timeZone: string,
): Promise<MedicationLog[]> {
  const todayDate = toLocalDateString(new Date(), timeZone);
  const { data, error } = await mobileSupabase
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

export default function PatientHomeScreen() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [schedule, setSchedule] = useState<TreatmentSchedule | null>(null);
  const [logs, setLogs] = useState<MedicationLog[]>([]);
  const [language, setLanguage] = useState<AudioLanguage>('id');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isConfirming, setIsConfirming] = useState(false);
  const [isUndoing, setIsUndoing] = useState(false);
  const [undoState, setUndoState] = useState<UndoState | null>(null);
  const [undoSecondsLeft, setUndoSecondsLeft] = useState(0);
  const [notificationWaveUntil, setNotificationWaveUntil] = useState<number>(0);

  const languageRef = useRef<AudioLanguage>('id');
  const hasLoadedOnceRef = useRef(false);
  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  const loadPatientData = useCallback(
    async (mode: 'initial' | 'refresh' | 'silent' = 'initial') => {
      if (mode === 'refresh') {
        setIsRefreshing(true);
      } else if (mode === 'initial') {
        setIsLoading(true);
      }
      if (mode !== 'silent') {
        setErrorMessage(null);
      }

      try {
        const { data: authData, error: authError } =
          await mobileSupabase.auth.getUser();
        if (authError || !authData.user) {
          throw new Error('Sesi masuk tidak ditemukan. Silakan masuk kembali.');
        }

        const userId = authData.user.id;
        const [profileRes, scheduleRes] = await Promise.all([
          mobileSupabase.from('profiles').select('*').eq('id', userId).single(),
          mobileSupabase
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
        const loadedSchedule =
          (scheduleRes.data as TreatmentSchedule | null) ?? null;

        setProfile(loadedProfile);
        setLanguage(loadedProfile.preferred_language === 'su' ? 'su' : 'id');
        setSchedule(loadedSchedule);
        setErrorMessage(null);

        void syncScheduleNotifications(loadedSchedule);

        if (loadedSchedule) {
          const tz = loadedSchedule.timezone || DEFAULT_TIMEZONE;
          const todayLogs = await fetchTodayLogs(
            userId,
            loadedSchedule.id,
            tz,
          );
          setLogs(todayLogs);
        } else {
          setLogs([]);
        }
      } catch (err) {
        if (mode !== 'silent' || !hasLoadedOnceRef.current) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : 'Gagal memuat jadwal pengobatan Anda. Silakan coba lagi.',
          );
        }
      } finally {
        hasLoadedOnceRef.current = true;
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [],
  );

  useFocusEffect(
    useCallback(() => {
      const mode = shouldUseSilentRefresh(hasLoadedOnceRef.current)
        ? 'silent'
        : 'initial';
      void loadPatientData(mode);
    }, [loadPatientData]),
  );

  useEffect(() => {
    const removeTapListener = registerNotificationTapListener(() => {
      setNotificationWaveUntil(Date.now() + 8000);
      const lang = languageRef.current;
      void playNativeCue(
        lang === 'su' ? 'vo_remind_su' : 'vo_remind_id',
        lang,
      );
    });

    return () => {
      removeTapListener();
      stopNativeAudio();
    };
  }, []);

  useEffect(() => {
    if (!notificationWaveUntil) {
      return;
    }
    const remaining = notificationWaveUntil - Date.now();
    if (remaining <= 0) {
      setNotificationWaveUntil(0);
      return;
    }
    const timer = setTimeout(() => {
      setNotificationWaveUntil(0);
    }, remaining);
    return () => clearTimeout(timer);
  }, [notificationWaveUntil]);

  useEffect(() => {
    if (!profile?.id) {
      return;
    }

    const activeTz = schedule?.timezone || DEFAULT_TIMEZONE;
    const activeScheduleId = schedule?.id ?? null;

    const channel = mobileSupabase
      .channel(`mobile-patient-home-${profile.id}`)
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
            setSchedule((prev) => {
              const next = prev && prev.id === deletedId ? null : prev;
              if (next === null) {
                void syncScheduleNotifications(null);
              }
              return next;
            });
            return;
          }

          const nextSchedule = payload.new as TreatmentSchedule | null;
          if (!nextSchedule) {
            return;
          }

          if (nextSchedule.is_active) {
            setSchedule(nextSchedule);
            void syncScheduleNotifications(nextSchedule);
            const nextTz = nextSchedule.timezone || DEFAULT_TIMEZONE;
            void fetchTodayLogs(profile.id, nextSchedule.id, nextTz)
              .then((todayLogs) => setLogs(todayLogs))
              .catch(() => {});
          } else {
            setSchedule((prev) =>
              prev && prev.id === nextSchedule.id ? null : prev,
            );
            void syncScheduleNotifications(null);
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
      void mobileSupabase.removeChannel(channel);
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
    if (notificationWaveUntil > Date.now()) {
      return 'remind_wave';
    }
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
  }, [
    notificationWaveUntil,
    undoState,
    demoLog,
    primaryActionableSlot,
    allRealDosesTaken,
  ]);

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
    void playNativeCue(cueKey, nextLang);

    if (profile) {
      try {
        await mobileSupabase
          .from('profiles')
          .update({ preferred_language: nextLang })
          .eq('id', profile.id);
      } catch {
        // Keep local preference active even if network is offline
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
    void playNativeCue(cueKey, language);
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
    setNotificationWaveUntil(0);

    try {
      const confirmed = await confirmDoseWithFeedback({
        confirm: () =>
          slot.log
            ? confirmMedicationLog(mobileSupabase, { logId: slot.log.id })
            : confirmMedicationLog(mobileSupabase, {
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
              }),
        language,
        playPraise: (cueKey, lang) => {
          void playNativeCue(cueKey, lang);
        },
      });

      setLogs((prev) => upsertById(prev, confirmed));
      setUndoState({
        log: confirmed,
        expiresAt: Date.now() + UNDO_WINDOW_MS,
      });
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Gagal mencatat konfirmasi obat. Silakan coba lagi.',
      );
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
    setNotificationWaveUntil(0);

    try {
      const confirmed = await confirmDoseWithFeedback({
        confirm: () =>
          confirmMedicationLog(mobileSupabase, {
            logId: demoLog.id,
          }),
        language,
        playPraise: (cueKey, lang) => {
          void playNativeCue(cueKey, lang);
        },
      });
      setLogs((prev) => upsertById(prev, confirmed));
      setUndoState({
        log: confirmed,
        expiresAt: Date.now() + UNDO_WINDOW_MS,
      });
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Gagal mengonfirmasi simulasi demo.',
      );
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
      const reverted = await undoMedicationLog(
        mobileSupabase,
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
      setActionError(
        err instanceof Error
          ? err.message
          : 'Gagal membatalkan konfirmasi. Silakan muat ulang halaman.',
      );
    } finally {
      setIsUndoing(false);
    }
  }

  async function openExternalSafely(url: string) {
    setActionError(null);
    try {
      await Linking.openURL(url);
    } catch {
      setActionError(
        'Tidak dapat membuka aplikasi tujuan di perangkat ini.',
      );
    }
  }

  if (isLoading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#0F766E" />
          <Text style={styles.loadingTitle}>
            Memuat jadwal minum obat Anda...
          </Text>
          <Text style={styles.loadingSubtitle}>
            Mohon tunggu sebentar, data sedang disiapkan.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (errorMessage || !profile) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <View style={styles.errorCard}>
            <View style={styles.rowGap}>
              <AlertCircle size={24} color="#991B1B" />
              <View style={styles.flex}>
                <Text style={styles.errorTitle}>
                  Tidak Dapat Memuat Beranda
                </Text>
                <Text style={styles.errorBody}>
                  {errorMessage || 'Profil pasien tidak ditemukan.'}
                </Text>
              </View>
            </View>
            <View style={styles.buttonRow}>
              <Pressable
                onPress={() => void loadPatientData('initial')}
                accessibilityRole="button"
                style={styles.retryButton}
              >
                <Text style={styles.retryButtonText}>Coba Lagi</Text>
              </Pressable>
              <Pressable
                onPress={() => router.replace('/(auth)/login' as Href)}
                accessibilityRole="button"
                style={styles.outlineButton}
              >
                <Text style={styles.outlineButtonText}>Masuk Ulang</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (!schedule) {
    const patientQrPayload = profile.patient_code
      ? formatQrPayload('patient', profile.patient_code)
      : null;

    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => void loadPatientData('refresh')}
              tintColor="#0F766E"
            />
          }
        >
          <View style={styles.heroTealCard}>
            <Text style={styles.greetingLabel}>{greetingText}</Text>
            <Text style={styles.patientName}>{profile.full_name}</Text>
            <View style={styles.mascotBox}>
              <LungMascotNative state="idle" size={148} />
            </View>
            <Text style={styles.mascotCaption}>
              {language === 'su'
                ? MASCOT_STATES.idle.captionSu
                : MASCOT_STATES.idle.captionId}
            </Text>
          </View>

          <View style={styles.waitingCard}>
            <View style={styles.rowGap}>
              <View style={styles.iconSquareTeal}>
                <Stethoscope size={24} color="#0F766E" />
              </View>
              <View style={styles.flex}>
                <Text style={styles.sectionTitle}>
                  Menunggu Jadwal dari Dokter
                </Text>
                <Text style={styles.bodyText}>
                  Tunjukkan ID ini ke Dokter atau petugas Puskesmas agar jadwal
                  obat Anda segera diatur.
                </Text>
              </View>
            </View>

            <View style={styles.idBox}>
              <View style={styles.idItemDivider}>
                <Text style={styles.idLabel}>
                  NOMOR INDUK KEPENDUDUKAN (NIK)
                </Text>
                <Text style={styles.nikValue}>
                  {profile.nik || 'Belum tercatat'}
                </Text>
              </View>
              <View>
                <Text style={styles.idLabel}>KODE ID PASIEN</Text>
                <Text style={styles.patientCodeValue}>
                  {profile.patient_code || 'Menunggu kode'}
                </Text>
              </View>
            </View>

            {patientQrPayload ? (
              <View style={styles.qrBox}>
                <View style={styles.qrFrame}>
                  <QRCode
                    value={patientQrPayload}
                    size={180}
                    color="#0F172A"
                    backgroundColor="#FFFFFF"
                  />
                </View>
                <Text style={styles.qrLabel}>
                  Kartu Pasien {profile.full_name}
                </Text>
                <Text style={styles.qrSublabel}>
                  Dokter atau petugas Puskesmas dapat memindai kode QR ini.
                </Text>
              </View>
            ) : null}
          </View>
        </ScrollView>
      </SafeAreaView>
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
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void loadPatientData('refresh')}
            tintColor="#0F766E"
          />
        }
      >
        {/* Hero Card: Greeting, Progress, Mascot, Encouragement, Language Audio */}
        <View style={styles.card}>
          <View style={styles.headerRow}>
            <View style={styles.flex}>
              <Text style={styles.greetingLabel}>{greetingText}</Text>
              <Text style={styles.patientName}>{profile.full_name}</Text>
            </View>
            <View style={styles.phaseBadge}>
              <Text style={styles.phaseBadgeText}>{phaseLabel}</Text>
            </View>
          </View>

          <View style={styles.progressBarBox}>
            <Text style={styles.progressHeading}>{progressHeading}</Text>
            <Sparkles size={20} color="#0F766E" />
          </View>

          <View style={styles.mascotBox}>
            <LungMascotNative state={mascotState} size={156} />
            <Text style={styles.mascotCaption}>{mascotCaption}</Text>
            <View style={styles.encouragementBox}>
              <Text style={styles.encouragementText}>{encouragement}</Text>
            </View>
          </View>

          <View style={styles.audioControlsSection}>
            <View style={styles.languageRow}>
              <Text style={styles.languageLabel}>Bahasa Suara</Text>
              <View style={styles.languageToggleGroup}>
                <Pressable
                  onPress={() => void handleLanguageToggle('id')}
                  accessibilityRole="button"
                  accessibilityState={{ selected: language === 'id' }}
                  style={[
                    styles.languageOption,
                    language === 'id' && styles.languageOptionActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.languageOptionText,
                      language === 'id' && styles.languageOptionTextActive,
                    ]}
                  >
                    ID
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => void handleLanguageToggle('su')}
                  accessibilityRole="button"
                  accessibilityState={{ selected: language === 'su' }}
                  style={[
                    styles.languageOption,
                    language === 'su' && styles.languageOptionActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.languageOptionText,
                      language === 'su' && styles.languageOptionTextActive,
                    ]}
                  >
                    Sunda
                  </Text>
                </Pressable>
              </View>
            </View>

            <Pressable
              onPress={handleManualAudioPlay}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.audioTestButton,
                pressed && styles.audioTestButtonPressed,
              ]}
            >
              <Volume2 size={22} color="#0F766E" />
              <Text style={styles.audioTestButtonText}>
                Putar Suara Penyemangat
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Live Demo Escalation Card */}
        {demoLog ? (
          <View style={styles.demoCard}>
            <View style={styles.headerRow}>
              <Text style={styles.demoHeading}>Mode Simulasi Demo Aktif</Text>
              <View style={styles.demoBadge}>
                <Text style={styles.demoBadgeText}>
                  {SLOT_STATUS_META[demoLog.status].label}
                </Text>
              </View>
            </View>
            {demoLog.status !== 'taken' ? (
              <Pressable
                onPress={() => void handleConfirmDemoDose()}
                disabled={isConfirming}
                accessibilityRole="button"
                style={[
                  styles.demoConfirmButton,
                  isConfirming && styles.disabledButton,
                ]}
              >
                <CheckCircle2 size={20} color="#FFFFFF" />
                <Text style={styles.demoConfirmButtonText}>
                  Konfirmasi Simulasi Demo
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {/* 10-Second Undo Banner */}
        {undoState ? (
          <View style={styles.undoCard} accessibilityLiveRegion="polite">
            <View style={styles.rowGap}>
              <CheckCircle2 size={24} color="#15803D" />
              <View style={styles.flex}>
                <Text style={styles.undoTitle}>
                  Obat Jam {undoState.log.scheduled_time} Sudah Dicatat!
                </Text>
                <Text style={styles.undoSubtitle}>
                  Salah pencet? Anda masih bisa membatalkan dalam{' '}
                  {undoSecondsLeft} detik.
                </Text>
              </View>
            </View>

            <Pressable
              onPress={() => void handleUndoConfirmation()}
              disabled={isUndoing}
              accessibilityRole="button"
              style={[
                styles.undoButton,
                isUndoing && styles.disabledButton,
              ]}
            >
              {isUndoing ? (
                <ActivityIndicator size="small" color="#166534" />
              ) : (
                <RotateCcw size={20} color="#166534" />
              )}
              <Text style={styles.undoButtonText}>Batalkan (Undo)</Text>
            </Pressable>
          </View>
        ) : null}

        {/* Action Error */}
        {actionError ? (
          <View style={styles.actionErrorBox} accessibilityRole="alert">
            <AlertCircle size={20} color="#991B1B" />
            <Text style={styles.actionErrorText}>{actionError}</Text>
          </View>
        ) : null}

        {/* Today's Schedule & Extra-Large Elderly Confirm Button */}
        <View style={styles.card}>
          <View style={styles.headerRow}>
            <Text style={styles.sectionTitle}>Jadwal Obat Hari Ini</Text>
            <Text style={styles.dateBadge}>{todayDate} (WIB)</Text>
          </View>

          {!dayInfo?.isActiveDay && slotRows.every((row) => row.log === null) ? (
            <View style={styles.restDayBox}>
              <Text style={styles.bodyText}>
                {dayInfo?.isCompleted
                  ? 'Selamat! Seluruh masa pengobatan terjadwal Anda telah tuntas.'
                  : 'Hari ini bukan jadwal minum obat Anda. Tetap istirahat cukup dan jaga pola makan.'}
              </Text>
            </View>
          ) : (
            <View style={styles.slotList}>
              {slotRows.map((slot) => {
                const bucketInfo = BUCKET_META[slot.bucket];
                const BucketIcon = bucketInfo.icon;
                const statusInfo = SLOT_STATUS_META[slot.status];

                return (
                  <View key={slot.slotTime} style={styles.slotCard}>
                    <View style={styles.slotLeft}>
                      <View style={styles.iconSquareTeal}>
                        <BucketIcon size={24} color="#0F766E" />
                      </View>
                      <View>
                        <View style={styles.slotTimeRow}>
                          <Clock size={16} color="#0F766E" />
                          <Text style={styles.slotTimeText}>
                            {slot.slotTime}
                          </Text>
                        </View>
                        <Text style={styles.slotBucketText}>
                          Waktu {bucketInfo.label}
                        </Text>
                      </View>
                    </View>

                    <View
                      style={[
                        styles.statusPill,
                        {
                          backgroundColor: statusInfo.bg,
                          borderColor: statusInfo.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusPillText,
                          { color: statusInfo.text },
                        ]}
                      >
                        {statusInfo.label}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {primaryActionableSlot ? (
            <Pressable
              onPress={() => void handleConfirmRealDose(primaryActionableSlot)}
              disabled={isConfirming}
              accessibilityRole="button"
              accessibilityLabel="Saya Sudah Minum Obat"
              style={({ pressed }) => [
                styles.confirmPrimaryButton,
                pressed && styles.confirmPrimaryButtonPressed,
                isConfirming && styles.disabledButton,
              ]}
            >
              {isConfirming ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <CheckCircle2 size={26} color="#FFFFFF" />
              )}
              <Text style={styles.confirmPrimaryButtonText}>
                Saya Sudah Minum Obat
              </Text>
            </Pressable>
          ) : allRealDosesTaken ? (
            <View style={styles.allDoneBanner}>
              <CheckCircle2 size={24} color="#166534" />
              <Text style={styles.allDoneText}>
                Semua dosis hari ini sudah diminum
              </Text>
            </View>
          ) : null}

          {schedule.doctor_notes ? (
            <View style={styles.notesBox}>
              <Text style={styles.notesLabel}>CATATAN DOKTER</Text>
              <Text style={styles.notesText}>{schedule.doctor_notes}</Text>
            </View>
          ) : null}
        </View>

        {/* Puskesmas Referral 1-Tap Shortcuts */}
        <View style={styles.card}>
          <View style={styles.rowGap}>
            <View style={styles.iconSquareTeal}>
              <Building2 size={22} color="#0F766E" />
            </View>
            <View style={styles.flex}>
              <Text style={styles.sectionTitle}>Rujukan Puskesmas</Text>
              <Text style={styles.bodyText}>
                {schedule.puskesmas_name || 'Puskesmas Pendamping Anda'}
              </Text>
            </View>
          </View>

          {telHref || waHref || mapsHref ? (
            <View style={styles.referralButtons}>
              {telHref ? (
                <Pressable
                  onPress={() => void openExternalSafely(telHref)}
                  accessibilityRole="button"
                  style={styles.referralCallButton}
                >
                  <Phone size={20} color="#FFFFFF" />
                  <Text style={styles.referralButtonTextWhite}>
                    Telepon Puskesmas
                  </Text>
                </Pressable>
              ) : null}

              {waHref ? (
                <Pressable
                  onPress={() => void openExternalSafely(waHref)}
                  accessibilityRole="button"
                  style={styles.referralWaButton}
                >
                  <MessageCircle size={20} color="#FFFFFF" />
                  <Text style={styles.referralButtonTextWhite}>
                    WhatsApp Puskesmas
                  </Text>
                </Pressable>
              ) : null}

              {mapsHref ? (
                <Pressable
                  onPress={() => void openExternalSafely(mapsHref)}
                  accessibilityRole="button"
                  style={styles.referralMapsButton}
                >
                  <MapPin size={20} color="#0F766E" />
                  <Text style={styles.referralButtonTextTeal}>
                    Buka Peta Puskesmas
                  </Text>
                  <ExternalLink size={16} color="#0F766E" />
                </Pressable>
              ) : null}
            </View>
          ) : (
            <View style={styles.restDayBox}>
              <Text style={styles.bodyText}>
                Kontak Puskesmas belum dilengkapi dokter. Hubungi petugas
                kesehatan terdekat bila Anda membutuhkan bantuan.
              </Text>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 16,
    paddingBottom: 28,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 10,
  },
  loadingTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  loadingSubtitle: {
    fontSize: 15,
    color: '#334155',
    textAlign: 'center',
  },
  errorCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#FCA5A5',
    padding: 18,
    gap: 14,
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  errorBody: {
    marginTop: 4,
    fontSize: 15,
    color: '#334155',
    lineHeight: 22,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 10,
  },
  retryButton: {
    flex: 1,
    minHeight: 50,
    borderRadius: 14,
    backgroundColor: '#B45309',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  outlineButton: {
    minHeight: 50,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  outlineButtonText: {
    color: '#0F172A',
    fontSize: 15,
    fontWeight: '700',
  },
  heroTealCard: {
    backgroundColor: '#F0FDFA',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#99F6E4',
    padding: 18,
    gap: 6,
  },
  waitingCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 2,
    borderColor: '#0F766E',
    padding: 18,
    gap: 14,
  },
  idBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 14,
    gap: 12,
  },
  idItemDivider: {
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    paddingBottom: 10,
  },
  idLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#334155',
    letterSpacing: 0.4,
  },
  nikValue: {
    marginTop: 4,
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
  },
  patientCodeValue: {
    marginTop: 4,
    fontSize: 24,
    fontWeight: '800',
    color: '#0F766E',
    letterSpacing: 1,
  },
  qrBox: {
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    gap: 8,
  },
  qrFrame: {
    padding: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  qrLabel: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  qrSublabel: {
    fontSize: 14,
    color: '#334155',
    textAlign: 'center',
    lineHeight: 20,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: 18,
    gap: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  rowGap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  greetingLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F766E',
  },
  patientName: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0F172A',
  },
  phaseBadge: {
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  phaseBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F766E',
  },
  progressBarBox: {
    backgroundColor: '#F0FDFA',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  progressHeading: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  mascotBox: {
    alignItems: 'center',
    gap: 8,
  },
  mascotCaption: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
    lineHeight: 22,
  },
  encouragementBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 14,
    width: '100%',
  },
  encouragementText: {
    fontSize: 15,
    fontWeight: '500',
    color: '#334155',
    textAlign: 'center',
    lineHeight: 22,
  },
  audioControlsSection: {
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingTop: 14,
    gap: 12,
  },
  languageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  languageLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: '#334155',
  },
  languageToggleGroup: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: 4,
    gap: 4,
  },
  languageOption: {
    minHeight: 44,
    minWidth: 68,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  languageOptionActive: {
    backgroundColor: '#0F766E',
  },
  languageOptionText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#334155',
  },
  languageOptionTextActive: {
    color: '#FFFFFF',
  },
  audioTestButton: {
    minHeight: 50,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#0F766E',
    backgroundColor: '#F0FDFA',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 16,
  },
  audioTestButtonPressed: {
    backgroundColor: '#CCFBF1',
  },
  audioTestButtonText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F766E',
  },
  demoCard: {
    backgroundColor: '#FFFBEB',
    borderRadius: 20,
    borderWidth: 2,
    borderColor: '#D97706',
    padding: 16,
    gap: 12,
  },
  demoHeading: {
    fontSize: 15,
    fontWeight: '800',
    color: '#92400E',
  },
  demoBadge: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#F59E0B',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  demoBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#92400E',
  },
  demoConfirmButton: {
    minHeight: 52,
    borderRadius: 14,
    backgroundColor: '#B45309',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  demoConfirmButtonText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  undoCard: {
    backgroundColor: '#F0FDF4',
    borderRadius: 20,
    borderWidth: 2,
    borderColor: '#15803D',
    padding: 16,
    gap: 12,
  },
  undoTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#14532D',
  },
  undoSubtitle: {
    marginTop: 2,
    fontSize: 14,
    fontWeight: '600',
    color: '#166534',
  },
  undoButton: {
    minHeight: 50,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#15803D',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  undoButtonText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#166534',
  },
  actionErrorBox: {
    backgroundColor: '#FEE2E2',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  actionErrorText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#991B1B',
  },
  sectionTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0F172A',
  },
  bodyText: {
    fontSize: 15,
    color: '#334155',
    lineHeight: 22,
  },
  dateBadge: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  restDayBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 14,
  },
  slotList: {
    gap: 10,
  },
  slotCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  slotLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconSquareTeal: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#CCFBF1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  slotTimeText: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  slotBucketText: {
    marginTop: 2,
    fontSize: 14,
    fontWeight: '600',
    color: '#334155',
  },
  statusPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    maxWidth: '46%',
  },
  statusPillText: {
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
  },
  confirmPrimaryButton: {
    minHeight: 64,
    borderRadius: 18,
    backgroundColor: '#0F766E',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  confirmPrimaryButtonPressed: {
    backgroundColor: '#115E59',
  },
  confirmPrimaryButtonText: {
    fontSize: 19,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  disabledButton: {
    opacity: 0.7,
  },
  allDoneBanner: {
    minHeight: 58,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#86EFAC',
    backgroundColor: '#DCFCE7',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 16,
  },
  allDoneText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#166534',
  },
  notesBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 4,
  },
  notesLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F766E',
    letterSpacing: 0.4,
  },
  notesText: {
    fontSize: 15,
    color: '#0F172A',
    lineHeight: 22,
  },
  referralButtons: {
    gap: 10,
  },
  referralCallButton: {
    minHeight: 50,
    borderRadius: 14,
    backgroundColor: '#0F766E',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  referralWaButton: {
    minHeight: 50,
    borderRadius: 14,
    backgroundColor: '#15803D',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  referralMapsButton: {
    minHeight: 50,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#0F766E',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  referralButtonTextWhite: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  referralButtonTextTeal: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F766E',
  },
});
