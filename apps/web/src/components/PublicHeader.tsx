'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Menu, X } from 'lucide-react';

export interface PublicHeaderProps {
  activePath?: '/' | '/login' | '/register' | '/about';
}

/** Shared accessible top header for Pulih public routes with mobile menu drawer. */
export function PublicHeader({ activePath }: PublicHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [menuOpen]);

  const homePrefix = activePath === '/' ? '' : '/';

  return (
    <header className="sticky top-0 z-30 border-b border-rule bg-paper">
      <div className="pulih-shell flex items-center justify-between gap-4 py-3.5">
        <Link
          href="/"
          className="pulih-brand-link inline-flex min-h-[48px] items-center gap-3 rounded-input px-1 text-ink transition-colors hover:text-accent-deep"
        >
          <img
            src="/brand/pulih-ikon.svg"
            alt="Logo Pulih"
            width={40}
            height={40}
            fetchPriority="high"
            className="pulih-brand-logo h-10 w-10 shrink-0 rounded-[10px]"
          />
          <span className="flex flex-col leading-tight">
            <span className="font-display text-xl font-extrabold tracking-tight text-accent">
              Pulih
            </span>
            <span className="text-xs font-medium text-muted">
              Literasi & Informasi Harian TBC
            </span>
          </span>
        </Link>

        {/* Desktop navigation */}
        <nav
          aria-label="Navigasi utama"
          className="hidden items-center gap-1 lg:flex"
        >
          <a href={`${homePrefix}#edukasi-tbc`} className="pulih-nav-link">
            Terapi 180 Hari
          </a>
          <a href={`${homePrefix}#cara-kerja`} className="pulih-nav-link">
            Alur 3 Peran
          </a>
          <a href={`${homePrefix}#tanya-jawab`} className="pulih-nav-link">
            Tanya Jawab
          </a>
          <Link
            href="/about"
            aria-current={activePath === '/about' ? 'page' : undefined}
            className={`pulih-nav-link ${
              activePath === '/about' ? 'pulih-nav-link--active' : ''
            }`}
          >
            Tentang & Tim
          </Link>
          <span
            aria-hidden="true"
            className="mx-1.5 h-5 w-px bg-rule"
          />
          <Link
            href="/login"
            aria-current={activePath === '/login' ? 'page' : undefined}
            className={`pulih-nav-link ${
              activePath === '/login' ? 'pulih-nav-link--active' : ''
            }`}
          >
            Masuk
          </Link>
          <Link
            href="/register"
            aria-current={activePath === '/register' ? 'page' : undefined}
            className="pulih-btn pulih-btn-primary ml-1 !min-h-[44px] !px-4 !text-sm"
          >
            Daftar Akun
          </Link>
        </nav>

        {/* Mobile menu button */}
        <div className="flex items-center gap-2 lg:hidden">
          <Link
            href="/login"
            className="pulih-nav-link !px-3"
          >
            Masuk
          </Link>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-controls="pulih-mobile-nav"
            aria-label={menuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
            className="inline-flex h-11 w-11 items-center justify-center rounded-input border border-rule bg-transparent text-ink transition-colors hover:border-accent hover:bg-paper-2"
          >
            {menuOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile collapsible navigation drawer */}
      {menuOpen ? (
        <nav
          id="pulih-mobile-nav"
          aria-label="Navigasi seluler"
          className="border-t border-rule bg-paper lg:hidden"
        >
          <div className="pulih-shell flex flex-col gap-1 py-4">
            <a
              href={`${homePrefix}#edukasi-tbc`}
              onClick={() => setMenuOpen(false)}
              className="pulih-nav-link w-full justify-start"
            >
              Terapi 180 Hari
            </a>
            <a
              href={`${homePrefix}#cara-kerja`}
              onClick={() => setMenuOpen(false)}
              className="pulih-nav-link w-full justify-start"
            >
              Alur 3 Peran
            </a>
            <a
              href={`${homePrefix}#tanya-jawab`}
              onClick={() => setMenuOpen(false)}
              className="pulih-nav-link w-full justify-start"
            >
              Tanya Jawab
            </a>
            <Link
              href="/about"
              onClick={() => setMenuOpen(false)}
              aria-current={activePath === '/about' ? 'page' : undefined}
              className={`pulih-nav-link w-full justify-start ${
                activePath === '/about' ? 'pulih-nav-link--active' : ''
              }`}
            >
              Tentang & Disclaimer Medis
            </Link>
            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-rule pt-3">
              <Link
                href="/login"
                onClick={() => setMenuOpen(false)}
                className="pulih-btn !min-h-[46px] !text-sm"
              >
                Masuk
              </Link>
              <Link
                href="/register"
                onClick={() => setMenuOpen(false)}
                className="pulih-btn pulih-btn-primary !min-h-[46px] !text-sm"
              >
                Daftar Akun
              </Link>
            </div>
          </div>
        </nav>
      ) : null}
    </header>
  );
}
