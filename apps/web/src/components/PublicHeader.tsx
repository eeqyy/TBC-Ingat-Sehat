import Link from 'next/link';
import { HeartPulse } from 'lucide-react';

export interface PublicHeaderProps {
  activePath?: '/' | '/login' | '/register' | '/about';
}

/** Shared accessible top header for public INGAT OBAT routes. */
export function PublicHeader({ activePath }: PublicHeaderProps) {
  return (
    <header className="border-b border-[#CBD5E1] bg-white">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <Link
          href="/"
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
              Pendamping Pengobatan TBC
            </span>
          </span>
        </Link>

        <nav aria-label="Navigasi utama" className="flex flex-wrap items-center gap-2">
          <Link
            href="/about"
            aria-current={activePath === '/about' ? 'page' : undefined}
            className={`inline-flex min-h-[48px] items-center rounded-xl px-4 text-sm font-semibold transition-colors ${
              activePath === '/about'
                ? 'bg-[#F0FDFA] text-[#0F766E] ring-1 ring-[#0F766E]'
                : 'text-[#0F172A] hover:bg-[#F0FDFA] hover:text-[#0F766E]'
            }`}
          >
            Tentang & Disclaimer
          </Link>
          <Link
            href="/login"
            aria-current={activePath === '/login' ? 'page' : undefined}
            className={`inline-flex min-h-[48px] items-center rounded-xl px-4 text-sm font-semibold transition-colors ${
              activePath === '/login'
                ? 'bg-[#0F766E] text-white'
                : 'border border-[#0F766E] text-[#0F766E] hover:bg-[#F0FDFA]'
            }`}
          >
            Masuk
          </Link>
          <Link
            href="/register"
            aria-current={activePath === '/register' ? 'page' : undefined}
            className={`inline-flex min-h-[48px] items-center rounded-xl px-4 text-sm font-semibold transition-colors ${
              activePath === '/register'
                ? 'bg-[#115E59] text-white'
                : 'bg-[#0F766E] text-white hover:bg-[#115E59]'
            }`}
          >
            Daftar Akun
          </Link>
        </nav>
      </div>
    </header>
  );
}
