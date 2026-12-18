import Link from 'next/link';
import { HeartPulse } from 'lucide-react';

export interface PublicHeaderProps {
  activePath?: '/' | '/login' | '/register' | '/about';
}

/** Shared accessible top header for public INGAT OBAT routes (Hallmark Dose chrome). */
export function PublicHeader({ activePath }: PublicHeaderProps) {
  return (
    <header className="relative z-10 border-b border-rule bg-paper/95">
      <div className="dose-shell flex flex-wrap items-center justify-between gap-4 py-4">
        <Link
          href="/"
          className="inline-flex min-h-[48px] items-center gap-3 rounded-input px-1 text-ink transition-colors hover:text-accent-deep"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-input bg-accent text-accent-ink">
            <HeartPulse className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="flex flex-col leading-tight">
            <span className="font-display text-lg font-bold tracking-tight text-ink">
              INGAT OBAT
            </span>
            <span className="text-xs font-medium text-muted">
              Pendamping pengobatan TBC
            </span>
          </span>
        </Link>

        <nav aria-label="Navigasi utama" className="flex flex-wrap items-center gap-2">
          <Link
            href="/about"
            aria-current={activePath === '/about' ? 'page' : undefined}
            className={`dose-nav-link ${
              activePath === '/about' ? 'dose-nav-link--active' : ''
            }`}
          >
            Tentang & Disclaimer
          </Link>
          <Link
            href="/login"
            aria-current={activePath === '/login' ? 'page' : undefined}
            className={`dose-nav-link ${
              activePath === '/login' ? 'dose-nav-link--active' : ''
            }`}
          >
            Masuk
          </Link>
          <Link
            href="/register"
            aria-current={activePath === '/register' ? 'page' : undefined}
            className="dose-btn dose-btn-primary !min-h-[44px] !px-4 !text-sm"
          >
            Daftar Akun
          </Link>
        </nav>
      </div>
    </header>
  );
}
