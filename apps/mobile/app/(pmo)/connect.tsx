import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { type Href, useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  CameraView,
  useCameraPermissions,
  type BarcodeScanningResult,
} from 'expo-camera';
import QRCode from 'react-native-qrcode-svg';
import {
  AlertCircle,
  CheckCircle2,
  QrCode,
  UserPlus,
  X,
} from 'lucide-react-native';
import {
  formatQrPayload,
  linkPmoByCode,
  type Profile,
} from '@ingat-obat/shared';
import { mobileSupabase } from '@/lib/supabase';
import { shouldUseSilentRefresh } from '@/services/dose-confirmation';
import { resolvePmoInviteInput } from '@/services/pmo-data';
import { handlePmoQrScan } from '@/services/qr-handler';

export default function PmoConnectScreen() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [inviteInput, setInviteInput] = useState('');
  const [relationshipLabel, setRelationshipLabel] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [scannerError, setScannerError] = useState<string | null>(null);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const scanLockRef = useRef(false);
  const hasLoadedOnceRef = useRef(false);

  const loadProfile = useCallback(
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

        const { data, error } = await mobileSupabase
          .from('profiles')
          .select('*')
          .eq('id', authData.user.id)
          .single();

        if (error) {
          throw new Error(error.message);
        }

        setProfile(data as Profile);
        setErrorMessage(null);
      } catch (err) {
        if (mode !== 'silent' || !hasLoadedOnceRef.current) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : 'Gagal memuat halaman koneksi PMO. Silakan coba lagi.',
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
      void loadProfile(mode);
    }, [loadProfile]),
  );

  async function linkWithInviteCode(code: string) {
    setFormError(null);
    setFormSuccess(null);
    setIsSubmitting(true);

    try {
      await linkPmoByCode(mobileSupabase, code, relationshipLabel.trim());
      setInviteInput('');
      setRelationshipLabel('');
      setFormSuccess(
        'Pasien berhasil dihubungkan ke pantauan Anda. Buka tab Beranda untuk melihat status hari ini.',
      );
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

  async function handleConnectSubmit() {
    setFormError(null);
    setFormSuccess(null);

    const resolved = resolvePmoInviteInput(inviteInput);
    if (!resolved.ok) {
      setFormError(resolved.message);
      return;
    }

    await linkWithInviteCode(resolved.inviteCode);
  }

  async function handleOpenScanner() {
    setFormError(null);
    setScannerError(null);
    scanLockRef.current = false;

    if (!cameraPermission?.granted) {
      const result = await requestCameraPermission();
      if (!result.granted) {
        setFormError(
          'Izin kamera diperlukan untuk memindai QR Undangan Pasien. Anda tetap dapat mengetik kode referral 6 karakter secara manual.',
        );
        return;
      }
    }

    setIsScannerOpen(true);
  }

  function handleBarcodeScanned(result: BarcodeScanningResult) {
    if (scanLockRef.current) {
      return;
    }
    scanLockRef.current = true;

    const parsed = handlePmoQrScan(result.data);
    if (!parsed.ok) {
      setScannerError(parsed.message);
      setTimeout(() => {
        scanLockRef.current = false;
      }, 1500);
      return;
    }

    setIsScannerOpen(false);
    setInviteInput(parsed.inviteCode);
    void linkWithInviteCode(parsed.inviteCode);
  }

  if (isLoading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#0F766E" />
          <Text style={styles.loadingText}>
            Menyiapkan koneksi pasien dan QR Akun PMO...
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
                <Text style={styles.errorTitle}>Gagal Memuat Halaman</Text>
                <Text style={styles.errorBody}>{errorMessage}</Text>
              </View>
            </View>
            <Pressable
              onPress={() => void loadProfile('initial')}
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

  let pmoQrPayload: string | null = null;
  if (profile?.email) {
    try {
      pmoQrPayload = formatQrPayload('pmo', profile.email);
    } catch {
      pmoQrPayload = null;
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void loadProfile('refresh')}
            tintColor="#0F766E"
          />
        }
      >
        <View style={styles.heroCard}>
          <View style={styles.headerRow}>
            <View style={styles.flex}>
              <Text style={styles.heroTag}>TAUTKAN PASIEN</Text>
              <Text style={styles.heroTitle}>Hubungkan Pasien</Text>
              <Text style={styles.heroSubtitle}>
                Pindai QR Undangan dari ponsel pasien, masukkan kode referral 6
                karakter, atau tampilkan QR Akun PMO Anda.
              </Text>
            </View>
            <View style={styles.iconSquareTeal}>
              <UserPlus size={22} color="#0F766E" />
            </View>
          </View>
        </View>

        {formSuccess ? (
          <View style={styles.successBox} accessibilityLiveRegion="polite">
            <CheckCircle2 size={20} color="#166534" />
            <View style={styles.flex}>
              <Text style={styles.successText}>{formSuccess}</Text>
              <Pressable
                onPress={() => router.push('/(pmo)' as Href)}
                accessibilityRole="button"
                style={styles.viewHomeLink}
              >
                <Text style={styles.viewHomeLinkText}>Buka Beranda Pantauan</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {formError ? (
          <View style={styles.alertErrorBox} accessibilityRole="alert">
            <AlertCircle size={20} color="#991B1B" />
            <Text style={styles.alertErrorText}>{formError}</Text>
          </View>
        ) : null}

        {/* Scan QR & 6-Char Invite Code Card */}
        <View style={styles.card}>
          <View style={styles.rowGap}>
            <View style={styles.iconSquareTeal}>
              <QrCode size={22} color="#0F766E" />
            </View>
            <View style={styles.flex}>
              <Text style={styles.sectionTitle}>
                Pindai QR atau Kode Referral
              </Text>
              <Text style={styles.bodyText}>
                Minta pasien membuka menu PMO di aplikasinya untuk menampilkan
                QR Undangan atau kode 6 karakter.
              </Text>
            </View>
          </View>

          <Pressable
            onPress={() => void handleOpenScanner()}
            disabled={isSubmitting}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.scanButton,
              pressed && styles.scanButtonPressed,
              isSubmitting && styles.disabledButton,
            ]}
          >
            <QrCode size={22} color="#FFFFFF" />
            <Text style={styles.scanButtonText}>
              Pindai QR Undangan Pasien
            </Text>
          </Pressable>

          <View style={styles.formGroup}>
            <Text style={styles.inputLabel}>
              Kode Referral 6 Karakter atau Payload QR Undangan
            </Text>
            <TextInput
              value={inviteInput}
              onChangeText={setInviteInput}
              placeholder="Contoh: ABC234"
              placeholderTextColor="#64748B"
              autoCapitalize="characters"
              autoCorrect={false}
              style={styles.input}
            />
          </View>

          <View style={styles.formGroup}>
            <Text style={styles.inputLabel}>
              Hubungan dengan Pasien (Opsional)
            </Text>
            <TextInput
              value={relationshipLabel}
              onChangeText={setRelationshipLabel}
              placeholder="Contoh: Suami, Istri, Anak, Kader Puskesmas"
              placeholderTextColor="#64748B"
              style={styles.input}
            />
          </View>

          <Pressable
            onPress={() => void handleConnectSubmit()}
            disabled={isSubmitting}
            accessibilityRole="button"
            style={[
              styles.outlineTealButton,
              isSubmitting && styles.disabledButton,
            ]}
          >
            {isSubmitting ? (
              <ActivityIndicator size="small" color="#0F766E" />
            ) : (
              <UserPlus size={20} color="#0F766E" />
            )}
            <Text style={styles.outlineTealButtonText}>Hubungkan Pasien</Text>
          </Pressable>
        </View>

        {/* PMO Account QR Card */}
        {pmoQrPayload && profile?.email ? (
          <View style={styles.card}>
            <View>
              <Text style={styles.sectionTitle}>QR Akun PMO Anda</Text>
              <Text style={styles.bodyText}>
                Pasien juga dapat memindai kode QR ini dari menu Kelola PMO di
                aplikasi pasien untuk menautkan Anda secara langsung.
              </Text>
            </View>

            <View style={styles.qrBox}>
              <Text style={styles.qrTag}>QR AKUN PMO</Text>
              <View style={styles.qrFrame}>
                <QRCode
                  value={pmoQrPayload}
                  size={184}
                  color="#0F172A"
                  backgroundColor="#FFFFFF"
                />
              </View>
              <Text style={styles.qrEmailText}>{profile.email}</Text>
            </View>
          </View>
        ) : null}
      </ScrollView>

      {/* Camera QR Scanner Modal */}
      <Modal
        visible={isScannerOpen}
        animationType="slide"
        onRequestClose={() => setIsScannerOpen(false)}
      >
        <SafeAreaView style={styles.scannerSafeArea} edges={['top', 'bottom']}>
          <View style={styles.scannerHeader}>
            <Text style={styles.scannerTitle}>Pindai QR Undangan Pasien</Text>
            <Pressable
              onPress={() => setIsScannerOpen(false)}
              accessibilityRole="button"
              accessibilityLabel="Tutup pemindai QR"
              style={styles.closeScannerButton}
            >
              <X size={24} color="#FFFFFF" />
            </Pressable>
          </View>

          <View style={styles.cameraContainer}>
            <CameraView
              style={styles.cameraView}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={handleBarcodeScanned}
            />
            <View style={styles.scannerFrameOverlay}>
              <View style={styles.scannerTargetBox} />
            </View>
          </View>

          <View style={styles.scannerFooter}>
            {scannerError ? (
              <View style={styles.scannerErrorBox}>
                <AlertCircle size={18} color="#991B1B" />
                <Text style={styles.scannerErrorText}>{scannerError}</Text>
              </View>
            ) : (
              <Text style={styles.scannerHint}>
                Arahkan kamera ke kode QR Undangan PMO yang ditampilkan di
                perangkat pasien.
              </Text>
            )}
          </View>
        </SafeAreaView>
      </Modal>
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
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  rowGap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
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
    marginTop: 6,
    fontSize: 14,
    color: '#334155',
    lineHeight: 21,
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
    alignItems: 'flex-start',
    gap: 10,
  },
  successText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#166534',
    lineHeight: 20,
  },
  viewHomeLink: {
    marginTop: 8,
    minHeight: 40,
    alignSelf: 'flex-start',
    justifyContent: 'center',
  },
  viewHomeLinkText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F766E',
    textDecorationLine: 'underline',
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
  scanButton: {
    minHeight: 54,
    borderRadius: 14,
    backgroundColor: '#0F766E',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 16,
  },
  scanButtonPressed: {
    backgroundColor: '#115E59',
  },
  scanButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  formGroup: {
    gap: 6,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  input: {
    minHeight: 50,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    fontSize: 16,
    color: '#0F172A',
  },
  outlineTealButton: {
    minHeight: 52,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#0F766E',
    backgroundColor: '#F0FDFA',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  outlineTealButtonText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F766E',
  },
  disabledButton: {
    opacity: 0.65,
  },
  qrBox: {
    backgroundColor: '#F0FDFA',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#99F6E4',
    padding: 18,
    alignItems: 'center',
    gap: 12,
  },
  qrTag: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F766E',
    letterSpacing: 0.6,
  },
  qrFrame: {
    backgroundColor: '#FFFFFF',
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  qrEmailText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
  },
  scannerSafeArea: {
    flex: 1,
    backgroundColor: '#0F172A',
  },
  scannerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  scannerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  closeScannerButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraContainer: {
    flex: 1,
    position: 'relative',
  },
  cameraView: {
    flex: 1,
  },
  scannerFrameOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scannerTargetBox: {
    width: 240,
    height: 240,
    borderRadius: 24,
    borderWidth: 3,
    borderColor: '#2DD4BF',
    backgroundColor: 'transparent',
  },
  scannerFooter: {
    padding: 20,
    backgroundColor: '#0F172A',
  },
  scannerHint: {
    fontSize: 14,
    fontWeight: '600',
    color: '#F8FAFC',
    textAlign: 'center',
    lineHeight: 20,
  },
  scannerErrorBox: {
    backgroundColor: '#FEE2E2',
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  scannerErrorText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: '#991B1B',
  },
});
