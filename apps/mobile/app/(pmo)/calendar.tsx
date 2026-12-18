import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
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
  Award,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Lock,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react-native';
import {
  DEFAULT_TIMEZONE,
  WEEKLY_BADGES,
  addDaysToDateString,
  calculateAdherenceSummary,
  toLocalDateString,
  type AdherenceDayStatus,
  type MedicationLog,
  type TreatmentSchedule,
} from '@ingat-obat/shared';
import { mobileSupabase } from '@/lib/supabase';
import { shouldUseSilentRefresh } from '@/services/dose-confirmation';
import {
  fetchActiveSchedule,
  fetchLinkedPatients,
  fetchPatientNonDemoLogs,
  type LinkedPatientEntry,
} from '@/services/pmo-data';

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
    { label: string; bg: string; border: string; text: string; dot: string }
  >
> = {
  full: {
    label: 'Patuh Penuh',
    bg: '#DCFCE7',
    border: '#86EFAC',
    text: '#15803D',
    dot: '#15803D',
  },
  partial: {
    label: 'Sebagian',
    bg: '#F0FDFA',
    border: '#5EEAD4',
    text: '#0F766E',
    dot: '#0F766E',
  },
  escalated: {
    label: 'Lewat 30 mnt',
    bg: '#FEF3C7',
    border: '#D97706',
    text: '#92400E',
    dot: '#B45309',
  },
  missed: {
    label: 'Terlewat',
    bg: '#FEE2E2',
    border: '#FCA5A5',
    text: '#991B1B',
    dot: '#B91C1C',
  },
  pending: {
    label: 'Menunggu',
    bg: '#F8FAFC',
    border: '#CBD5E1',
    text: '#334155',
    dot: '#475569',
  },
  rest: {
    label: 'Istirahat',
    bg: '#F1F5F9',
    border: '#E2E8F0',
    text: '#475569',
    dot: '#94A3B8',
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

function shiftYearMonth(
  current: { year: number; month: number },
  delta: number,
): { year: number; month: number } {
  const totalMonths = current.year * 12 + (current.month - 1) + delta;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = (totalMonths % 12) + 1;
  return { year: nextYear, month: nextMonth };
}

export default function PmoCalendarScreen() {
  const router = useRouter();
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

  const todayFallback = toLocalDateString(new Date(), DEFAULT_TIMEZONE);
  const [displayMonth, setDisplayMonth] = useState<{
    year: number;
    month: number;
  }>(() => parseYearMonth(todayFallback));

  const hasLoadedOnceRef = useRef(false);

  useEffect(() => {
    selectedPatientIdRef.current = selectedPatientId;
  }, [selectedPatientId]);

  const loadPatientCalendar = useCallback(async (patientId: string) => {
    setIsLoadingPatient(true);
    try {
      const activeSchedule = await fetchActiveSchedule(mobileSupabase, patientId);
      setSchedule(activeSchedule);

      const tz = activeSchedule?.timezone || DEFAULT_TIMEZONE;
      const todayLocal = toLocalDateString(new Date(), tz);
      setDisplayMonth(resolveInitialMonth(activeSchedule, todayLocal));

      if (activeSchedule) {
        const fetchedLogs = await fetchPatientNonDemoLogs(
          mobileSupabase,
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

  const loadCalendarScreen = useCallback(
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

        const patients = await fetchLinkedPatients(
          mobileSupabase,
          authData.user.id,
        );
        setLinkedPatients(patients);
        setErrorMessage(null);

        const currentSelected = selectedPatientIdRef.current;
        const stillLinked = Boolean(
          currentSelected &&
            patients.some((item) => item.link.patient_id === currentSelected),
        );
        const resolvedId = stillLinked
          ? currentSelected
          : (patients[0]?.link.patient_id ?? null);

        selectedPatientIdRef.current = resolvedId;
        setSelectedPatientId(resolvedId);

        if (resolvedId) {
          const activeSchedule = await fetchActiveSchedule(
            mobileSupabase,
            resolvedId,
          );
          setSchedule(activeSchedule);

          if (!stillLinked || mode === 'initial') {
            const tz = activeSchedule?.timezone || DEFAULT_TIMEZONE;
            const todayLocal = toLocalDateString(new Date(), tz);
            setDisplayMonth(resolveInitialMonth(activeSchedule, todayLocal));
          }

          if (activeSchedule) {
            const fetchedLogs = await fetchPatientNonDemoLogs(
              mobileSupabase,
              resolvedId,
              activeSchedule.id,
            );
            setLogs(fetchedLogs);
          } else {
            setLogs([]);
          }
        } else {
          setSchedule(null);
          setLogs([]);
        }
      } catch (err) {
        if (mode !== 'silent' || !hasLoadedOnceRef.current) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : 'Gagal memuat data kalender pantauan PMO.',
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
      void loadCalendarScreen(mode);
    }, [loadCalendarScreen]),
  );

  async function handleSelectPatient(patientId: string) {
    if (patientId === selectedPatientId) {
      return;
    }
    selectedPatientIdRef.current = patientId;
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

  const timeZone = schedule?.timezone || DEFAULT_TIMEZONE;
  const todayLocal = toLocalDateString(new Date(), timeZone);

  const summary = useMemo(() => {
    if (!schedule) {
      return null;
    }
    return calculateAdherenceSummary(schedule, logs);
  }, [schedule, logs]);

  const calendarCells = useMemo(() => {
    const { year, month } = displayMonth;
    const firstUtcDay = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
    const leadingEmptyCount = (firstUtcDay + 6) % 7;
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

    const cells: Array<{
      key: string;
      dayOfMonth: number | null;
      dateStr: string | null;
    }> = [];

    for (let i = 0; i < leadingEmptyCount; i += 1) {
      cells.push({
        key: `empty-start-${i}`,
        dayOfMonth: null,
        dateStr: null,
      });
    }

    for (let day = 1; day <= daysInMonth; day += 1) {
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(
        day,
      ).padStart(2, '0')}`;
      cells.push({ key: dateStr, dayOfMonth: day, dateStr });
    }

    const trailingEmptyCount = (7 - (cells.length % 7)) % 7;
    for (let i = 0; i < trailingEmptyCount; i += 1) {
      cells.push({ key: `empty-end-${i}`, dayOfMonth: null, dateStr: null });
    }

    return cells;
  }, [displayMonth]);

  if (isLoading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#0F766E" />
          <Text style={styles.loadingText}>
            Memuat kalender kepatuhan 180 hari...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (errorMessage) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <View style={styles.errorCard}>
            <View style={styles.rowGap}>
              <AlertCircle size={24} color="#991B1B" />
              <View style={styles.flex}>
                <Text style={styles.errorTitle}>Gagal Memuat Kalender</Text>
                <Text style={styles.errorBody}>{errorMessage}</Text>
              </View>
            </View>
            <Pressable
              onPress={() => void loadCalendarScreen('initial')}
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

  const unlockedSet = new Set(summary?.unlockedBadges ?? []);
  const monthTitle = `${INDONESIAN_MONTHS[displayMonth.month - 1]} ${displayMonth.year}`;
  const patientName =
    selectedEntry?.patientProfile?.full_name || 'Pasien Terhubung';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void loadCalendarScreen('refresh')}
            tintColor="#0F766E"
          />
        }
      >
        <View style={styles.heroCard}>
          <View style={styles.headerRow}>
            <View style={styles.flex}>
              <Text style={styles.heroTag}>PANTAUAN PMO 180 HARI</Text>
              <Text style={styles.heroTitle}>Kalender & Lencana</Text>
              {selectedEntry ? (
                <Text style={styles.heroSubtitle}>
                  Pasien: {patientName}
                </Text>
              ) : null}
            </View>
            <View style={styles.iconSquareTeal}>
              <Sparkles size={22} color="#0F766E" />
            </View>
          </View>

          {linkedPatients.length === 0 ? (
            <View style={styles.emptyNotice}>
              <Text style={styles.bodyText}>
                Belum ada pasien yang terhubung. Hubungkan pasien terlebih dahulu
                untuk memantau kalender 180 hari dan lencana mingguan.
              </Text>
              <Pressable
                onPress={() => router.push('/(pmo)/connect' as Href)}
                accessibilityRole="button"
                style={styles.connectButton}
              >
                <UserPlus size={18} color="#FFFFFF" />
                <Text style={styles.connectButtonText}>
                  Hubungkan dengan Pasien
                </Text>
              </Pressable>
            </View>
          ) : summary ? (
            <View style={styles.metricsGrid}>
              <View style={styles.metricTeal}>
                <Text style={styles.metricLabelTeal}>Kepatuhan</Text>
                <Text style={styles.metricValue}>
                  {summary.compliancePercent}%
                </Text>
              </View>
              <View style={styles.metricNeutral}>
                <Text style={styles.metricLabel}>Dosis</Text>
                <Text style={styles.metricValueSmall}>
                  {summary.takenSlots}/{summary.totalScheduledSlots}
                </Text>
              </View>
              <View style={styles.metricAmber}>
                <Text style={styles.metricLabelAmber}>Lencana</Text>
                <Text style={styles.metricValueAmber}>
                  {summary.unlockedBadges.length}/26
                </Text>
              </View>
            </View>
          ) : (
            <View style={styles.emptyNotice}>
              <Text style={styles.bodyText}>
                Jadwal pengobatan pasien belum ditetapkan dokter. Setelah jadwal
                aktif, persentase kepatuhan nyata dan lencana mingguan akan
                otomatis terisi.
              </Text>
            </View>
          )}
        </View>

        {linkedPatients.length > 1 ? (
          <View style={styles.card}>
            <View style={styles.rowGapSmall}>
              <Users size={18} color="#0F766E" />
              <Text style={styles.selectorLabel}>Pilih Pasien</Text>
            </View>
            <View style={styles.selectorList}>
              {linkedPatients.map((entry) => {
                const isSelected = entry.link.patient_id === selectedPatientId;
                const name =
                  entry.patientProfile?.full_name ?? 'Pasien Terhubung';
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
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {isLoadingPatient ? (
          <View style={styles.loadingCard}>
            <ActivityIndicator size="small" color="#0F766E" />
            <Text style={styles.loadingCardText}>
              Memuat kalender pasien...
            </Text>
          </View>
        ) : null}

        {!isLoadingPatient && schedule && summary ? (
          <View style={styles.card}>
            <View style={styles.rowGap}>
              <View style={styles.iconSquareTeal}>
                <CalendarDays size={22} color="#0F766E" />
              </View>
              <View style={styles.flex}>
                <Text style={styles.sectionTitle}>Kalender Kepatuhan</Text>
                <Text style={styles.captionText}>
                  Hanya mencatat jadwal nyata (tidak termasuk data demo)
                </Text>
              </View>
            </View>

            <View style={styles.monthSwitcher}>
              <Pressable
                onPress={() =>
                  setDisplayMonth((prev) => shiftYearMonth(prev, -1))
                }
                accessibilityRole="button"
                accessibilityLabel="Bulan Sebelumnya"
                style={styles.monthButton}
              >
                <ChevronLeft size={20} color="#0F172A" />
              </Pressable>
              <Text style={styles.monthTitle}>{monthTitle}</Text>
              <Pressable
                onPress={() =>
                  setDisplayMonth((prev) => shiftYearMonth(prev, 1))
                }
                accessibilityRole="button"
                accessibilityLabel="Bulan Berikutnya"
                style={styles.monthButton}
              >
                <ChevronRight size={20} color="#0F172A" />
              </Pressable>
            </View>

            <View style={styles.weekdayRow}>
              {WEEKDAY_HEADERS.map((day) => (
                <Text key={day} style={styles.weekdayText}>
                  {day}
                </Text>
              ))}
            </View>

            <View style={styles.calendarGrid}>
              {calendarCells.map((cell) => {
                if (!cell.dateStr || cell.dayOfMonth === null) {
                  return <View key={cell.key} style={styles.emptyCell} />;
                }

                const dayStatus = summary.dayStatuses[cell.dateStr];
                const isToday = cell.dateStr === todayLocal;
                const cfg = dayStatus ? DAY_STATUS_CONFIG[dayStatus] : null;

                return (
                  <View
                    key={cell.key}
                    style={[
                      styles.dayCell,
                      cfg && {
                        backgroundColor: cfg.bg,
                        borderColor: cfg.border,
                      },
                      isToday && styles.todayCell,
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayNumber,
                        cfg ? { color: cfg.text } : styles.dayNumberOutside,
                      ]}
                    >
                      {cell.dayOfMonth}
                    </Text>
                    {cfg ? (
                      <View
                        style={[styles.statusDot, { backgroundColor: cfg.dot }]}
                      />
                    ) : null}
                  </View>
                );
              })}
            </View>

            <View style={styles.legendRow}>
              {(
                [
                  'full',
                  'partial',
                  'escalated',
                  'missed',
                  'pending',
                  'rest',
                ] as const
              ).map((statusKey) => {
                const cfg = DAY_STATUS_CONFIG[statusKey];
                return (
                  <View key={statusKey} style={styles.legendItem}>
                    <View
                      style={[styles.legendDot, { backgroundColor: cfg.dot }]}
                    />
                    <Text style={styles.legendText}>{cfg.label}</Text>
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* 26 Weekly Badges Gallery */}
        {!isLoadingPatient && linkedPatients.length > 0 ? (
          <View style={styles.card}>
            <View style={styles.rowGap}>
              <View style={styles.iconSquareAmber}>
                <Award size={22} color="#92400E" />
              </View>
              <View style={styles.flex}>
                <Text style={styles.sectionTitle}>
                  Galeri 26 Lencana Mingguan
                </Text>
                <Text style={styles.captionText}>
                  Apresiasi setiap pekan tuntas agar semangat sembuh pasien
                  terjaga
                </Text>
              </View>
            </View>

            <View style={styles.badgeList}>
              {WEEKLY_BADGES.map((badge) => {
                const isUnlocked = unlockedSet.has(badge.week);
                const phaseLabel =
                  badge.phase === 'intensive'
                    ? 'Fase Intensif'
                    : 'Fase Lanjutan';

                return (
                  <View
                    key={badge.week}
                    style={[
                      styles.badgeCard,
                      isUnlocked
                        ? styles.badgeCardUnlocked
                        : styles.badgeCardLocked,
                    ]}
                  >
                    <View style={styles.headerRow}>
                      <View
                        style={[
                          styles.badgePill,
                          isUnlocked
                            ? styles.badgePillUnlocked
                            : styles.badgePillLocked,
                        ]}
                      >
                        {isUnlocked ? (
                          <CheckCircle2 size={14} color="#FFFFFF" />
                        ) : (
                          <Lock size={14} color="#334155" />
                        )}
                        <Text
                          style={[
                            styles.badgePillText,
                            isUnlocked
                              ? styles.badgePillTextUnlocked
                              : styles.badgePillTextLocked,
                          ]}
                        >
                          Pekan {badge.week}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.badgeStatusText,
                          isUnlocked
                            ? styles.badgeStatusUnlocked
                            : styles.badgeStatusLocked,
                        ]}
                      >
                        {isUnlocked ? 'Terbuka' : 'Terkunci'}
                      </Text>
                    </View>

                    <Text style={styles.badgeTitle}>{badge.title}</Text>
                    <Text style={styles.badgeDescription}>
                      {badge.description}
                    </Text>
                    <Text style={styles.badgePhase}>{phaseLabel}</Text>
                  </View>
                );
              })}
            </View>
          </View>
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
  heroTag: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F766E',
    letterSpacing: 0.4,
  },
  heroTitle: {
    marginTop: 2,
    fontSize: 23,
    fontWeight: '800',
    color: '#0F172A',
  },
  heroSubtitle: {
    marginTop: 4,
    fontSize: 14,
    fontWeight: '700',
    color: '#334155',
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
  rowGapSmall: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconSquareTeal: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#CCFBF1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconSquareAmber: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricsGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  metricTeal: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#99F6E4',
    backgroundColor: '#F0FDFA',
    padding: 12,
    alignItems: 'center',
  },
  metricNeutral: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    padding: 12,
    alignItems: 'center',
  },
  metricAmber: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FCD34D',
    backgroundColor: '#FFFBEB',
    padding: 12,
    alignItems: 'center',
  },
  metricLabelTeal: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F766E',
  },
  metricLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  metricLabelAmber: {
    fontSize: 12,
    fontWeight: '700',
    color: '#92400E',
  },
  metricValue: {
    marginTop: 4,
    fontSize: 22,
    fontWeight: '800',
    color: '#0F172A',
  },
  metricValueSmall: {
    marginTop: 6,
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  metricValueAmber: {
    marginTop: 4,
    fontSize: 20,
    fontWeight: '800',
    color: '#92400E',
  },
  emptyNotice: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 14,
    gap: 12,
  },
  connectButton: {
    minHeight: 50,
    borderRadius: 14,
    backgroundColor: '#0F766E',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  connectButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  bodyText: {
    fontSize: 15,
    color: '#334155',
    lineHeight: 22,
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
    padding: 20,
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
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  captionText: {
    marginTop: 2,
    fontSize: 13,
    color: '#475569',
  },
  monthSwitcher: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  monthButton: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  weekdayRow: {
    flexDirection: 'row',
  },
  weekdayText: {
    width: '14.2857%',
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '800',
    color: '#475569',
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  emptyCell: {
    width: '14.2857%',
    height: 48,
  },
  dayCell: {
    width: '14.2857%',
    height: 48,
    padding: 3,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  todayCell: {
    borderWidth: 2,
    borderColor: '#0F766E',
  },
  dayNumber: {
    fontSize: 13,
    fontWeight: '800',
  },
  dayNumberOutside: {
    color: '#94A3B8',
    fontWeight: '600',
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingTop: 4,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  legendText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  badgeList: {
    gap: 10,
  },
  badgeCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  badgeCardUnlocked: {
    backgroundColor: '#F0FDFA',
    borderColor: '#5EEAD4',
  },
  badgeCardLocked: {
    backgroundColor: '#F8FAFC',
    borderColor: '#CBD5E1',
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgePillUnlocked: {
    backgroundColor: '#0F766E',
  },
  badgePillLocked: {
    backgroundColor: '#E2E8F0',
  },
  badgePillText: {
    fontSize: 12,
    fontWeight: '800',
  },
  badgePillTextUnlocked: {
    color: '#FFFFFF',
  },
  badgePillTextLocked: {
    color: '#334155',
  },
  badgeStatusText: {
    fontSize: 12,
    fontWeight: '800',
  },
  badgeStatusUnlocked: {
    color: '#0F766E',
  },
  badgeStatusLocked: {
    color: '#475569',
  },
  badgeTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  badgeDescription: {
    fontSize: 13,
    color: '#334155',
    lineHeight: 19,
  },
  badgePhase: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
});
