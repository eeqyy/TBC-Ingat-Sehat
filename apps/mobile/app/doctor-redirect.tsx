import { useState } from 'react';
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { type Href, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ExternalLink, LogOut, Stethoscope } from 'lucide-react-native';
import { getWebDoctorDashboardUrl } from '@/lib/routing';
import { hasMobileSupabaseEnv, mobileSupabase } from '@/lib/supabase';

export default function DoctorRedirectScreen() {
  const router = useRouter();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const webDoctorUrl = getWebDoctorDashboardUrl();

  async function handleOpenWebPortal() {
    setErrorMessage(null);
    try {
      const supported = await Linking.canOpenURL(webDoctorUrl);
      if (!supported) {
        setErrorMessage(
          `Peramban tidak dapat membuka tautan otomatis. Silakan kunjungi: ${webDoctorUrl}`,
        );
        return;
      }
      await Linking.openURL(webDoctorUrl);
    } catch {
      setErrorMessage(
        `Gagal membuka browser. Silakan buka alamat ini secara manual: ${webDoctorUrl}`,
      );
    }
  }

  async function handleSignOut() {
    setErrorMessage(null);
    setIsSigningOut(true);
    try {
      if (hasMobileSupabaseEnv()) {
        await mobileSupabase.auth.signOut();
      }
      router.replace('/(auth)/login' as Href);
    } catch {
      setErrorMessage('Gagal keluar dari akun. Silakan coba lagi.');
    } finally {
      setIsSigningOut(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.card}>
          <View style={styles.iconContainer}>
            <Stethoscope size={36} color="#0F766E" />
          </View>

          <Text style={styles.title}>Dashboard Dokter Tersedia di Web</Text>
          <Text style={styles.description}>
            Aplikasi Android INGAT OBAT dirancang khusus untuk Pasien dan
            Keluarga (PMO). Untuk mencari data pasien, mengatur jadwal pengobatan
            2 fase, dan memantau laporan kepatuhan klinik, silakan gunakan Portal
            Web Dokter melalui browser.
          </Text>

          <View style={styles.urlBox}>
            <Text style={styles.urlLabel}>Alamat Portal Dokter:</Text>
            <Text style={styles.urlValue} selectable>
              {webDoctorUrl}
            </Text>
          </View>

          {errorMessage ? (
            <View style={styles.alertBox} accessibilityRole="alert">
              <Text style={styles.alertText}>{errorMessage}</Text>
            </View>
          ) : null}

          <Pressable
            onPress={() => void handleOpenWebPortal()}
            accessibilityRole="button"
            accessibilityLabel="Buka Web Dashboard Dokter di browser"
            style={({ pressed }) => [
              styles.primaryButton,
              pressed && styles.primaryButtonPressed,
            ]}
          >
            <ExternalLink size={20} color="#FFFFFF" />
            <Text style={styles.primaryButtonText}>
              Buka Web Dashboard Dokter
            </Text>
          </Pressable>

          <Pressable
            onPress={() => void handleSignOut()}
            disabled={isSigningOut}
            accessibilityRole="button"
            accessibilityLabel="Keluar dari akun dokter"
            style={({ pressed }) => [
              styles.secondaryButton,
              pressed && styles.secondaryButtonPressed,
              isSigningOut && styles.disabledButton,
            ]}
          >
            <LogOut size={20} color="#0F172A" />
            <Text style={styles.secondaryButtonText}>
              {isSigningOut ? 'Sedang Keluar...' : 'Keluar & Ganti Akun'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => router.push('/about' as Href)}
            accessibilityRole="link"
            style={styles.aboutLink}
          >
            <Text style={styles.aboutLinkText}>
              Lihat Disclaimer Medis & Kredit Tim
            </Text>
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
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: 24,
    alignItems: 'center',
  },
  iconContainer: {
    width: 72,
    height: 72,
    borderRadius: 20,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  title: {
    color: '#0F172A',
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
    lineHeight: 28,
  },
  description: {
    marginTop: 12,
    color: '#334155',
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
  },
  urlBox: {
    marginTop: 16,
    width: '100%',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
  },
  urlLabel: {
    color: '#334155',
    fontSize: 13,
    fontWeight: '600',
  },
  urlValue: {
    marginTop: 4,
    color: '#0F766E',
    fontSize: 15,
    fontWeight: '700',
  },
  alertBox: {
    marginTop: 14,
    width: '100%',
    backgroundColor: '#FFFBEB',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#D97706',
    padding: 14,
  },
  alertText: {
    color: '#92400E',
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
  },
  primaryButton: {
    marginTop: 20,
    minHeight: 56,
    width: '100%',
    borderRadius: 16,
    backgroundColor: '#0F766E',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 18,
  },
  primaryButtonPressed: {
    backgroundColor: '#115E59',
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  secondaryButton: {
    marginTop: 12,
    minHeight: 52,
    width: '100%',
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 18,
  },
  secondaryButtonPressed: {
    backgroundColor: '#F8FAFC',
  },
  disabledButton: {
    opacity: 0.65,
  },
  secondaryButtonText: {
    color: '#0F172A',
    fontSize: 16,
    fontWeight: '700',
  },
  aboutLink: {
    marginTop: 16,
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  aboutLinkText: {
    color: '#0F766E',
    fontSize: 15,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
});
