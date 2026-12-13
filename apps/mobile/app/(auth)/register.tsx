import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { type Href, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  publicRegisterSchema,
  type AudioLanguage,
  type PublicSignupRole,
} from '@ingat-obat/shared';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  UserPlus,
} from 'lucide-react-native';
import { getInitialRouteForRole } from '@/lib/routing';
import {
  getMobileSupabaseConfigError,
  hasMobileSupabaseEnv,
  mobileSupabase,
} from '@/lib/supabase';

type FieldErrors = Partial<
  Record<
    | 'role'
    | 'full_name'
    | 'email'
    | 'phone'
    | 'nik'
    | 'password'
    | 'preferred_language',
    string
  >
>;

function mapSignUpErrorMessage(rawMessage: string): string {
  const lower = rawMessage.toLowerCase();
  if (lower.includes('already registered') || lower.includes('already exists')) {
    return 'Email ini sudah terdaftar. Silakan masuk melalui halaman Masuk.';
  }
  if (
    lower.includes('nik') &&
    (lower.includes('unique') || lower.includes('duplicate'))
  ) {
    return 'NIK ini sudah terdaftar pada akun lain. Periksa kembali atau hubungi petugas Puskesmas.';
  }
  if (lower.includes('nik')) {
    return 'NIK pasien wajib diisi tepat 16 digit angka.';
  }
  return rawMessage || 'Pendaftaran belum berhasil. Silakan periksa data Anda.';
}

