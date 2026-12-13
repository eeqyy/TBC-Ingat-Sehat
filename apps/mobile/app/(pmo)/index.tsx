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
import {
  AlertCircle,
  BellRing,
  Building2,
  CalendarDays,
  Clock,
  HeartHandshake,
  MessageCircle,
  Phone,
  Sparkles,
  Stethoscope,
  UserPlus,
  Users,
} from 'lucide-react-native';
import {
  DEFAULT_TIMEZONE,
  buildSupportiveWhatsAppUrl,
  getTreatmentDayInfo,
  normalizeIndonesianPhone,
  toLocalDateString,
  type MedicationLog,
  type MedicationLogStatus,
  type Profile,
  type TreatmentSchedule,
} from '@ingat-obat/shared';
import { mobileSupabase } from '@/lib/supabase';
import { shouldUseSilentRefresh } from '@/services/dose-confirmation';
import {
  fetchActiveSchedule,
  fetchLinkedPatients,
  fetchPatientTodayLogs,
  formatTimeInZone,
  removeById,
  sanitizeTelHref,
  upsertById,
  type LinkedPatientEntry,
} from '@/services/pmo-data';

const SLOT_STATUS_DISPLAY: Readonly<
  Record<
    MedicationLogStatus,
    { label: string; bg: string; border: string; text: string }
  >
