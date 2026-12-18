import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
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
  Mail,
  Phone,
  QrCode,
  RefreshCw,
  ShieldOff,
  UserPlus,
  Users,
  X,
} from 'lucide-react-native';
import {
  formatQrPayload,
  linkPmoByEmail,
  type PmoInvite,
  type PmoLink,
  type Profile,
} from '@ingat-obat/shared';
import { mobileSupabase } from '@/lib/supabase';
import { handlePatientQrScan } from '@/services/qr-handler';

const INVITE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

interface LinkedPmoEntry {
  link: PmoLink;
  pmoProfile: Pick<Profile, 'id' | 'full_name' | 'email' | 'phone'> | null;
}

function generateSixCharCode(): string {
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    const idx = Math.floor(Math.random() * INVITE_CHARS.length);
    code += INVITE_CHARS[idx];
  }
  return code;
}

async function createFreshInvite(patientId: string): Promise<PmoInvite> {
  const { error: deleteError } = await mobileSupabase
    .from('pmo_invites')
    .delete()
    .eq('patient_id', patientId);

  if (deleteError) {
    throw new Error(deleteError.message);
  }

  const expiresAt = new Date(
    Date.now() + 7 * 24 * 60 * 60 * 1000,
  ).toISOString();

  let lastError = 'Gagal membuat kode undangan PMO.';
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const inviteCode = generateSixCharCode();
    const { data, error } = await mobileSupabase
      .from('pmo_invites')
      .insert({
        patient_id: patientId,
        invite_code: inviteCode,
        expires_at: expiresAt,
      })
      .select()
      .single();

    if (!error && data) {
      return data as PmoInvite;
    }
    if (error) {
      lastError = error.message;
    }
  }

  throw new Error(lastError);
}

async function fetchActiveLinkedPmos(
  patientId: string,
): Promise<LinkedPmoEntry[]> {
  const { data: linksData, error: linksError } = await mobileSupabase
    .from('pmo_links')
    .select('*')
    .eq('patient_id', patientId)
    .eq('status', 'active')
    .order('created_at', { ascending: false });

  if (linksError) {
    throw new Error(linksError.message);
  }

  const activeLinks = (linksData as PmoLink[] | null) ?? [];
  if (activeLinks.length === 0) {
    return [];
  }

  const pmoIds = Array.from(new Set(activeLinks.map((item) => item.pmo_id)));
  const { data: profilesData, error: profilesError } = await mobileSupabase
    .from('profiles')
    .select('id, full_name, email, phone')
    .in('id', pmoIds);

  if (profilesError) {
    throw new Error(profilesError.message);
  }

  const profileMap = new Map<
    string,
    Pick<Profile, 'id' | 'full_name' | 'email' | 'phone'>
  >();
  for (const row of (profilesData as Array<
    Pick<Profile, 'id' | 'full_name' | 'email' | 'phone'>
  > | null) ?? []) {
    profileMap.set(row.id, row);
  }

  return activeLinks.map((link) => ({
    link,
    pmoProfile: profileMap.get(link.pmo_id) ?? null,
  }));
}

