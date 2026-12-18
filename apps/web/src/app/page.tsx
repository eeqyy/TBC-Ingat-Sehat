import Link from 'next/link';
import { redirect } from 'next/navigation';
import { PublicHeader } from '@/components/PublicHeader';
import { getDashboardPathForRole } from '@/lib/routing';
import { hasSupabaseEnv } from '@/lib/supabase/env';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const ROLE_WORKFLOWS = [
  {
    step: '01',
    tone: 'dose-plastic--green',
    tag: 'NIK / IO-XXXXXX',
    title: 'Dokter & Petugas Puskesmas',
    description:
      'Mencari akun pasien lewat NIK atau Kode ID Pasien, mengatur jadwal 2 fase (Intensif dan Lanjutan), serta memantau kepatuhan.',
  },
  {
    step: '02',
    tone: 'dose-plastic--warm',
    tag: 'ID / SU · 10 dtk batal',
    title: 'Pasien (Mobile Android & Web)',
    description:
      'Tampilan huruf besar ramah lansia, tombol konfirmasi satu ketuk dengan pembatalan 10 detik, serta audio Bahasa Indonesia dan Basa Sunda.',
  },
  {
    step: '03',
    tone: 'dose-plastic--sand',
    tag: '+30 mnt -> PMO',
    title: 'Keluarga / PMO Pendamping',
    description:
      'Berbagi jadwal otomatis bersama pasien dan menerima tanda perhatian suportif bila dosis belum dikonfirmasi setelah 30 menit.',
  },
] as const;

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
    <div className="dose-paper flex min-h-screen flex-col text-ink">
      <PublicHeader activePath="/" />

      <main className="flex-1">
        {/* Hero: Settled posture with Dose daylight & pharmacy schedule label signature */}
        <section className="relative overflow-hidden border-b border-rule">
          <div className="dose-window-light" aria-hidden="true" />
          <div className="dose-shell relative z-10 grid items-center gap-10 py-14 lg:grid-cols-12 lg:py-20">
            <div className="min-w-0 lg:col-span-7">
              <h1 className="font-display text-4xl font-bold leading-[1.04] tracking-tight text-ink sm:text-5xl lg:text-[3.5rem]">
                Sahabat pengobatan TBC selama 180 hari
              </h1>
              <p className="mt-5 max-w-[44ch] text-lg leading-relaxed text-ink-2">
                Satu akun yang menyatukan pasien, dokter Puskesmas, dan keluarga
                pendamping.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                <Link
                  href="/login"
                  className="dose-btn dose-btn-primary !min-h-[56px]"
                >
                  Masuk ke Akun Saya
                </Link>
                <Link
                  href="/register"
                  className="dose-btn !min-h-[56px]"
                >
                  Daftar Akun Pasien atau PMO
                </Link>
              </div>
            </div>

            {/* Signature: Translucent pharmacy plastic tray holding an INGAT OBAT schedule label */}
            <div className="min-w-0 lg:col-span-5">
              <div
                aria-label="Contoh kartu jadwal harian INGAT OBAT"
                className="dose-plastic dose-plastic--green p-5 sm:p-6"
              >
                <div className="dose-label p-5 sm:p-6">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-muted">
                        Jadwal harian pasien
                      </p>
                      <p className="dose-mono mt-1 text-2xl font-medium text-ink">
                        07:00 WIB
                      </p>
                    </div>
                    <span className="dose-mono rounded-pill bg-paper-2 px-3 py-1 text-xs font-medium text-ink-2">
                      Hari 14 / 180
                    </span>
                  </div>

                  <dl className="mt-5 grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <dt className="text-muted">Tahap terapi</dt>
                      <dd className="mt-0.5 font-medium text-ink">
                        Fase Intensif
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted">Suara pengingat</dt>
                      <dd className="mt-0.5 font-medium text-ink">
                        Indonesia & Sunda
                      </dd>
                    </div>
                  </dl>

                  <div className="dose-label-stub mt-5 flex flex-wrap items-center justify-between gap-3 pt-4">
                    <span className="dose-stamp">Sudah diminum 07:04</span>
                    <span className="dose-mono text-xs text-muted">
                      +30 mnt kabar ke PMO
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Sequence as Dose plastic bands (replaces generic 3-column icon grid) */}
        <section
          aria-labelledby="alur-peran-heading"
          className="dose-shell py-16 lg:py-24"
        >
          <div className="max-w-2xl">
            <h2
              id="alur-peran-heading"
              className="font-display text-3xl font-bold leading-tight tracking-tight text-ink sm:text-4xl"
            >
              Tiga peran dalam satu jadwal harian
            </h2>
            <p className="mt-3 text-base leading-relaxed text-ink-2">
              Dokter menetapkan jadwal resmi, pasien fokus minum obat dengan
              tenang, dan keluarga ikut memantau tanpa stigma.
            </p>
          </div>

          <div className="mt-10 space-y-4">
            {ROLE_WORKFLOWS.map((item) => (
              <article
                key={item.title}
                className={`dose-plastic ${item.tone} grid items-center gap-4 px-6 py-6 sm:grid-cols-12 sm:px-8`}
              >
                <div className="sm:col-span-2">
                  <span className="num font-display text-3xl font-bold text-ink sm:text-4xl">
                    {item.step}
                  </span>
                </div>
                <div className="min-w-0 sm:col-span-7">
                  <h3 className="font-display text-xl font-bold text-ink">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 max-w-[58ch] text-base leading-relaxed text-ink-2">
                    {item.description}
                  </p>
                </div>
                <div className="sm:col-span-3 sm:text-right">
                  <span className="dose-mono inline-block rounded-input bg-surface-card/90 px-3 py-1.5 text-xs font-medium text-ink">
                    {item.tag}
                  </span>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Statement on green-black ink band (Dose signature range) */}
        <section
          aria-labelledby="catatan-medis-ringkas"
          className="dose-band-ink py-16 lg:py-20"
        >
          <div className="dose-shell flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-end">
            <div className="max-w-3xl">
              <h2
                id="catatan-medis-ringkas"
                className="font-display text-2xl font-bold leading-tight tracking-tight text-paper sm:text-3xl"
              >
                INGAT OBAT tidak menghitung, menentukan, atau mengubah dosis
                obat.
              </h2>
              <p className="mt-3 text-base leading-relaxed text-accent-soft">
                Seluruh jadwal minum obat diisi oleh dokter atau petugas
                Puskesmas.
              </p>
            </div>
            <Link
              href="/about"
              className="dose-btn dose-btn-on-ink shrink-0"
            >
              Baca Disclaimer & Kredit
            </Link>
          </div>
        </section>
      </main>

      {/* Colophon footer */}
      <footer className="border-t border-rule bg-paper py-10">
        <div className="dose-shell flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="font-display text-base font-bold text-ink">
              INGAT OBAT
            </p>
            <p className="mt-1 text-sm text-muted">
              Kelompok 1 Sistem Multimedia (ITG Peduli TBC)
            </p>
          </div>
          <Link
            href="/about"
            className="text-sm font-medium text-accent-deep underline underline-offset-4 hover:text-ink"
          >
            Tentang Aplikasi, Referensi, & Kredit Aset
          </Link>
        </div>
      </footer>
    </div>
  );
}
