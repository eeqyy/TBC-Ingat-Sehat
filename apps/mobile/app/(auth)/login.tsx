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
import { Eye, EyeOff, LogIn } from 'lucide-react-native';
import { getInitialRouteForRole, isUserRole } from '@/lib/routing';
import {
  getMobileSupabaseConfigError,
  hasMobileSupabaseEnv,
  mobileSupabase,
} from '@/lib/supabase';

function mapLoginErrorMessage(rawMessage: string): string {
  const lower = rawMessage.toLowerCase();
  if (
    lower.includes('invalid login credentials') ||
    lower.includes('invalid_credentials')
  ) {
    return 'Email atau kata sandi belum sesuai. Silakan periksa kembali.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Akun email ini belum aktif. Silakan hubungi petugas atau admin.';
  }
  return (
    rawMessage || 'Gagal masuk ke akun. Silakan coba beberapa saat lagi.'
  );
}

export default function LoginScreen() {
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const configError = getMobileSupabaseConfigError();

  async function handleLogin() {
    setErrorMessage(null);

    if (!hasMobileSupabaseEnv()) {
      setErrorMessage(
        configError ?? 'Konfigurasi Supabase belum tersedia di aplikasi.',
      );
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !normalizedEmail.includes('@')) {
      setErrorMessage('Masukkan alamat email yang valid.');
      return;
    }
    if (!password) {
      setErrorMessage('Masukkan kata sandi akun Anda.');
      return;
    }

    setIsSubmitting(true);
    let hasSignedIn = false;
    try {
      const { data, error } = await mobileSupabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });

      if (error || !data.user) {
        setErrorMessage(
          mapLoginErrorMessage(error?.message ?? 'Gagal masuk ke akun.'),
        );
        return;
      }

      hasSignedIn = true;

      const { data: profile, error: profileError } = await mobileSupabase
        .from('profiles')
        .select('role')
        .eq('id', data.user.id)
        .maybeSingle();

      if (profileError || !profile || !isUserRole(profile.role)) {
        try {
          await mobileSupabase.auth.signOut();
        } catch {
          // Best-effort cleanup so no orphan session remains in AsyncStorage.
        }
        setErrorMessage(
          'Peran akun belum dapat dimuat. Silakan hubungi petugas Puskesmas atau admin.',
        );
        return;
      }

      router.replace(getInitialRouteForRole(profile.role) as Href);
    } catch (err) {
      if (hasSignedIn) {
        try {
          await mobileSupabase.auth.signOut();
        } catch {
          // Best-effort cleanup so no orphan session remains in AsyncStorage.
        }
      }
      const message =
        err instanceof Error
          ? err.message
          : 'Terjadi gangguan jaringan saat masuk. Silakan coba lagi.';
      setErrorMessage(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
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
              <Text style={styles.brandTag}>Pulih : Literasi & Informasi Harian</Text>
              <Text style={styles.title}>Masuk ke Akun Anda</Text>
              <Text style={styles.subtitle}>
                Satu akun untuk Dokter, Pasien, dan PMO di Web maupun Mobile.
              </Text>
            </View>

            {configError ? (
              <View style={styles.alertBox} accessibilityRole="alert">
                <Text style={styles.alertText}>{configError}</Text>
              </View>
            ) : null}

            {errorMessage ? (
              <View style={styles.alertBox} accessibilityRole="alert">
                <Text style={styles.alertText}>{errorMessage}</Text>
              </View>
            ) : null}

            <View style={styles.formGroup}>
              <Text style={styles.label}>Email</Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="contoh@email.com"
                placeholderTextColor="#64748B"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                returnKeyType="next"
                accessibilityLabel="Email"
                style={styles.input}
              />
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>Kata Sandi</Text>
              <View style={styles.passwordWrapper}>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Masukkan kata sandi"
                  placeholderTextColor="#64748B"
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="password"
                  textContentType="password"
                  returnKeyType="done"
                  onSubmitEditing={() => void handleLogin()}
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
            </View>

            <Pressable
              onPress={() => void handleLogin()}
              disabled={isSubmitting}
              accessibilityRole="button"
              accessibilityLabel="Masuk ke Akun"
              style={({ pressed }) => [
                styles.submitButton,
                pressed && styles.submitButtonPressed,
                isSubmitting && styles.disabledButton,
              ]}
            >
              {isSubmitting ? (
                <>
                  <ActivityIndicator size="small" color="#FFFFFF" />
                  <Text style={styles.submitButtonText}>
                    Memeriksa Akun...
                  </Text>
                </>
              ) : (
                <>
                  <LogIn size={20} color="#FFFFFF" />
                  <Text style={styles.submitButtonText}>Masuk ke Akun</Text>
                </>
              )}
            </Pressable>

            <View style={styles.footerLinks}>
              <Text style={styles.footerPrompt}>
                Belum punya akun Pasien atau PMO?
              </Text>
              <Pressable
                onPress={() => router.push('/(auth)/register' as Href)}
                accessibilityRole="link"
                style={styles.secondaryLinkButton}
              >
                <Text style={styles.linkText}>Daftar Sekarang</Text>
              </Pressable>

              <Pressable
                onPress={() => router.push('/about' as Href)}
                accessibilityRole="link"
                style={styles.aboutLinkButton}
              >
                <Text style={styles.aboutLinkText}>
                  Lihat Disclaimer Medis & Kredit Tim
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
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 18,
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
  brandTag: {
    color: '#0F766E',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  title: {
    color: '#0F172A',
    fontSize: 24,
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
