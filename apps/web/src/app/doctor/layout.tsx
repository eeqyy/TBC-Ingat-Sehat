'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { HeartPulse, Info, Loader2, LogOut } from 'lucide-react';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';

export default function DoctorLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  async function handleLogout() {
    setIsLoggingOut(true);
    try {
      const supabase = createBrowserSupabaseClient();
      await supabase.auth.signOut();
      router.replace('/login');
      router.refresh();
    } finally {
      setIsLoggingOut(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-[#0F172A]">
      <header className="border-b border-[#CBD5E1] bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Link
            href="/doctor"
            className="flex min-h-[48px] items-center gap-3 rounded-xl px-2 py-1 text-[#0F172A] hover:bg-[#F0FDFA]"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F766E] text-white">
              <HeartPulse className="h-6 w-6" aria-hidden="true" />
            </span>
            <span className="flex flex-col leading-tight">
              <span className="text-lg font-extrabold tracking-tight text-[#0F766E]">
                INGAT OBAT
              </span>
              <span className="text-xs font-medium text-[#334155]">
                Dashboard Dokter & Petugas Puskesmas
              </span>
            </span>
          </Link>

          <nav
            aria-label="Navigasi dokter"
            className="flex flex-wrap items-center gap-2"
          >
            <Link
              href="/about"
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl px-4 text-sm font-semibold text-[#0F172A] transition-colors hover:bg-[#F0FDFA] hover:text-[#0F766E]"
            >
              <Info className="h-4 w-4" aria-hidden="true" />
              <span>Tentang & Disclaimer</span>
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              disabled={isLoggingOut}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 text-sm font-bold text-[#0F172A] transition-colors hover:border-[#0F766E] hover:bg-[#F0FDFA] hover:text-[#0F766E] disabled:opacity-70"
            >
              {isLoggingOut ? (
                <>
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                  <span>Keluar...</span>
                </>
              ) : (
                <>
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>Keluar</span>
                </>
              )}
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {children}
      </main>
    </div>
  );
}
