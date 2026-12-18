import { useEffect } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { hasMobileSupabaseEnv, mobileSupabase } from '@/lib/supabase';

export default function RootLayout() {
  useEffect(() => {
    if (!hasMobileSupabaseEnv()) {
      return;
    }

    const handleAppStateChange = (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        mobileSupabase.auth.startAutoRefresh();
      } else {
        mobileSupabase.auth.stopAutoRefresh();
      }
    };

    if (AppState.currentState === 'active') {
      mobileSupabase.auth.startAutoRefresh();
    }

    const subscription = AppState.addEventListener(
      'change',
      handleAppStateChange,
    );

    return () => {
      subscription.remove();
      mobileSupabase.auth.stopAutoRefresh();
    };
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: '#F8FAFC' },
        }}
      />
    </SafeAreaProvider>
  );
}