export default function PatientPmoScreen() {
  const [patientId, setPatientId] = useState<string | null>(null);
  const [invite, setInvite] = useState<PmoInvite | null>(null);
  const [linkedPmos, setLinkedPmos] = useState<LinkedPmoEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [pmoIdentifier, setPmoIdentifier] = useState('');
  const [relationshipLabel, setRelationshipLabel] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [revokingLinkId, setRevokingLinkId] = useState<string | null>(null);

  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [scannerError, setScannerError] = useState<string | null>(null);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const scanLockRef = useRef(false);

  const loadPmoData = useCallback(async (isPullRefresh = false) => {
    if (isPullRefresh) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setErrorMessage(null);

    try {
      const { data: authData, error: authError } =
        await mobileSupabase.auth.getUser();
      if (authError || !authData.user) {
        throw new Error('Sesi masuk tidak ditemukan. Silakan masuk kembali.');
      }

      const userId = authData.user.id;
      setPatientId(userId);

      const nowIso = new Date().toISOString();
      const [inviteRes, activePmos] = await Promise.all([
        mobileSupabase
          .from('pmo_invites')
          .select('*')
          .eq('patient_id', userId)
          .gt('expires_at', nowIso)
          .order('created_at', { ascending: false })
          .limit(1),
        fetchActiveLinkedPmos(userId),
      ]);

      if (inviteRes.error) {
        throw new Error(inviteRes.error.message);
      }

      const existingInvites = (inviteRes.data as PmoInvite[] | null) ?? [];
      if (existingInvites.length > 0) {
        setInvite(existingInvites[0]);
      } else {
        const created = await createFreshInvite(userId);
        setInvite(created);
      }

      setLinkedPmos(activePmos);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Gagal memuat data pendamping PMO. Silakan coba lagi.',
      );
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadPmoData(false);
  }, [loadPmoData]);

  async function linkEmailAddress(emailToLink: string) {
    if (!patientId) {
      return;
    }

    setFormError(null);
    setFormSuccess(null);
    setIsSubmitting(true);

    try {
      await linkPmoByEmail(
        mobileSupabase,
        emailToLink,
        relationshipLabel.trim(),
      );
      const updatedList = await fetchActiveLinkedPmos(patientId);
      setLinkedPmos(updatedList);
      setPmoIdentifier('');
      setRelationshipLabel('');
      setFormSuccess(`PMO (${emailToLink}) berhasil ditautkan.`);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Gagal menautkan akun PMO. Pastikan email sudah terdaftar sebagai PMO.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleLinkByInput() {
    setFormError(null);
    setFormSuccess(null);

    const rawInput = pmoIdentifier.trim();
    if (!rawInput) {
      setFormError(
        'Masukkan email akun PMO atau tempel kode QR PMO terlebih dahulu.',
      );
      return;
    }

    if (rawInput.toLowerCase().startsWith('ingatobat:') || rawInput.includes(':')) {
      const scanned = handlePatientQrScan(rawInput);
      if (!scanned.ok) {
        setFormError(scanned.message);
        return;
      }
      await linkEmailAddress(scanned.pmoEmail);
      return;
    }

    if (!EMAIL_REGEX.test(rawInput)) {
      setFormError(
        'Format email PMO tidak valid. Periksa kembali alamat email atau pindai QR akun PMO.',
      );
      return;
    }

    await linkEmailAddress(rawInput.toLowerCase());
  }

  async function handleOpenScanner() {
    setFormError(null);
    setScannerError(null);
    scanLockRef.current = false;

    if (!cameraPermission?.granted) {
      const result = await requestCameraPermission();
      if (!result.granted) {
        setFormError(
          'Izin kamera diperlukan untuk memindai QR akun PMO. Anda tetap dapat mengetik email PMO secara manual.',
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

    const parsed = handlePatientQrScan(result.data);
    if (!parsed.ok) {
      setScannerError(parsed.message);
      setTimeout(() => {
        scanLockRef.current = false;
      }, 1500);
      return;
    }

    setIsScannerOpen(false);
    setPmoIdentifier(parsed.pmoEmail);
    void linkEmailAddress(parsed.pmoEmail);
  }

  async function handleRegenerateInvite() {
    if (!patientId) {
      return;
    }
    setFormError(null);
    setFormSuccess(null);
    setIsRegenerating(true);

    try {
      const fresh = await createFreshInvite(patientId);
      setInvite(fresh);
      setFormSuccess(
        `Kode undangan baru (${fresh.invite_code}) berhasil dibuat.`,
      );
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Gagal membuat kode undangan baru.',
      );
    } finally {
      setIsRegenerating(false);
    }
  }

  function confirmRevokePmo(linkId: string, displayName: string) {
    Alert.alert(
      'Cabut Akses PMO?',
      `${displayName} tidak lagi dapat memantau jadwal atau menerima eskalasi Anda. Anda dapat menautkannya kembali kapan saja.`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Cabut Akses',
          style: 'destructive',
          onPress: () => void executeRevokePmo(linkId, displayName),
        },
      ],
    );
  }

  async function executeRevokePmo(linkId: string, displayName: string) {
    if (!patientId) {
      return;
    }

    setFormError(null);
    setFormSuccess(null);
    setRevokingLinkId(linkId);

    try {
      const { error } = await mobileSupabase
        .from('pmo_links')
        .update({ status: 'revoked', updated_at: new Date().toISOString() })
        .eq('id', linkId)
        .eq('patient_id', patientId);

      if (error) {
        throw new Error(error.message);
      }

      setLinkedPmos((prev) => prev.filter((item) => item.link.id !== linkId));
      setFormSuccess(`Akses pendampingan untuk ${displayName} telah dicabut.`);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Gagal mencabut akses PMO. Silakan coba lagi.',
      );
    } finally {
      setRevokingLinkId(null);
    }
  }

  if (isLoading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#0F766E" />
          <Text style={styles.loadingText}>
            Memuat pengaturan keluarga & PMO...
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
                <Text style={styles.errorTitle}>Gagal Memuat Halaman PMO</Text>
                <Text style={styles.errorBody}>{errorMessage}</Text>
              </View>
            </View>
            <Pressable
              onPress={() => void loadPmoData(false)}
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

  const inviteQrPayload = invite
    ? formatQrPayload('invite', invite.invite_code)
    : null;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void loadPmoData(true)}
            tintColor="#0F766E"
          />
        }
      >
        <View style={styles.heroCard}>
          <View style={styles.headerRow}>
            <View style={styles.flex}>
              <Text style={styles.heroTag}>PENGAWAS MENELAN OBAT</Text>
              <Text style={styles.heroTitle}>Kelola Keluarga & PMO</Text>
              <Text style={styles.heroSubtitle}>
                Tautkan anggota keluarga atau pendamping agar mereka dapat
                membantu mengingatkan jadwal minum obat Anda.
              </Text>
            </View>
            <View style={styles.iconSquareTeal}>
              <Users size={22} color="#0F766E" />
            </View>
          </View>
        </View>

        {formSuccess ? (
          <View style={styles.successBox} accessibilityLiveRegion="polite">
            <CheckCircle2 size={20} color="#166534" />
            <Text style={styles.successText}>{formSuccess}</Text>
          </View>
        ) : null}

        {formError ? (
          <View style={styles.alertErrorBox} accessibilityRole="alert">
            <AlertCircle size={20} color="#991B1B" />
            <Text style={styles.alertErrorText}>{formError}</Text>
          </View>
        ) : null}

        {/* Invite Code & QR Card */}
        <View style={styles.card}>
          <View style={styles.headerRow}>
            <View style={styles.flex}>
              <Text style={styles.sectionTitle}>Kode Undangan untuk PMO</Text>
              <Text style={styles.bodyText}>
                Minta PMO memasukkan kode 6 huruf/angka ini atau memindai QR di
                bawah dari aplikasi PMO mereka.
              </Text>
            </View>
          </View>

          {invite ? (
            <View style={styles.inviteBox}>
              <Text style={styles.inviteCodeLabel}>KODE REFERRAL ANDA</Text>
              <Text style={styles.inviteCodeValue}>{invite.invite_code}</Text>

              {inviteQrPayload ? (
                <View style={styles.qrFrame}>
                  <QRCode
                    value={inviteQrPayload}
                    size={176}
                    color="#0F172A"
                    backgroundColor="#FFFFFF"
                  />
                </View>
              ) : null}

              <Pressable
                onPress={() => void handleRegenerateInvite()}
                disabled={isRegenerating}
                accessibilityRole="button"
                style={styles.secondaryButton}
              >
                {isRegenerating ? (
                  <ActivityIndicator size="small" color="#0F766E" />
                ) : (
                  <RefreshCw size={18} color="#0F766E" />
                )}
                <Text style={styles.secondaryButtonText}>Buat Kode Baru</Text>
              </Pressable>
            </View>
          ) : null}
        </View>

        {/* Link PMO via Scanner or Email */}
        <View style={styles.card}>
          <View style={styles.rowGap}>
            <View style={styles.iconSquareTeal}>
              <UserPlus size={22} color="#0F766E" />
            </View>
            <View style={styles.flex}>
              <Text style={styles.sectionTitle}>Tambah PMO Langsung</Text>
              <Text style={styles.bodyText}>
                Pindai QR Akun PMO atau ketik email akun PMO yang sudah
                terdaftar.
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
            ]}
          >
            <QrCode size={22} color="#FFFFFF" />
            <Text style={styles.scanButtonText}>Pindai QR Akun PMO</Text>
          </Pressable>

          <View style={styles.formGroup}>
            <Text style={styles.inputLabel}>Email atau Payload QR PMO</Text>
            <TextInput
              value={pmoIdentifier}
              onChangeText={setPmoIdentifier}
              placeholder="keluarga@email.com"
              placeholderTextColor="#64748B"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.input}
            />
          </View>

          <View style={styles.formGroup}>
            <Text style={styles.inputLabel}>
              Label Hubungan (Opsional)
            </Text>
            <TextInput
              value={relationshipLabel}
              onChangeText={setRelationshipLabel}
              placeholder="Contoh: Istri, Anak, atau Kader"
              placeholderTextColor="#64748B"
              style={styles.input}
            />
          </View>

          <Pressable
            onPress={() => void handleLinkByInput()}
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
            <Text style={styles.outlineTealButtonText}>Tautkan Akun PMO</Text>
          </Pressable>
        </View>

        {/* Active Linked PMOs List */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            Pendamping PMO Aktif ({linkedPmos.length})
          </Text>

          {linkedPmos.length === 0 ? (
            <View style={styles.emptyNotice}>
              <Text style={styles.bodyText}>
                Belum ada PMO yang ditautkan. Bagikan kode undangan di atas atau
                pindai QR akun PMO keluarga Anda.
              </Text>
            </View>
          ) : (
            <View style={styles.pmoList}>
              {linkedPmos.map(({ link, pmoProfile }) => {
                const displayName = pmoProfile?.full_name || 'Pendamping PMO';
                const isRevoking = revokingLinkId === link.id;

                return (
                  <View key={link.id} style={styles.pmoItemCard}>
                    <View style={styles.pmoItemHeader}>
                      <View style={styles.flex}>
                        <Text style={styles.pmoName}>{displayName}</Text>
                        {link.relationship_label ? (
                          <Text style={styles.pmoRelation}>
                            {link.relationship_label}
                          </Text>
                        ) : null}
                      </View>
                      <View style={styles.activePill}>
                        <Text style={styles.activePillText}>Aktif</Text>
                      </View>
                    </View>

                    {pmoProfile?.email ? (
                      <View style={styles.metaLine}>
                        <Mail size={15} color="#475569" />
                        <Text style={styles.metaText}>{pmoProfile.email}</Text>
                      </View>
                    ) : null}
                    {pmoProfile?.phone ? (
                      <View style={styles.metaLine}>
                        <Phone size={15} color="#475569" />
                        <Text style={styles.metaText}>{pmoProfile.phone}</Text>
                      </View>
                    ) : null}

                    <Pressable
                      onPress={() => confirmRevokePmo(link.id, displayName)}
                      disabled={isRevoking}
                      accessibilityRole="button"
                      style={styles.revokeButton}
                    >
                      {isRevoking ? (
                        <ActivityIndicator size="small" color="#991B1B" />
                      ) : (
                        <ShieldOff size={18} color="#991B1B" />
                      )}
                      <Text style={styles.revokeButtonText}>Cabut Akses</Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Camera QR Scanner Modal */}
      <Modal
        visible={isScannerOpen}
        animationType="slide"
        onRequestClose={() => setIsScannerOpen(false)}
      >
        <SafeAreaView style={styles.scannerSafeArea} edges={['top', 'bottom']}>
          <View style={styles.scannerHeader}>
            <Text style={styles.scannerTitle}>Pindai QR Akun PMO</Text>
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
                Arahkan kamera ke kode QR pada menu Akun PMO di perangkat
                pendamping Anda.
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
    marginTop: 2,
    fontSize: 14,
    color: '#334155',
    lineHeight: 21,
  },
  inviteBox: {
    backgroundColor: '#F0FDFA',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#99F6E4',
    padding: 16,
    alignItems: 'center',
    gap: 12,
  },
  inviteCodeLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F766E',
    letterSpacing: 0.6,
  },
  inviteCodeValue: {
    fontSize: 32,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: 4,
  },
  qrFrame: {
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  secondaryButton: {
    minHeight: 48,
    width: '100%',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#0F766E',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  secondaryButtonText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F766E',
  },
  scanButton: {
    minHeight: 54,
    borderRadius: 14,
    backgroundColor: '#0F766E',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  scanButtonPressed: {
    backgroundColor: '#115E59',
  },
  scanButtonText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  formGroup: {
    gap: 6,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  input: {
    minHeight: 50,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    fontSize: 16,
    color: '#0F172A',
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
  },
  outlineTealButtonText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F766E',
  },
  disabledButton: {
    opacity: 0.7,
  },
  emptyNotice: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 14,
  },
  pmoList: {
    gap: 12,
  },
  pmoItemCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 8,
  },
  pmoItemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  pmoName: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  pmoRelation: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F766E',
  },
  activePill: {
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  activePillText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#166534',
  },
  metaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaText: {
    fontSize: 14,
    color: '#334155',
  },
  revokeButton: {
    marginTop: 4,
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
  revokeButtonText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#991B1B',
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
    fontSize: 19,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  closeScannerButton: {
    minWidth: 48,
    minHeight: 48,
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
    borderRadius: 20,
    borderWidth: 3,
    borderColor: '#5EEAD4',
    backgroundColor: 'transparent',
  },
  scannerFooter: {
    padding: 18,
    backgroundColor: '#0F172A',
  },
  scannerHint: {
    fontSize: 15,
    fontWeight: '600',
    color: '#E2E8F0',
    textAlign: 'center',
    lineHeight: 22,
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
    fontSize: 14,
    fontWeight: '700',
    color: '#991B1B',
  },
});
