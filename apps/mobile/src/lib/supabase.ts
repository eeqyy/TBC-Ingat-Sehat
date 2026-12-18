import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createIngatObatClient,
  type IngatObatSupabaseClient,
} from '@ingat-obat/shared';

const supabaseUrl = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').trim();
const supabaseAnonKey = (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();

const PLACEHOLDER_URL = 'https://your-project-ref.supabase.co';
const PLACEHOLDER_KEY = 'your-supabase-anon-key';

/** Returns true when valid Expo public Supabase credentials are configured. */
export function hasMobileSupabaseEnv(): boolean {
  return (
    supabaseUrl.length > 0 &&
    supabaseAnonKey.length > 0 &&
    supabaseUrl !== PLACEHOLDER_URL &&
    supabaseAnonKey !== PLACEHOLDER_KEY
  );
}

/** Returns a human-readable setup error message when Supabase env vars are missing. */
export function getMobileSupabaseConfigError(): string | null {
  if (hasMobileSupabaseEnv()) {
    return null;
  }
  return 'Konfigurasi Supabase belum lengkap. Isi EXPO_PUBLIC_SUPABASE_URL dan EXPO_PUBLIC_SUPABASE_ANON_KEY pada file apps/mobile/.env.';
}

/** Shared Supabase client persisted via AsyncStorage for Expo Go and EAS Android builds. */
export const mobileSupabase: IngatObatSupabaseClient = createIngatObatClient(
  hasMobileSupabaseEnv() ? supabaseUrl : 'https://placeholder.supabase.co',
  hasMobileSupabaseEnv() ? supabaseAnonKey : 'placeholder-anon-key',
  {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  },
);
