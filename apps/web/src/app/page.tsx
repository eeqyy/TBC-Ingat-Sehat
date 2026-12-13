import Link from 'next/link';
import { redirect } from 'next/navigation';
import { CalendarCheck2, ShieldAlert, Stethoscope, Users } from 'lucide-react';
import { PublicHeader } from '@/components/PublicHeader';
import { getDashboardPathForRole } from '@/lib/routing';
import { hasSupabaseEnv } from '@/lib/supabase/env';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const ROLE_WORKFLOWS = [
  {
    icon: Stethoscope,
    title: 'Dokter & Petugas Puskesmas',
    description:
      'Mencari akun pasien lewat NIK atau Kode ID Pasien, mengatur jadwal 2 fase (Intensif dan Lanjutan), serta memantau kepatuhan.',
  },
  {
    icon: CalendarCheck2,
    title: 'Pasien (Mobile Android & Web)',
    description:
      'Tampilan huruf besar ramah lansia, tombol konfirmasi satu ketuk dengan pembatalan 10 detik, serta audio Bahasa Indonesia dan Basa Sunda.',
  },
  {
    icon: Users,
    title: 'Keluarga / PMO Pendamping',
    description:
      'Berbagi jadwal otomatis bersama pasien dan menerima tanda perhatian suportif bila dosis belum dikonfirmasi setelah 30 menit.',
  },
];

export default async function HomePage() {
  if (hasSupabaseEnv()) {
    try {
      const supabase = await createServerSupabaseClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', user.id)
          .maybeSingle();

        const dashboardPath = getDashboardPathForRole(profile?.role);
        if (dashboardPath) {
          redirect(dashboardPath);
        }
      }
    } catch {
      // Render public home view gracefully when session lookup is unavailable.
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-[#0F172A]">
      <PublicHeader activePath="/" />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
        <section className="rounded-3xl border border-[#CCFBF1] bg-[#F0FDFA] p-6 sm:p-10">
          <p className="inline-flex items-center rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-[#0F766E] ring-1 ring-[#99F6E4]">
            ITG Peduli TBC : Kelompok 1 Sistem Multimedia
          </p>
          <h1 className="mt-4 max-w-3xl text-3xl font-extrabold leading-tight tracking-tight text-[#0F172A] sm:text-4xl">
            Sahabat Pendamping Pengobatan TBC Selama 180 Hari
          </h1>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-[#334155]">
            Satu akun untuk mendampingi pasien Tuberkulosis menuntaskan Fase
            Intensif dan Fase Lanjutan bersama dokter Puskesmas dan keluarga
            (PMO), dengan pengingat hangat tanpa stigma.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link
              href="/login"
              className="inline-flex min-h-[56px] items-center justify-center rounded-2xl bg-[#0F766E] px-6 text-base font-bold text-white shadow-sm transition-colors hover:bg-[#115E59]"
            >
              Masuk ke Akun Saya
            </Link>
            <Link
              href="/register"
              className="inline-flex min-h-[56px] items-center justify-center rounded-2xl border-2 border-[#0F766E] bg-white px-6 text-base font-bold text-[#0F766E] transition-colors hover:bg-[#F0FDFA]"
            >
              Daftar Akun Pasien atau PMO
            </Link>
          </div>
        </section>

        <section
          aria-labelledby="alur-peran-heading"
          className="mt-10 grid gap-5 md:grid-cols-3"
        >
          <h2 id="alur-peran-heading" className="sr-only">
            Peran dalam INGAT OBAT
          </h2>
          {ROLE_WORKFLOWS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-2xl border border-[#CBD5E1] bg-white p-6"
              >
                <div className="inline-flex rounded-xl bg-[#F0FDFA] p-3 text-[#0F766E]">
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </div>
                <h3 className="mt-4 text-lg font-bold text-[#0F172A]">
                  {item.title}
                </h3>
                <p className="mt-2 text-base leading-relaxed text-[#334155]">
                  {item.description}
                </p>
              </div>
            );
          })}
        </section>

        <section
          aria-labelledby="catatan-medis-ringkas"
          className="mt-10 rounded-2xl border-2 border-[#D97706] bg-[#FFFBEB] p-5 sm:p-6"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <ShieldAlert
                className="mt-0.5 h-6 w-6 shrink-0 text-[#92400E]"
                aria-hidden="true"
              />
              <div>
                <h2
                  id="catatan-medis-ringkas"
                  className="text-base font-bold text-[#92400E]"
                >
                  Batasan Medis Aplikasi
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-[#0F172A]">
                  INGAT OBAT tidak menghitung, menentukan, atau mengubah dosis
                  obat. Seluruh jadwal minum obat diisi oleh dokter atau petugas
                  Puskesmas.
                </p>
              </div>
            </div>
            <Link
              href="/about"
              className="inline-flex min-h-[48px] shrink-0 items-center justify-center rounded-xl border border-[#D97706] bg-white px-4 text-sm font-bold text-[#92400E] hover:bg-[#FEF3C7]"
            >
              Baca Disclaimer & Kredit
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#CBD5E1] bg-white py-6">
        <div className="mx-auto flex max-w-5xl flex-col items-start justify-between gap-2 px-4 text-sm text-[#334155] sm:flex-row sm:items-center sm:px-6">
          <p>
            INGAT OBAT : Kelompok 1 Sistem Multimedia (ITG Peduli TBC)
          </p>
          <Link
            href="/about"
            className="font-semibold text-[#0F766E] underline underline-offset-4 hover:text-[#115E59]"
          >
            Tentang Aplikasi, Referensi, & Kredit Aset
          </Link>
        </div>
      </footer>
    </div>
  );
}
