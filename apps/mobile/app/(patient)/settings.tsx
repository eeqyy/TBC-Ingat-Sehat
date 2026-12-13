import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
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
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Info,
  LogOut,
  RotateCcw,
  Settings,
  Sparkles,
  Volume2,
} from 'lucide-react-native';
import {
  resetDemoLogs,
  triggerDemoEscalation,
  type AudioLanguage,
  type DemoEscalationStage,
  type Profile,
} from '@ingat-obat/shared';
import { mobileSupabase } from '@/lib/supabase';
import { playNativeCue, stopNativeAudio } from '@/services/audio';
import { shouldUseSilentRefresh } from '@/services/dose-confirmation';

const DEMO_STAGE_LABELS: Readonly<Record<DemoEscalationStage, string>> = {
  minute_0: 'Simulasi Menit ke-0 (Alarm Pengingat) aktif.',
  minute_15: 'Simulasi Menit ke-15 (Pengingat Lembut 2) aktif.',
  minute_30: 'Simulasi Menit ke-30 (Eskalasi ke PMO) aktif.',
  taken: 'Simulasi Dosis Diminum (Demo) berhasil dicatat.',
};

export default function PatientSettingsScreen() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [language, setLanguage] = useState<AudioLanguage>('id');
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isSavingLang, setIsSavingLang] = useState(false);
  const [isDemoOpen, setIsDemoOpen] = useState(false);
  const [isRunningDemo, setIsRunningDemo] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const hasLoadedOnceRef = useRef(false);

  const loadSettings = useCallback(async (silent = false) => {
    if (!silent) {
      setIsLoading(true);
      setErrorMessage(null);
    }

    try {
      const { data: authData, error: authError } =
        await mobileSupabase.auth.getUser();
      if (authError || !authData.user) {
        throw new Error('Sesi masuk tidak ditemukan. Silakan masuk kembali.');
      }

      const { data, error } = await mobileSupabase
        .from('profiles')
        .select('*')
        .eq('id', authData.user.id)
        .single();

      if (error) {
        throw new Error(error.message);
      }

      const loaded = data as Profile;
      setProfile(loaded);
      setLanguage(loaded.preferred_language === 'su' ? 'su' : 'id');
      setErrorMessage(null);
    } catch (err) {
      if (!silent || !hasLoadedOnceRef.current) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Gagal memuat pengaturan akun Anda. Silakan coba lagi.',
        );
      }
    } finally {
      hasLoadedOnceRef.current = true;
      setIsLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadSettings(shouldUseSilentRefresh(hasLoadedOnceRef.current));
    }, [loadSettings]),
  );

  useEffect(() => {
    return () => {
      stopNativeAudio();
    };
  }, []);

  async function handleSelectLanguage(nextLang: AudioLanguage) {
    setActionError(null);
    setStatusMessage(null);
    const previousLanguage = language;
    setLanguage(nextLang);

    if (!profile) {
      return;
    }

    setIsSavingLang(true);
    try {
      const { error } = await mobileSupabase
        .from('profiles')
        .update({ preferred_language: nextLang })
        .eq('id', profile.id);

      if (error) {
        throw new Error(error.message);
      }

      setProfile({ ...profile, preferred_language: nextLang });
      setStatusMessage(
        nextLang === 'su'
          ? 'Bahasa suara berhasil diubah ke Basa Sunda.'
          : 'Bahasa suara berhasil diubah ke Bahasa Indonesia.',
      );
    } catch (err) {
      setLanguage(previousLanguage);
      setActionError(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan pilihan bahasa suara.',
      );
    } finally {
      setIsSavingLang(false);
    }
  }

  function handleTestAudio() {
    setActionError(null);
    const cueKey = language === 'su' ? 'vo_remind_su' : 'vo_remind_id';
    void playNativeCue(cueKey, language);
    setStatusMessage(
      language === 'su'
        ? 'Memutar contoh suara pengingat dalam Basa Sunda.'
        : 'Memutar contoh suara pengingat dalam Bahasa Indonesia.',
    );
  }

  async function handleDemoStage(stage: DemoEscalationStage) {
    setActionError(null);
    setStatusMessage(null);
    setIsRunningDemo(true);

    try {
      await triggerDemoEscalation(mobileSupabase, stage);

      if (stage === 'minute_0' || stage === 'minute_30') {
        void playNativeCue('alarm_gentle', language);
      } else if (stage === 'minute_15') {
        void playNativeCue(
          language === 'su' ? 'vo_remind_su' : 'vo_remind_id',
          language,
        );
      } else {
        void playNativeCue(
          language === 'su' ? 'vo_praise_su' : 'vo_praise_id',
          language,
        );
      }

      setStatusMessage(DEMO_STAGE_LABELS[stage]);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Gagal menjalankan simulasi demo. Pastikan jadwal pengobatan aktif sudah tersedia.',
      );
    } finally {
      setIsRunningDemo(false);
    }
  }

  async function handleResetDemo() {
    setActionError(null);
    setStatusMessage(null);
    setIsRunningDemo(true);

    try {
      const deletedCount = await resetDemoLogs(mobileSupabase);
      stopNativeAudio();
      setStatusMessage(
        deletedCount > 0
          ? `Data simulasi demo berhasil dibersihkan (${deletedCount} baris).`
          : 'Data simulasi demo sudah bersih.',
      );
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Gagal mereset data simulasi demo.',
      );
    } finally {
      setIsRunningDemo(false);
    }
  }

  async function handleSignOut() {
    setActionError(null);
    setIsSigningOut(true);

    try {
      stopNativeAudio();
      const { error } = await mobileSupabase.auth.signOut();
      if (error) {
        throw new Error(error.message);
      }
      router.replace('/(auth)/login' as Href);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Gagal keluar dari akun. Silakan coba lagi.',
      );
      setIsSigningOut(false);
    }
  }

  if (isLoading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#0F766E" />
          <Text style={styles.loadingText}>
            Memuat pengaturan aplikasi...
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
                <Text style={styles.errorTitle}>Gagal Memuat Pengaturan</Text>
                <Text style={styles.errorBody}>
                  {errorMessage || 'Profil pengguna tidak ditemukan.'}
                </Text>
              </View>
            </View>
            <Pressable
              onPress={() => void loadSettings()}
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

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.heroCard}>
          <View style={styles.headerRow}>
            <View style={styles.flex}>
              <Text style={styles.heroTag}>PREFERENSI PASIEN</Text>
              <Text style={styles.heroTitle}>Pengaturan</Text>
              <Text style={styles.heroSubtitle}>
                Masuk sebagai {profile.full_name}
              </Text>
            </View>
            <View style={styles.iconSquareTeal}>
              <Settings size={22} color="#0F766E" />
            </View>
          </View>
        </View>

        {statusMessage ? (
          <View style={styles.successBox} accessibilityLiveRegion="polite">
            <CheckCircle2 size={20} color="#166534" />
            <Text style={styles.successText}>{statusMessage}</Text>
          </View>
        ) : null}

        {actionError ? (
          <View style={styles.alertErrorBox} accessibilityRole="alert">
            <AlertCircle size={20} color="#991B1B" />
            <Text style={styles.alertErrorText}>{actionError}</Text>
          </View>
        ) : null}

        {/* Audio Language & Sound Test */}
        <View style={styles.card}>
          <View>
            <Text style={styles.sectionTitle}>Bahasa Suara & Tes Alarm</Text>
            <Text style={styles.bodyText}>
              Pilih bahasa pengingat dan suara penyemangat yang paling nyaman
              untuk Anda.
            </Text>
          </View>

          <View style={styles.langRow}>
            <Pressable
              disabled={isSavingLang}
              onPress={() => void handleSelectLanguage('id')}
              accessibilityRole="button"
              accessibilityState={{ selected: language === 'id' }}
              style={[
                styles.langButton,
                language === 'id' && styles.langButtonActive,
              ]}
            >
              <Text
                style={[
                  styles.langButtonText,
                  language === 'id' && styles.langButtonTextActive,
                ]}
              >
                Bahasa Indonesia
              </Text>
            </Pressable>

            <Pressable
              disabled={isSavingLang}
              onPress={() => void handleSelectLanguage('su')}
              accessibilityRole="button"
              accessibilityState={{ selected: language === 'su' }}
              style={[
                styles.langButton,
                language === 'su' && styles.langButtonActive,
              ]}
            >
              <Text
                style={[
                  styles.langButtonText,
                  language === 'su' && styles.langButtonTextActive,
                ]}
              >
                Basa Sunda
              </Text>
            </Pressable>
          </View>

          <Pressable
            onPress={handleTestAudio}
            accessibilityRole="button"
            style={styles.audioTestButton}
          >
            <Volume2 size={20} color="#0F766E" />
            <Text style={styles.audioTestButtonText}>
              Tes Alarm & Suara Penyemangat
            </Text>
          </Pressable>
        </View>

        {/* Collapsible Showcase Demo Mode (closed by default) */}
        <View style={styles.demoAccordionCard}>
          <Pressable
            onPress={() => setIsDemoOpen((prev) => !prev)}
            accessibilityRole="button"
            accessibilityState={{ expanded: isDemoOpen }}
            style={styles.demoHeaderButton}
          >
            <View style={styles.demoHeaderLeft}>
              <View style={styles.iconSquareAmber}>
                <Sparkles size={20} color="#92400E" />
              </View>
              <View style={styles.flex}>
                <Text style={styles.demoTitle}>
                  Mode Simulasi Demo (Showcase)
                </Text>
                <Text style={styles.demoSubtitle}>
                  Uji eskalasi pengingat secara langsung tanpa mengubah riwayat
                  kepatuhan nyata
                </Text>
              </View>
            </View>
            {isDemoOpen ? (
              <ChevronUp size={20} color="#334155" />
            ) : (
              <ChevronDown size={20} color="#334155" />
            )}
          </Pressable>

          {isDemoOpen ? (
            <View style={styles.demoPanel}>
              <View style={styles.demoNoticeBox}>
                <Text style={styles.demoNoticeText}>
                  Semua status simulasi memakai penanda khusus demo dan tidak
                  memengaruhi persentase kepatuhan nyata maupun lencana
                  mingguan.
                </Text>
              </View>

              <Pressable
                disabled={isRunningDemo}
                onPress={() => void handleDemoStage('minute_0')}
                accessibilityRole="button"
                style={[
                  styles.demoBtnNeutral,
                  isRunningDemo && styles.disabledButton,
                ]}
              >
                <BellRing size={18} color="#0F766E" />
                <Text style={styles.demoBtnNeutralText}>
                  Menit ke-0 (Alarm)
                </Text>
              </Pressable>

              <Pressable
                disabled={isRunningDemo}
                onPress={() => void handleDemoStage('minute_15')}
                accessibilityRole="button"
                style={[
                  styles.demoBtnAmberLight,
                  isRunningDemo && styles.disabledButton,
                ]}
              >
                <BellRing size={18} color="#92400E" />
                <Text style={styles.demoBtnAmberLightText}>
                  Menit ke-15 (Pengingat 2)
                </Text>
              </Pressable>

              <Pressable
                disabled={isRunningDemo}
                onPress={() => void handleDemoStage('minute_30')}
                accessibilityRole="button"
                style={[
                  styles.demoBtnAmberSolid,
                  isRunningDemo && styles.disabledButton,
                ]}
              >
                <AlertCircle size={18} color="#FFFFFF" />
                <Text style={styles.demoBtnWhiteText}>
                  Menit ke-30 (Eskalasi PMO)
                </Text>
              </Pressable>

              <Pressable
                disabled={isRunningDemo}
                onPress={() => void handleDemoStage('taken')}
                accessibilityRole="button"
                style={[
                  styles.demoBtnTealSolid,
                  isRunningDemo && styles.disabledButton,
                ]}
              >
                <CheckCircle2 size={18} color="#FFFFFF" />
                <Text style={styles.demoBtnWhiteText}>
                  Tandai Diminum (Demo)
                </Text>
              </Pressable>

              <Pressable
                disabled={isRunningDemo}
                onPress={() => void handleResetDemo()}
                accessibilityRole="button"
                style={[
                  styles.demoBtnReset,
                  isRunningDemo && styles.disabledButton,
                ]}
              >
                <RotateCcw size={18} color="#991B1B" />
                <Text style={styles.demoBtnResetText}>Reset Demo</Text>
              </Pressable>
            </View>
          ) : null}
        </View>

        {/* About & Sign Out */}
        <View style={styles.card}>
          <Pressable
            onPress={() => router.push('/about' as Href)}
            accessibilityRole="link"
            style={styles.aboutRowButton}
          >
            <View style={styles.rowGap}>
              <Info size={20} color="#0F766E" />
              <Text style={styles.aboutRowText}>
                Tentang, Disclaimer Medis & Kredit
              </Text>
            </View>
            <ChevronRight size={20} color="#475569" />
          </Pressable>

          <Pressable
            disabled={isSigningOut}
            onPress={() => void handleSignOut()}
            accessibilityRole="button"
            style={[
              styles.signOutButton,
              isSigningOut && styles.disabledButton,
            ]}
          >
            {isSigningOut ? (
              <ActivityIndicator size="small" color="#991B1B" />
            ) : (
              <LogOut size={20} color="#991B1B" />
            )}
            <Text style={styles.signOutButtonText}>Keluar Akun</Text>
          </Pressable>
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
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  rowGap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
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
    fontSize: 15,
    color: '#334155',
    fontWeight: '600',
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
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  successBox: {
    backgroundColor: '#DCFCE7',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#86EFAC',
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  successText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#166534',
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
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: 18,
    gap: 14,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  bodyText: {
    marginTop: 4,
    fontSize: 14,
    color: '#334155',
    lineHeight: 20,
  },
  langRow: {
    flexDirection: 'row',
    gap: 10,
  },
  langButton: {
    flex: 1,
    minHeight: 50,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  langButtonActive: {
    borderColor: '#0F766E',
    backgroundColor: '#0F766E',
  },
  langButtonText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  langButtonTextActive: {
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
    gap: 8,
  },
  audioTestButtonText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F766E',
  },
  demoAccordionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    overflow: 'hidden',
  },
  demoHeaderButton: {
    minHeight: 60,
    paddingHorizontal: 18,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  demoHeaderLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  demoTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  demoSubtitle: {
    marginTop: 2,
    fontSize: 12,
    color: '#334155',
    lineHeight: 17,
  },
  demoPanel: {
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    padding: 18,
    gap: 10,
  },
  demoNoticeBox: {
    backgroundColor: '#FFFBEB',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FCD34D',
    padding: 12,
  },
  demoNoticeText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#92400E',
    lineHeight: 19,
  },
  demoBtnNeutral: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  demoBtnNeutralText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  demoBtnAmberLight: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FCD34D',
    backgroundColor: '#FFFBEB',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  demoBtnAmberLightText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#92400E',
  },
  demoBtnAmberSolid: {
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: '#B45309',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  demoBtnTealSolid: {
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: '#0F766E',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  demoBtnWhiteText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  demoBtnReset: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  demoBtnResetText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#991B1B',
  },
  aboutRowButton: {
    minHeight: 52,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  aboutRowText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  signOutButton: {
    minHeight: 52,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#FCA5A5',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  signOutButtonText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#991B1B',
  },
  disabledButton: {
    opacity: 0.65,
  },
});
