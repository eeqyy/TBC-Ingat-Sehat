'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Info, Loader2, LogOut } from 'lucide-react';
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
    <div className="flex min-h-screen flex-col bg-paper text-ink">
      <header className="border-b border-rule bg-surface-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Link
            href="/doctor"
            className="flex min-h-[48px] items-center gap-3 rounded-input px-2 py-1 text-ink transition-colors hover:bg-paper-2"
          >
            <img
              src="/brand/pulih-ikon.svg"
              alt="Logo Pulih"
              width={40}
              height={40}
              className="h-10 w-10 shrink-0 rounded-[10px]"
            />
            <span className="flex flex-col leading-tight">
              <span className="font-display text-lg font-extrabold tracking-tight text-accent">
                Pulih
              </span>
              <span className="text-xs font-medium text-muted">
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
              className="inline-flex min-h-[48px] items-center gap-2 rounded-input px-4 text-sm font-semibold text-ink transition-colors hover:bg-paper-2 hover:text-accent-deep"
            >
              <Info className="h-4 w-4" aria-hidden="true" />
              <span>Tentang & Disclaimer</span>
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              disabled={isLoggingOut}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-input border border-rule bg-surface-card px-4 text-sm font-bold text-ink transition-colors hover:border-accent hover:bg-paper-2 hover:text-accent-deep disabled:opacity-70"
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
