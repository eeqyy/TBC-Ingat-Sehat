import { createBrowserClient } from '@supabase/ssr';
import type { IngatObatSupabaseClient } from '@ingat-obat/shared';
import { getSupabaseEnv } from './env';

/** Creates a browser-side Supabase client persisted via SSR-compatible cookies. */
export function createBrowserSupabaseClient(): IngatObatSupabaseClient {
  const { url, anonKey } = getSupabaseEnv();
  return createBrowserClient(url, anonKey);
}
