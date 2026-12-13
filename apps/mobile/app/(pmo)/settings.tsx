import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
  CheckCircle2,
  ChevronRight,
  Info,
  LogOut,
  Mail,
  Phone,
  Settings,
  ShieldOff,
  User,
  Users,
} from 'lucide-react-native';
import type { Profile } from '@ingat-obat/shared';
import { mobileSupabase } from '@/lib/supabase';
import { shouldUseSilentRefresh } from '@/services/dose-confirmation';
import {
  fetchLinkedPatients,
  type LinkedPatientEntry,
} from '@/services/pmo-data';

export default function PmoSettingsScreen() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [linkedPatients, setLinkedPatients] = useState<LinkedPatientEntry[]>(
    [],
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [revokingLinkId, setRevokingLinkId] = useState<string | null>(null);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const hasLoadedOnceRef = useRef(false);

  const loadSettings = useCallback(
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

        const pmoId = authData.user.id;
        const [profileRes, patients] = await Promise.all([
          mobileSupabase.from('profiles').select('*').eq('id', pmoId).single(),
          fetchLinkedPatients(mobileSupabase, pmoId),
        ]);

        if (profileRes.error) {
          throw new Error(profileRes.error.message);
        }

        setProfile(profileRes.data as Profile);
        setLinkedPatients(patients);
        setErrorMessage(null);
      } catch (err) {
        if (mode !== 'silent' || !hasLoadedOnceRef.current) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : 'Gagal memuat pengaturan PMO. Silakan coba lagi.',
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
      void loadSettings(mode);
    }, [loadSettings]),
  );

  function confirmLeaveMonitoring(linkId: string, patientName: string) {
    Alert.alert(
      'Keluar dari Pantauan?',
      `Anda tidak lagi menerima status harian atau eskalasi untuk ${patientName}. Pasien dapat menautkan Anda kembali kapan saja.`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Keluar dari Pantauan',
          style: 'destructive',
          onPress: () => void executeLeaveMonitoring(linkId, patientName),
        },
      ],
    );
  }

  async function executeLeaveMonitoring(linkId: string, patientName: string) {
    if (!profile) {
      return;
    }

    setActionError(null);
    setStatusMessage(null);
    setRevokingLinkId(linkId);

    try {
      const { error } = await mobileSupabase
        .from('pmo_links')
        .update({ status: 'revoked', updated_at: new Date().toISOString() })
        .eq('id', linkId)
        .eq('pmo_id', profile.id);

      if (error) {
        throw new Error(error.message);
      }

      setLinkedPatients((prev) =>
        prev.filter((entry) => entry.link.id !== linkId),
      );
      setStatusMessage(
        `Anda telah keluar dari pantauan untuk ${patientName}.`,
      );
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Gagal keluar dari pantauan pasien. Silakan coba lagi.',
      );
    } finally {
      setRevokingLinkId(null);
    }
  }

  async function handleSignOut() {
    setActionError(null);
    setIsSigningOut(true);

    try {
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
            Memuat profil & pengaturan PMO...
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
                  {errorMessage || 'Profil PMO tidak ditemukan.'}
                </Text>
              </View>
            </View>
            <Pressable
              onPress={() => void loadSettings('initial')}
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
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void loadSettings('refresh')}
            tintColor="#0F766E"
          />
        }
      >
        <View style={styles.heroCard}>
          <View style={styles.headerRow}>
            <View style={styles.flex}>
              <Text style={styles.heroTag}>AKUN PENDAMPING PMO</Text>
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

        {/* PMO Account Info */}
        <View style={styles.card}>
          <View style={styles.rowGap}>
            <View style={styles.iconSquareTeal}>
              <User size={20} color="#0F766E" />
            </View>
            <View style={styles.flex}>
              <Text style={styles.sectionTitle}>Identitas Akun PMO</Text>
              <Text style={styles.captionText}>
                Digunakan untuk menautkan dan berkomunikasi dengan pasien
              </Text>
            </View>
          </View>

          <View style={styles.profileInfoBox}>
            <Text style={styles.profileName}>{profile.full_name}</Text>
            {profile.email ? (
              <View style={styles.metaLine}>
                <Mail size={15} color="#475569" />
                <Text style={styles.metaText}>{profile.email}</Text>
              </View>
            ) : null}
            {profile.phone ? (
              <View style={styles.metaLine}>
                <Phone size={15} color="#475569" />
                <Text style={styles.metaText}>{profile.phone}</Text>
              </View>
            ) : null}
          </View>
        </View>

        {/* Monitored Patients Management */}
        <View style={styles.card}>
          <View style={styles.rowGap}>
            <View style={styles.iconSquareTeal}>
              <Users size={20} color="#0F766E" />
            </View>
            <View style={styles.flex}>
              <Text style={styles.sectionTitle}>
                Pasien yang Dipantau ({linkedPatients.length})
              </Text>
              <Text style={styles.captionText}>
                Kelola daftar pasien aktif yang Anda dampingi
              </Text>
            </View>
          </View>

          {linkedPatients.length === 0 ? (
            <View style={styles.emptyNotice}>
              <Text style={styles.bodyText}>
                Belum ada pasien yang sedang Anda pantau. Buka tab Hubungkan
                untuk memindai QR Undangan atau memasukkan kode referral pasien.
              </Text>
            </View>
          ) : (
            <View style={styles.patientList}>
              {linkedPatients.map(({ link, patientProfile }) => {
                const patientName =
                  patientProfile?.full_name || 'Pasien Terhubung';
                const isRevoking = revokingLinkId === link.id;

                return (
                  <View key={link.id} style={styles.patientItemCard}>
                    <View style={styles.patientItemHeader}>
                      <View style={styles.flex}>
                        <Text style={styles.patientName}>{patientName}</Text>
                        {link.relationship_label ? (
                          <Text style={styles.patientRelation}>
                            {link.relationship_label}
                          </Text>
                        ) : null}
                      </View>
                      <View style={styles.activePill}>
                        <Text style={styles.activePillText}>Aktif</Text>
                      </View>
                    </View>

                    {patientProfile?.phone ? (
                      <View style={styles.metaLine}>
                        <Phone size={15} color="#475569" />
                        <Text style={styles.metaText}>
                          {patientProfile.phone}
                        </Text>
                      </View>
                    ) : null}

                    <Pressable
                      onPress={() =>
                        confirmLeaveMonitoring(link.id, patientName)
                      }
                      disabled={isRevoking}
                      accessibilityRole="button"
                      style={[
                        styles.revokeButton,
                        isRevoking && styles.disabledButton,
                      ]}
                    >
                      {isRevoking ? (
                        <ActivityIndicator size="small" color="#991B1B" />
                      ) : (
                        <ShieldOff size={18} color="#991B1B" />
                      )}
                      <Text style={styles.revokeButtonText}>
                        Keluar dari Pantauan
                      </Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          )}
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
  captionText: {
    marginTop: 2,
    fontSize: 13,
    color: '#475569',
  },
  profileInfoBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 6,
  },
  profileName: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  metaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaText: {
    fontSize: 14,
    color: '#334155',
    fontWeight: '600',
  },
  emptyNotice: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 14,
  },
  bodyText: {
    fontSize: 14,
    color: '#334155',
    lineHeight: 21,
  },
  patientList: {
    gap: 12,
  },
  patientItemCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: 14,
    gap: 10,
  },
  patientItemHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  patientName: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  patientRelation: {
    marginTop: 2,
    fontSize: 13,
    fontWeight: '700',
    color: '#0F766E',
  },
  activePill: {
    borderRadius: 999,
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  activePillText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#166534',
  },
  revokeButton: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#FCA5A5',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 12,
  },
  revokeButtonText: {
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
    fontWeight: '700',
    color: '#0F172A',
  },
  signOutButton: {
    minHeight: 52,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#FCA5A5',
    backgroundColor: '#FEF2F2',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  signOutButtonText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#991B1B',
  },
  disabledButton: {
    opacity: 0.65,
  },
});
