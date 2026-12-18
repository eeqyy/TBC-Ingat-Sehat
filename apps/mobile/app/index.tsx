import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { type Href, useRouter } from 'expo-router';
import { getInitialRouteForRole, isUserRole } from '@/lib/routing';
import { hasMobileSupabaseEnv, mobileSupabase } from '@/lib/supabase';

export default function EntryGateScreen() {
  const router = useRouter();

  useEffect(() => {
    let isMounted = true;

    async function resolveInitialRoute() {
      if (!hasMobileSupabaseEnv()) {
        if (isMounted) {
          router.replace(getInitialRouteForRole(null) as Href);
        }
        return;
      }

      try {
        const {
          data: { session },
        } = await mobileSupabase.auth.getSession();

        if (!session?.user) {
          if (isMounted) {
            router.replace(getInitialRouteForRole(null) as Href);
          }
          return;
        }

        const { data: profile, error } = await mobileSupabase
          .from('profiles')
          .select('role')
          .eq('id', session.user.id)
          .maybeSingle();

        const resolvedRole =
          !error && profile && isUserRole(profile.role) ? profile.role : null;

        if (isMounted) {
          router.replace(getInitialRouteForRole(resolvedRole) as Href);
        }
      } catch {
        if (isMounted) {
          router.replace(getInitialRouteForRole(null) as Href);
        }
      }
    }

    void resolveInitialRoute();

    return () => {
      isMounted = false;
    };
  }, [router]);

  return (
    <View style={styles.container}>
      <View style={styles.badge}>
        <Text style={styles.badgeText}>INGAT OBAT</Text>
      </View>
      <ActivityIndicator size="large" color="#0F766E" style={styles.spinner} />
      <Text style={styles.title}>Memuat Akun Anda...</Text>
      <Text style={styles.subtitle}>
        Menyiapkan halaman sesuai peran Pasien atau PMO
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 24,
  },
  badge: {
    backgroundColor: '#F0FDFA',
    borderColor: '#99F6E4',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  badgeText: {
    color: '#0F766E',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  spinner: {
    marginTop: 24,
  },
  title: {
    marginTop: 16,
    color: '#0F172A',
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
  },
  subtitle: {
    marginTop: 6,
    color: '#334155',
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
  },
});
