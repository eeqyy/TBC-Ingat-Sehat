import { createServerClient } from '@supabase/ssr';
import type { IngatObatSupabaseClient } from '@ingat-obat/shared';
import { cookies } from 'next/headers';
import { getSupabaseEnv } from './env';

/** Creates a request-scoped Supabase Server Client wired to Next.js cookies. */
export async function createServerSupabaseClient(): Promise<IngatObatSupabaseClient> {
  const { url, anonKey } = getSupabaseEnv();
  const cookieStore = await cookies();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components cannot mutate response headers; middleware handles session refresh.
        }
      },
    },
  });
}