> = {
  pending: {
    label: 'Menunggu',
    bg: '#F8FAFC',
    border: '#CBD5E1',
    text: '#334155',
  },
  reminded_15: {
    label: 'Menunggu (Pengingat 15 Menit)',
    bg: '#FFFBEB',
    border: '#FCD34D',
    text: '#92400E',
  },
  escalated_30: {
    label: 'Perlu Perhatian - Lewat 30 Menit',
    bg: '#FEF3C7',
    border: '#D97706',
    text: '#92400E',
  },
  taken: {
    label: 'Sudah Minum',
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

export default function PmoHomeScreen() {
  const router = useRouter();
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
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoadingPatient, setIsLoadingPatient] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const hasLoadedOnceRef = useRef(false);

  useEffect(() => {
    selectedPatientIdRef.current = selectedPatientId;
  }, [selectedPatientId]);

  const loadSelectedPatientData = useCallback(async (patientId: string) => {
    setIsLoadingPatient(true);
    try {
      const activeSchedule = await fetchActiveSchedule(mobileSupabase, patientId);
      setSchedule(activeSchedule);

      const tz = activeSchedule?.timezone || DEFAULT_TIMEZONE;
      const todayLogs = await fetchPatientTodayLogs(
        mobileSupabase,
        patientId,
        activeSchedule?.id ?? null,
        tz,
      );
      setLogs(todayLogs);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Gagal memuat jadwal dan status pasien.',
      );
    } finally {
      setIsLoadingPatient(false);
    }
  }, []);

  const loadPmoHome = useCallback(
    async (mode: 'initial' | 'refresh' | 'silent' = 'initial') => {
      if (mode === 'refresh') {
        setIsRefreshing(true);
      } else if (mode === 'initial') {
        setIsLoading(true);
      }
      if (mode !== 'silent') {
        setErrorMessage(null);
        setActionError(null);
      }

      try {
        const { data: authData, error: authError } =
          await mobileSupabase.auth.getUser();
        if (authError || !authData.user) {
          throw new Error('Sesi masuk tidak ditemukan. Silakan masuk kembali.');
        }

        const pmoId = authData.user.id;
        const [profileRes, patients] = await Promise.all([
          mobileSupabase.from('profiles').select('*').eq('id', pmoId).single(),
          fetchLinkedPatients(mobileSupabase, pmoId),
        ]);

        if (profileRes.error) {
          throw new Error(profileRes.error.message);
        }

        setPmoProfile(profileRes.data as Profile);
        setLinkedPatients(patients);
        setErrorMessage(null);

        const currentSelected = selectedPatientIdRef.current;
        const stillLinked = Boolean(
          currentSelected &&
            patients.some((item) => item.link.patient_id === currentSelected),
        );
        const resolvedPatientId = stillLinked
          ? currentSelected
          : (patients[0]?.link.patient_id ?? null);

        selectedPatientIdRef.current = resolvedPatientId;
        setSelectedPatientId(resolvedPatientId);

        if (resolvedPatientId) {
          const activeSchedule = await fetchActiveSchedule(
            mobileSupabase,
            resolvedPatientId,
          );
          setSchedule(activeSchedule);

          const tz = activeSchedule?.timezone || DEFAULT_TIMEZONE;
          const todayLogs = await fetchPatientTodayLogs(
            mobileSupabase,
            resolvedPatientId,
            activeSchedule?.id ?? null,
            tz,
          );
          setLogs(todayLogs);
        } else {
          setSchedule(null);
          setLogs([]);
        }
      } catch (err) {
        if (mode !== 'silent' || !hasLoadedOnceRef.current) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : 'Gagal memuat beranda PMO. Silakan coba lagi.',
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
      void loadPmoHome(mode);
    }, [loadPmoHome]),
  );

  // Realtime subscription on pmo_links for this PMO
  useEffect(() => {
    if (!pmoProfile?.id) {
      return;
    }

    let isCancelled = false;
    const channel = mobileSupabase
      .channel(`mobile-pmo-links-${pmoProfile.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'pmo_links',
          filter: `pmo_id=eq.${pmoProfile.id}`,
        },
        () => {
          void fetchLinkedPatients(mobileSupabase, pmoProfile.id)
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
      void mobileSupabase.removeChannel(channel);
    };
  }, [pmoProfile?.id, loadSelectedPatientData]);

  // Realtime subscription on treatment_schedules & medication_logs for the selected patient
  useEffect(() => {
    if (!selectedPatientId) {
      return;
    }

    const activeTz = schedule?.timezone || DEFAULT_TIMEZONE;
    const activeScheduleId = schedule?.id ?? null;

    const channel = mobileSupabase
      .channel(`mobile-pmo-monitor-${selectedPatientId}`)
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
              mobileSupabase,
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
      void mobileSupabase.removeChannel(channel);
    };
  }, [selectedPatientId, schedule?.id, schedule?.timezone]);

  async function handleSelectPatient(patientId: string) {
    if (patientId === selectedPatientId) {
      return;
    }
    selectedPatientIdRef.current = patientId;
    setSelectedPatientId(patientId);
    setActionError(null);
    await loadSelectedPatientData(patientId);
  }

  async function openExternalSafely(url: string) {
    setActionError(null);
    try {
      await Linking.openURL(url);
    } catch {
      setActionError(
        'Tidak dapat membuka aplikasi tujuan di perangkat ini. Periksa apakah aplikasi telepon atau WhatsApp sudah terpasang.',
      );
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
      return SLOT_STATUS_DISPLAY.escalated_30;
    }

    if (demoLog?.status === 'taken') {
      const takenTime = formatTimeInZone(demoLog.taken_at, timeZone);
      return {
        ...SLOT_STATUS_DISPLAY.taken,
        label: takenTime ? `Sudah Minum (${takenTime} WIB)` : 'Sudah Minum',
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
        ...SLOT_STATUS_DISPLAY.taken,
        label: takenTime ? `Sudah Minum (${takenTime} WIB)` : 'Sudah Minum',
      };
    }

    if (slotRows.some((row) => row.status === 'missed')) {
      return SLOT_STATUS_DISPLAY.missed;
    }

    if (slotRows.some((row) => row.status === 'reminded_15')) {
      return SLOT_STATUS_DISPLAY.reminded_15;
    }

    if (demoLog?.status === 'reminded_15') {
      return SLOT_STATUS_DISPLAY.reminded_15;
    }

    if (dayInfo && !dayInfo.isActiveDay && slotRows.every((row) => !row.log)) {
      return {
        label: dayInfo.isCompleted ? 'Program Selesai' : 'Hari Istirahat',
        bg: '#F8FAFC',
        border: '#CBD5E1',
        text: '#334155',
      };
    }

    return SLOT_STATUS_DISPLAY.pending;
  }, [escalatedLogs.length, demoLog, dayInfo, slotRows, timeZone]);

  if (isLoading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#0F766E" />
          <Text style={styles.loadingText}>
            Memuat pantauan pasien PMO...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (errorMessage || !pmoProfile) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <View style={styles.errorCard}>
            <View style={styles.rowGap}>
              <AlertCircle size={24} color="#991B1B" />
              <View style={styles.flex}>
                <Text style={styles.errorTitle}>
                  Tidak Dapat Memuat Beranda PMO
                </Text>
                <Text style={styles.errorBody}>
                  {errorMessage || 'Profil PMO tidak ditemukan.'}
                </Text>
              </View>
            </View>
            <Pressable
              onPress={() => void loadPmoHome('initial')}
              accessibilityRole="button"
              style={styles.retryButton}
            >
              <Text style={styles.retryButtonText}>Coba Lagi</Text>
            </Pressable>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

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
  const puskesmasTel = sanitizeTelHref(schedule?.puskesmas_phone);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void loadPmoHome('refresh')}
            tintColor="#0F766E"
          />
        }
      >
        {/* Welcome Header */}
        <View style={styles.heroCard}>
          <View style={styles.headerRow}>
            <View style={styles.flex}>
              <Text style={styles.heroTag}>PENGAWAS MENELAN OBAT</Text>
              <Text style={styles.heroTitle}>Halo, {pmoProfile.full_name}</Text>
              <Text style={styles.heroSubtitle}>
                Pantau jadwal minum obat pasien secara langsung dan beri
                dukungan hangat setiap hari.
              </Text>
            </View>
            <View style={styles.iconSquareTeal}>
              <HeartHandshake size={22} color="#0F766E" />
            </View>
          </View>

          <View style={styles.heroFooterRow}>
            <Text style={styles.countText}>
              Pasien dipantau: {linkedPatients.length}
            </Text>
            <Pressable
              onPress={() => router.push('/(pmo)/connect' as Href)}
              accessibilityRole="button"
              style={styles.addPatientChip}
            >
              <UserPlus size={16} color="#0F766E" />
              <Text style={styles.addPatientChipText}>Tambah Pasien</Text>
            </Pressable>
          </View>
        </View>

        {actionError ? (
          <View style={styles.alertErrorBox} accessibilityRole="alert">
            <AlertCircle size={20} color="#991B1B" />
            <Text style={styles.alertErrorText}>{actionError}</Text>
          </View>
        ) : null}

        {/* Empty State if no linked patients */}
        {linkedPatients.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.iconSquareTeal}>
              <UserPlus size={24} color="#0F766E" />
            </View>
            <Text style={styles.emptyTitle}>
              Belum Ada Pasien yang Dipantau
            </Text>
            <Text style={styles.emptyBody}>
              Masukkan kode referral 6 karakter atau pindai QR Undangan dari
              halaman Kelola PMO pasien untuk mulai memantau jadwal minum obat.
            </Text>
            <Pressable
              onPress={() => router.push('/(pmo)/connect' as Href)}
              accessibilityRole="button"
              style={styles.primaryTealButton}
            >
              <UserPlus size={20} color="#FFFFFF" />
              <Text style={styles.primaryTealButtonText}>
                Hubungkan dengan Pasien
              </Text>
            </Pressable>
          </View>
        ) : null}

        {/* Multi-Patient Selector */}
        {linkedPatients.length > 1 ? (
          <View style={styles.card}>
            <View style={styles.rowGapSmall}>
              <Users size={18} color="#0F766E" />
              <Text style={styles.selectorLabel}>
                Pilih Pasien yang Dipantau
              </Text>
            </View>
            <View style={styles.selectorList}>
              {linkedPatients.map((entry) => {
                const isSelected =
                  entry.link.patient_id === selectedPatientId;
                const name =
                  entry.patientProfile?.full_name ?? 'Pasien Terhubung';
                const rel = entry.link.relationship_label
                  ? ` (${entry.link.relationship_label})`
                  : '';
                return (
                  <Pressable
                    key={entry.link.id}
                    onPress={() =>
                      void handleSelectPatient(entry.link.patient_id)
                    }
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    style={[
                      styles.selectorPill,
                      isSelected && styles.selectorPillActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.selectorPillText,
                        isSelected && styles.selectorPillTextActive,
                      ]}
                    >
                      {name}
                      {rel}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* Selected Patient Monitoring View */}
        {selectedEntry ? (
          isLoadingPatient ? (
            <View style={styles.loadingCard}>
              <ActivityIndicator size="small" color="#0F766E" />
              <Text style={styles.loadingCardText}>
                Memuat status pengobatan {patientName}...
              </Text>
            </View>
          ) : (
            <>
              {/* Prominent 30-Minute Escalation Banner */}
              {escalatedLogs.length > 0 ? (
                <View style={styles.escalationCard} accessibilityRole="alert">
                  <View style={styles.escalationHeader}>
                    <View style={styles.escalationIconBox}>
                      <BellRing size={22} color="#FFFFFF" />
                    </View>
                    <View style={styles.flex}>
                      <View style={styles.escalationTitleRow}>
                        <Text style={styles.escalationTitle}>
                          Perlu Perhatian (Lewat 30 Menit)
                        </Text>
                        {hasDemoEscalation ? (
                          <View style={styles.demoTag}>
                            <Text style={styles.demoTagText}>
                              Simulasi Demo
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={styles.escalationBody}>
                        {patientName} belum mengonfirmasi jadwal minum obat jam{' '}
                        <Text style={styles.boldText}>{escalatedSlotText}</Text>
                        . Mari sapa dengan hangat dan penuh dukungan agar tetap
                        nyaman minum obat hari ini.
                      </Text>
                    </View>
                  </View>

                  {telHref || (waIdUrl && waSuUrl) ? (
                    <View style={styles.escalationActions}>
                      {telHref ? (
                        <Pressable
                          onPress={() => void openExternalSafely(telHref)}
                          accessibilityRole="button"
                          style={styles.callButton}
                        >
                          <Phone size={20} color="#FFFFFF" />
                          <Text style={styles.callButtonText}>
                            Telepon {patientName}
                          </Text>
                        </Pressable>
                      ) : null}

                      {waIdUrl ? (
                        <Pressable
                          onPress={() => void openExternalSafely(waIdUrl)}
                          accessibilityRole="button"
                          style={styles.whatsappButton}
                        >
                          <MessageCircle size={18} color="#FFFFFF" />
                          <Text style={styles.whatsappButtonText}>
                            WhatsApp (Bahasa Indonesia)
                          </Text>
                        </Pressable>
                      ) : null}

                      {waSuUrl ? (
                        <Pressable
                          onPress={() => void openExternalSafely(waSuUrl)}
                          accessibilityRole="button"
                          style={styles.whatsappButton}
                        >
                          <MessageCircle size={18} color="#FFFFFF" />
                          <Text style={styles.whatsappButtonText}>
                            WhatsApp (Basa Sunda)
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ) : (
                    <View style={styles.noPhoneNotice}>
                      <Text style={styles.noPhoneText}>
                        Nomor telepon pasien belum tersedia. Sapa pasien secara
                        langsung atau ingatkan pasien untuk melengkapi nomor HP.
                      </Text>
                    </View>
                  )}
                </View>
              ) : null}

              {/* Today Summary Card */}
              <View style={styles.card}>
                <View style={styles.patientHeader}>
                  <View style={styles.flex}>
                    <View style={styles.patientNameRow}>
                      <Text style={styles.patientName}>{patientName}</Text>
                      {selectedEntry.link.relationship_label ? (
                        <View style={styles.relationPill}>
                          <Text style={styles.relationPillText}>
                            {selectedEntry.link.relationship_label}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.dateSubtitle}>
                      Status Hari Ini ({todayDate} WIB)
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.overallBadge,
                      {
                        backgroundColor: todayOverallStatus.bg,
                        borderColor: todayOverallStatus.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.overallBadgeText,
                        { color: todayOverallStatus.text },
                      ]}
                    >
                      {todayOverallStatus.label}
                    </Text>
                  </View>
                </View>

                {schedule ? (
                  <>
                    <View style={styles.progressBanner}>
                      <View style={styles.rowGapSmall}>
                        <Sparkles size={18} color="#0F766E" />
                        <Text style={styles.progressHeading}>
                          {progressHeading}
                        </Text>
                      </View>
                      <View style={styles.phaseBadge}>
                        <Text style={styles.phaseBadgeText}>{phaseLabel}</Text>
                      </View>
                    </View>

                    <View style={styles.sectionBlock}>
                      <Text style={styles.sectionHeading}>
                        Jadwal Minum Obat Hari Ini
                      </Text>

                      {!dayInfo?.isActiveDay &&
                      slotRows.every((row) => row.log === null) ? (
                        <View style={styles.neutralNotice}>
                          <Text style={styles.bodyText}>
                            {dayInfo?.isCompleted
                              ? 'Seluruh masa pengobatan terjadwal pasien telah selesai.'
                              : 'Hari ini bukan jadwal minum obat pasien (hari istirahat).'}
                          </Text>
                        </View>
                      ) : (
                        <View style={styles.slotList}>
                          {slotRows.map((slot) => {
                            const meta = SLOT_STATUS_DISPLAY[slot.status];
                            const takenTime =
                              slot.status === 'taken'
                                ? formatTimeInZone(slot.log?.taken_at, timeZone)
                                : null;

                            return (
                              <View key={slot.slotTime} style={styles.slotRow}>
                                <View style={styles.rowGapSmall}>
                                  <Clock size={18} color="#0F766E" />
                                  <Text style={styles.slotTimeText}>
                                    {slot.slotTime} WIB
                                  </Text>
                                </View>
                                <View
                                  style={[
                                    styles.slotBadge,
                                    {
                                      backgroundColor: meta.bg,
                                      borderColor: meta.border,
                                    },
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.slotBadgeText,
                                      { color: meta.text },
                                    ]}
                                  >
                                    {takenTime
                                      ? `${meta.label} (${takenTime})`
                                      : meta.label}
                                  </Text>
                                </View>
                              </View>
                            );
                          })}
                        </View>
                      )}
                    </View>

                    {schedule.doctor_notes ? (
                      <View style={styles.notesBox}>
                        <View style={styles.rowGapSmall}>
                          <Stethoscope size={16} color="#0F766E" />
                          <Text style={styles.notesTag}>CATATAN DOKTER</Text>
                        </View>
                        <Text style={styles.notesText}>
                          {schedule.doctor_notes}
                        </Text>
                      </View>
                    ) : null}

                    {schedule.puskesmas_name ? (
                      <View style={styles.clinicBox}>
                        <View style={styles.rowGapSmall}>
                          <Building2 size={18} color="#0F766E" />
                          <Text style={styles.clinicName}>
                            {schedule.puskesmas_name}
                          </Text>
                        </View>
                        {puskesmasTel && schedule.puskesmas_phone ? (
                          <Pressable
                            onPress={() =>
                              void openExternalSafely(puskesmasTel)
                            }
                            accessibilityRole="button"
                            style={styles.clinicPhoneButton}
                          >
                            <Phone size={15} color="#0F766E" />
                            <Text style={styles.clinicPhoneText}>
                              {schedule.puskesmas_phone}
                            </Text>
                          </Pressable>
                        ) : null}
                      </View>
                    ) : null}

                    <Pressable
                      onPress={() => router.push('/(pmo)/calendar' as Href)}
                      accessibilityRole="button"
                      style={styles.outlineTealButton}
                    >
                      <CalendarDays size={18} color="#0F766E" />
                      <Text style={styles.outlineTealButtonText}>
                        Lihat Kalender Kepatuhan 180 Hari
                      </Text>
                    </Pressable>
                  </>
                ) : (
                  <View style={styles.neutralNotice}>
                    <View style={styles.rowGapSmall}>
                      <Stethoscope size={20} color="#0F766E" />
                      <Text style={styles.emptyScheduleTitle}>
                        Jadwal Belum Diatur Dokter
                      </Text>
                    </View>
                    <Text style={styles.bodyText}>
                      Pasien sudah terhubung. Jadwal minum obat akan muncul
                      otomatis setelah dokter menetapkannya.
                    </Text>
                  </View>
                )}
              </View>
            </>
          )
        ) : null}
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
    gap: 12,
  },
  loadingText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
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
  },
  retryButton: {
    minHeight: 50,
    borderRadius: 14,
    backgroundColor: '#B45309',
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  heroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#99F6E4',
    padding: 18,
    gap: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  rowGap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowGapSmall: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  heroTag: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F766E',
    letterSpacing: 0.4,
  },
  heroTitle: {
    marginTop: 2,
    fontSize: 22,
    fontWeight: '800',
    color: '#0F172A',
  },
  heroSubtitle: {
    marginTop: 4,
    fontSize: 14,
    color: '#334155',
    lineHeight: 20,
  },
  iconSquareTeal: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#CCFBF1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingTop: 12,
  },
  countText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  addPatientChip: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#0F766E',
    backgroundColor: '#F0FDFA',
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  addPatientChipText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F766E',
  },
  alertErrorBox: {
    backgroundColor: '#FEE2E2',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  alertErrorText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#991B1B',
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: 20,
    alignItems: 'flex-start',
    gap: 12,
  },
  emptyTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0F172A',
  },
  emptyBody: {
    fontSize: 15,
    color: '#334155',
    lineHeight: 22,
  },
  primaryTealButton: {
    minHeight: 52,
    width: '100%',
    borderRadius: 14,
    backgroundColor: '#0F766E',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  primaryTealButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: 18,
    gap: 14,
  },
  selectorLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  selectorList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  selectorPill: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  selectorPillActive: {
    borderColor: '#0F766E',
    backgroundColor: '#0F766E',
  },
  selectorPillText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  selectorPillTextActive: {
    color: '#FFFFFF',
  },
  loadingCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loadingCardText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  escalationCard: {
    backgroundColor: '#FFFBEB',
    borderRadius: 22,
    borderWidth: 2,
    borderColor: '#D97706',
    padding: 18,
    gap: 14,
  },
  escalationHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  escalationIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#B45309',
    alignItems: 'center',
    justifyContent: 'center',
  },
  escalationTitleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  escalationTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#92400E',
  },
  demoTag: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#D97706',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  demoTagText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#92400E',
  },
  escalationBody: {
    marginTop: 4,
    fontSize: 14,
    color: '#0F172A',
    lineHeight: 21,
  },
  boldText: {
    fontWeight: '800',
    color: '#0F172A',
  },
  escalationActions: {
    gap: 10,
  },
  callButton: {
    minHeight: 52,
    borderRadius: 14,
    backgroundColor: '#B45309',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  callButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  whatsappButton: {
    minHeight: 50,
    borderRadius: 14,
    backgroundColor: '#92400E',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  whatsappButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  noPhoneNotice: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FCD34D',
    padding: 12,
  },
  noPhoneText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#92400E',
    lineHeight: 19,
  },
  patientHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  patientNameRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  patientName: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
  },
  relationPill: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#99F6E4',
    backgroundColor: '#F0FDFA',
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  relationPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F766E',
  },
  dateSubtitle: {
    marginTop: 4,
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  overallBadge: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  overallBadgeText: {
    fontSize: 12,
    fontWeight: '800',
  },
  progressBanner: {
    borderRadius: 14,
    backgroundColor: '#F0FDFA',
    padding: 14,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  progressHeading: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  phaseBadge: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#99F6E4',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  phaseBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F766E',
  },
  sectionBlock: {
    gap: 8,
  },
  sectionHeading: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  slotList: {
    gap: 10,
  },
  slotRow: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  slotTimeText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  slotBadge: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  slotBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  neutralNotice: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    padding: 14,
    gap: 6,
  },
  emptyScheduleTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  bodyText: {
    fontSize: 14,
    color: '#334155',
    lineHeight: 21,
  },
  notesBox: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    padding: 14,
    gap: 6,
  },
  notesTag: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F766E',
    letterSpacing: 0.4,
  },
  notesText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#0F172A',
    lineHeight: 20,
  },
  clinicBox: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    padding: 14,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  clinicName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  clinicPhoneButton: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  clinicPhoneText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F766E',
    textDecorationLine: 'underline',
  },
  outlineTealButton: {
    minHeight: 50,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#0F766E',
    backgroundColor: '#F0FDFA',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  outlineTealButtonText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F766E',
  },
});
