'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BookOpen,
  CalendarDays,
  Home,
  Info,
  Settings,
  Users,
} from 'lucide-react';

interface PatientNavTab {
  href: string;
  label: string;
  icon: typeof Home;
}

const PATIENT_NAV_TABS: readonly PatientNavTab[] = [
  { href: '/patient', label: 'Beranda', icon: Home },
  { href: '/patient/calendar', label: 'Kalender', icon: CalendarDays },
  { href: '/patient/education', label: 'Edukasi', icon: BookOpen },
  { href: '/patient/pmo', label: 'PMO', icon: Users },
  { href: '/patient/settings', label: 'Pengaturan', icon: Settings },
];

export default function PatientLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen bg-paper-2 text-ink">
      <div className="mx-auto flex min-h-screen w-full max-w-md flex-col bg-paper shadow-sm">
        <header className="sticky top-0 z-20 border-b border-rule bg-surface-card px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <Link
              href="/patient"
              className="flex min-h-[48px] items-center gap-2.5 rounded-input px-1.5 py-1 text-ink transition-colors hover:bg-paper-2"
            >
              <img
                src="/brand/pulih-ikon.svg"
                alt="Logo Pulih"
                width={36}
                height={36}
                className="h-9 w-9 shrink-0 rounded-[9px]"
              />
              <span className="flex flex-col leading-tight">
                <span className="font-display text-base font-extrabold tracking-tight text-accent">
                  Pulih
                </span>
                <span className="text-xs font-medium text-muted">
                  Pendamping Pasien
                </span>
              </span>
            </Link>

            <Link
              href="/about"
              aria-label="Tentang & Disclaimer"
              className="inline-flex min-h-[48px] items-center gap-1.5 rounded-input border border-rule bg-surface-card px-3 text-sm font-semibold text-ink transition-colors hover:border-accent hover:bg-paper-2 hover:text-accent-deep"
            >
              <Info className="h-4 w-4 text-accent" aria-hidden="true" />
              <span>Tentang</span>
            </Link>
          </div>
        </header>

        <main className="flex-1 px-4 pb-28 pt-5">{children}</main>

        <nav
          aria-label="Navigasi pasien"
          className="fixed bottom-0 left-1/2 z-30 w-full max-w-md -translate-x-1/2 border-t border-rule bg-surface-card"
        >
          <div className="grid grid-cols-5">
            {PATIENT_NAV_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive =
                tab.href === '/patient'
                  ? pathname === '/patient'
                  : pathname === tab.href || pathname.startsWith(`${tab.href}/`);

              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex min-h-[56px] flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-bold transition-colors ${
                    isActive
                      ? 'bg-accent-soft text-accent-deep'
                      : 'text-ink-2 hover:bg-paper hover:text-ink'
                  }`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  <span className="truncate">{tab.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