export default function RegisterScreen() {
  const router = useRouter();

  const [role, setRole] = useState<PublicSignupRole>('patient');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [nik, setNik] = useState('');
  const [preferredLanguage, setPreferredLanguage] =
    useState<AudioLanguage>('id');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  const configError = getMobileSupabaseConfigError();

  function handleRoleChange(nextRole: PublicSignupRole) {
    setRole(nextRole);
    setFieldErrors((prev) => ({ ...prev, nik: undefined, role: undefined }));
    setSubmitError(null);
  }

  function handleBackToLogin() {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/(auth)/login' as Href);
  }

  async function handleSubmit() {
    setSubmitError(null);
    setFieldErrors({});

    if (!hasMobileSupabaseEnv()) {
      setSubmitError(
        configError ?? 'Konfigurasi Supabase belum tersedia di aplikasi.',
      );
      return;
    }

    const parsed = publicRegisterSchema.safeParse({
      role,
      full_name: fullName,
      email,
      password,
      phone,
      nik: role === 'patient' ? nik : null,
      preferred_language: preferredLanguage,
    });

    if (!parsed.success) {
      const nextErrors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (typeof key === 'string' && !(key in nextErrors)) {
          nextErrors[key as keyof FieldErrors] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      setSubmitError(
        'Mohon periksa kembali data yang ditandai pada formulir di bawah ini.',
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const normalizedEmail = parsed.data.email.toLowerCase();
      const { data, error } = await mobileSupabase.auth.signUp({
        email: normalizedEmail,
        password: parsed.data.password,
        options: {
          data: {
            role: parsed.data.role,
            full_name: parsed.data.full_name,
            phone: parsed.data.phone,
            nik:
              parsed.data.role === 'patient' ? (parsed.data.nik ?? null) : null,
            preferred_language: parsed.data.preferred_language,
          },
        },
      });

      if (error) {
        setSubmitError(mapSignUpErrorMessage(error.message));
        return;
      }

      if (!data.session) {
        const signInResult = await mobileSupabase.auth.signInWithPassword({
          email: normalizedEmail,
          password: parsed.data.password,
        });
        if (signInResult.error) {
          setSubmitError(
            'Akun berhasil dibuat, namun sesi otomatis belum siap. Silakan masuk melalui halaman Masuk.',
          );
          return;
        }
      }

      router.replace(getInitialRouteForRole(parsed.data.role) as Href);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Terjadi gangguan jaringan saat mendaftar. Silakan coba lagi.';
      setSubmitError(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <Pressable
          onPress={handleBackToLogin}
          accessibilityRole="button"
          accessibilityLabel="Kembali ke halaman Masuk"
          style={({ pressed }) => [
            styles.backButton,
            pressed && styles.backButtonPressed,
          ]}
        >
          <ArrowLeft size={20} color="#0F766E" />
          <Text style={styles.backButtonText}>Kembali</Text>
        </Pressable>
        <Text style={styles.topBarTitle}>Daftar Akun</Text>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.card}>
            <View style={styles.heroBox}>
              <Text style={styles.title}>Daftar Akun INGAT OBAT</Text>
              <Text style={styles.subtitle}>
                Pilih peran Anda sebagai Pasien atau PMO (Keluarga/Pendamping).
                Akun langsung aktif tanpa perlu verifikasi email.
              </Text>
            </View>

            {configError ? (
              <View style={styles.alertBox} accessibilityRole="alert">
                <Text style={styles.alertText}>{configError}</Text>
              </View>
            ) : null}

            {submitError ? (
              <View style={styles.alertBox} accessibilityRole="alert">
                <Text style={styles.alertText}>{submitError}</Text>
              </View>
            ) : null}

            <View style={styles.formGroup}>
              <Text style={styles.label}>Daftar Sebagai</Text>
              <View style={styles.roleList} accessibilityRole="radiogroup">
                <Pressable
                  onPress={() => handleRoleChange('patient')}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: role === 'patient' }}
                  style={[
                    styles.roleCard,
                    role === 'patient' && styles.roleCardSelected,
                  ]}
                >
                  <View style={styles.roleHeader}>
                    <Text style={styles.roleTitle}>Pasien</Text>
                    {role === 'patient' ? (
                      <CheckCircle2 size={20} color="#15803D" />
                    ) : null}
                  </View>
                  <Text style={styles.roleDesc}>
                    Pasien yang menjalani pengobatan TBC harian
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => handleRoleChange('pmo')}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: role === 'pmo' }}
                  style={[
                    styles.roleCard,
                    role === 'pmo' && styles.roleCardSelected,
                  ]}
                >
                  <View style={styles.roleHeader}>
                    <Text style={styles.roleTitle}>PMO (Pendamping)</Text>
                    {role === 'pmo' ? (
                      <CheckCircle2 size={20} color="#15803D" />
                    ) : null}
                  </View>
                  <Text style={styles.roleDesc}>
                    Keluarga atau kerabat Pengawas Minum Obat
                  </Text>
                </Pressable>
              </View>
              <Text style={styles.helperNote}>
                Akun dokter dan petugas Puskesmas dikelola langsung oleh admin
                klinik melalui halaman Masuk.
              </Text>
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>Nama Lengkap</Text>
              <TextInput
                value={fullName}
                onChangeText={setFullName}
                placeholder="Nama sesuai KTP"
                placeholderTextColor="#64748B"
                autoComplete="name"
                textContentType="name"
                accessibilityLabel="Nama Lengkap"
                style={styles.input}
              />
              {fieldErrors.full_name ? (
                <Text style={styles.fieldError}>{fieldErrors.full_name}</Text>
              ) : null}
            </View>

            {role === 'patient' ? (
              <View style={styles.nikSection}>
                <Text style={styles.label}>NIK (16 digit)</Text>
                <TextInput
                  value={nik}
                  onChangeText={(text) => setNik(text.replace(/\D/g, ''))}
                  placeholder="Contoh: 3205010101800001"
                  placeholderTextColor="#64748B"
                  keyboardType="number-pad"
                  maxLength={16}
                  accessibilityLabel="NIK 16 digit"
                  style={styles.input}
                />
                <Text style={styles.nikHelper}>
                  Digunakan oleh Dokter saat pemeriksaan untuk mencari akun Anda
                  dan mengatur jadwal pengobatan.
                </Text>
                {fieldErrors.nik ? (
                  <Text style={styles.fieldError}>{fieldErrors.nik}</Text>
                ) : null}
              </View>
            ) : null}

            <View style={styles.formGroup}>
              <Text style={styles.label}>Email</Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="nama@email.com"
                placeholderTextColor="#64748B"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                accessibilityLabel="Email"
                style={styles.input}
              />
              {fieldErrors.email ? (
                <Text style={styles.fieldError}>{fieldErrors.email}</Text>
              ) : null}
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>Nomor HP / WhatsApp</Text>
              <TextInput
                value={phone}
                onChangeText={setPhone}
                placeholder="081234567890"
                placeholderTextColor="#64748B"
                keyboardType="phone-pad"
                autoComplete="tel"
                textContentType="telephoneNumber"
                accessibilityLabel="Nomor HP atau WhatsApp"
                style={styles.input}
              />
              {fieldErrors.phone ? (
                <Text style={styles.fieldError}>{fieldErrors.phone}</Text>
              ) : null}
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>Bahasa Pengingat & Suara</Text>
              <View style={styles.languageRow} accessibilityRole="radiogroup">
                <Pressable
                  onPress={() => setPreferredLanguage('id')}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: preferredLanguage === 'id' }}
                  style={[
                    styles.languageChip,
                    preferredLanguage === 'id' && styles.languageChipSelected,
                  ]}
                >
                  <Text
                    style={[
                      styles.languageChipText,
                      preferredLanguage === 'id' &&
                        styles.languageChipTextSelected,
                    ]}
                  >
                    Bahasa Indonesia
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => setPreferredLanguage('su')}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: preferredLanguage === 'su' }}
                  style={[
                    styles.languageChip,
                    preferredLanguage === 'su' && styles.languageChipSelected,
                  ]}
                >
                  <Text
                    style={[
                      styles.languageChipText,
                      preferredLanguage === 'su' &&
                        styles.languageChipTextSelected,
                    ]}
                  >
                    Basa Sunda
                  </Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>Kata Sandi</Text>
              <View style={styles.passwordWrapper}>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Minimal 6 karakter"
                  placeholderTextColor="#64748B"
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="new-password"
                  textContentType="newPassword"
                  accessibilityLabel="Kata Sandi"
                  style={styles.passwordInput}
                />
                <Pressable
                  onPress={() => setShowPassword((prev) => !prev)}
                  accessibilityRole="button"
                  accessibilityLabel={
                    showPassword
                      ? 'Sembunyikan kata sandi'
                      : 'Tampilkan kata sandi'
                  }
                  style={styles.eyeButton}
                >
                  {showPassword ? (
                    <EyeOff size={22} color="#334155" />
                  ) : (
                    <Eye size={22} color="#334155" />
                  )}
                </Pressable>
              </View>
              {fieldErrors.password ? (
                <Text style={styles.fieldError}>{fieldErrors.password}</Text>
              ) : null}
            </View>

            <Pressable
              onPress={() => void handleSubmit()}
              disabled={isSubmitting}
              accessibilityRole="button"
              accessibilityLabel="Buat Akun dan Masuk"
              style={({ pressed }) => [
                styles.submitButton,
                pressed && styles.submitButtonPressed,
                isSubmitting && styles.disabledButton,
              ]}
            >
              {isSubmitting ? (
                <>
                  <ActivityIndicator size="small" color="#FFFFFF" />
                  <Text style={styles.submitButtonText}>Membuat Akun...</Text>
                </>
              ) : (
                <>
                  <UserPlus size={20} color="#FFFFFF" />
                  <Text style={styles.submitButtonText}>
                    Buat Akun & Masuk
                  </Text>
                </>
              )}
            </Pressable>

            <View style={styles.footerLinks}>
              <Text style={styles.footerPrompt}>Sudah punya akun?</Text>
              <Pressable
                onPress={() => router.replace('/(auth)/login' as Href)}
                accessibilityRole="link"
                style={styles.secondaryLinkButton}
              >
                <Text style={styles.linkText}>Masuk di Sini</Text>
              </Pressable>

              <Pressable
                onPress={() => router.push('/about' as Href)}
                accessibilityRole="link"
                style={styles.aboutLinkButton}
              >
                <Text style={styles.aboutLinkText}>
                  Baca Disclaimer Medis & Kredit Tim
                </Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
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
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#CBD5E1',
  },
  backButton: {
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  backButtonPressed: {
    backgroundColor: '#CCFBF1',
  },
  backButtonText: {
    color: '#0F766E',
    fontSize: 15,
    fontWeight: '700',
  },
  topBarTitle: {
    color: '#0F172A',
    fontSize: 16,
    fontWeight: '700',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: 20,
    gap: 16,
  },
  heroBox: {
    backgroundColor: '#F0FDFA',
    borderRadius: 16,
    padding: 16,
    gap: 6,
  },
  title: {
    color: '#0F172A',
    fontSize: 23,
    fontWeight: '800',
  },
  subtitle: {
    color: '#334155',
    fontSize: 15,
    lineHeight: 22,
  },
  alertBox: {
    backgroundColor: '#FFFBEB',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#D97706',
    padding: 14,
  },
  alertText: {
    color: '#92400E',
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 20,
  },
  formGroup: {
    gap: 8,
  },
  label: {
    color: '#0F172A',
    fontSize: 16,
    fontWeight: '700',
  },
  roleList: {
    gap: 10,
  },
  roleCard: {
    minHeight: 72,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    padding: 14,
    gap: 4,
  },
  roleCardSelected: {
    borderColor: '#0F766E',
    backgroundColor: '#F0FDFA',
  },
  roleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  roleTitle: {
    color: '#0F172A',
    fontSize: 17,
    fontWeight: '800',
  },
  roleDesc: {
    color: '#334155',
    fontSize: 14,
    lineHeight: 20,
  },
  helperNote: {
    color: '#334155',
    fontSize: 13,
    lineHeight: 18,
  },
  input: {
    minHeight: 54,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    fontSize: 16,
    color: '#0F172A',
  },
  nikSection: {
    backgroundColor: '#F0FDFA',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#99F6E4',
    padding: 14,
    gap: 8,
  },
  nikHelper: {
    color: '#334155',
    fontSize: 13,
    lineHeight: 19,
  },
  fieldError: {
    color: '#92400E',
    fontSize: 14,
    fontWeight: '700',
  },
  languageRow: {
    flexDirection: 'row',
    gap: 10,
  },
  languageChip: {
    flex: 1,
    minHeight: 52,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  languageChipSelected: {
    borderColor: '#0F766E',
    backgroundColor: '#F0FDFA',
  },
  languageChipText: {
    color: '#334155',
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
  },
  languageChipTextSelected: {
    color: '#0F766E',
  },
  passwordWrapper: {
    minHeight: 54,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
  },
  passwordInput: {
    flex: 1,
    minHeight: 52,
    paddingLeft: 16,
    paddingRight: 8,
    fontSize: 16,
    color: '#0F172A',
  },
  eyeButton: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
  },
  submitButton: {
    marginTop: 4,
    minHeight: 56,
    borderRadius: 16,
    backgroundColor: '#0F766E',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 18,
  },
  submitButtonPressed: {
    backgroundColor: '#115E59',
  },
  disabledButton: {
    opacity: 0.7,
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
  },
  footerLinks: {
    marginTop: 4,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingTop: 16,
    alignItems: 'center',
    gap: 6,
  },
  footerPrompt: {
    color: '#334155',
    fontSize: 15,
  },
  secondaryLinkButton: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  linkText: {
    color: '#0F766E',
    fontSize: 16,
    fontWeight: '800',
    textDecorationLine: 'underline',
  },
  aboutLinkButton: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  aboutLinkText: {
    color: '#0F766E',
    fontSize: 14,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
});
