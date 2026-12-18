'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BookOpen,
  CalendarDays,
  HeartPulse,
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
    <div className="min-h-screen bg-[#F1F5F9] text-[#0F172A]">
      <div className="mx-auto flex min-h-screen w-full max-w-md flex-col bg-[#F8FAFC] shadow-sm">
        <header className="sticky top-0 z-20 border-b border-[#CBD5E1] bg-white px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <Link
              href="/patient"
              className="flex min-h-[48px] items-center gap-2.5 rounded-xl px-1.5 py-1 text-[#0F172A] hover:bg-[#F0FDFA]"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0F766E] text-white">
                <HeartPulse className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="flex flex-col leading-tight">
                <span className="text-base font-extrabold tracking-tight text-[#0F766E]">
                  INGAT OBAT
                </span>
                <span className="text-xs font-medium text-[#334155]">
                  Pendamping Pasien
                </span>
              </span>
            </Link>

            <Link
              href="/about"
              aria-label="Tentang & Disclaimer"
              className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm font-semibold text-[#0F172A] transition-colors hover:border-[#0F766E] hover:bg-[#F0FDFA] hover:text-[#0F766E]"
            >
              <Info className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
              <span>Tentang</span>
            </Link>
          </div>
        </header>

        <main className="flex-1 px-4 pb-28 pt-5">{children}</main>

        <nav
          aria-label="Navigasi pasien"
          className="fixed bottom-0 left-1/2 z-30 w-full max-w-md -translate-x-1/2 border-t border-[#CBD5E1] bg-white"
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
                      ? 'bg-[#F0FDFA] text-[#0F766E]'
                      : 'text-[#334155] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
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
