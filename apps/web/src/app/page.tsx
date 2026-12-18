import Link from 'next/link';
import { redirect } from 'next/navigation';
import { DEFAULT_EDUCATION_VIDEOS } from '@ingat-obat/shared';
import { PublicHeader } from '@/components/PublicHeader';
import {
  PulihFaqAccordion,
  PulihHeroSimulator,
  PulihRoleExplorer,
} from '@/components/PulihHomeInteractive';
import { getDashboardPathForRole } from '@/lib/routing';
import { hasSupabaseEnv } from '@/lib/supabase/env';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const THERAPY_PRINCIPLES = [
  {
    title: 'Gejala mereda belum berarti kuman habis',
    body: 'Batuk dan demam sering membaik setelah 2 hingga 4 minggu, tetapi kuman TBC dorman tetap perlu dituntaskan sampai bulan ke-6 sesuai jadwal dokter.',
  },
  {
    title: 'Putus obat berisiko memicu TB Resistan Obat (TB-RO)',
    body: 'Menghentikan atau melompati obat tanpa arahan dokter membuat pengobatan ulang jauh lebih panjang. Pencatatan harian membantu pasien dan Puskesmas menjaga kesinambungan.',
  },
  {
    title: 'Pendampingan keluarga tanpa stigma',
    body: 'Keterlibatan PMO (keluarga atau kerabat) dengan pengingat yang hangat dan menghargai privasi pasien membantu rutinitas harian terasa lebih ringan.',
  },
] as const;

const ESCALATION_STAGES = [
  {
    minute: 'Menit ke-0',
    title: 'Pengingat awal yang lembut',
    detail:
      'Alarm tenang dan tampilan maskot paru-paru melambai mengingatkan waktu minum obat sesuai jam yang ditetapkan dokter.',
  },
  {
    minute: '+15 menit',
    title: 'Pengingat suara dwibahasa',
    detail:
      'Bila belum dikonfirmasi, rekaman suara ramah dalam Bahasa Indonesia atau Basa Sunda membantu pasien yang sedang beraktivitas.',
  },
  {
    minute: '+30 menit',
    title: 'Kabar perhatian ke PMO keluarga',
    detail:
      'Status perhatian tampil di portal PMO lengkap dengan tombol cepat Telepon dan pesan WhatsApp bernada suportif.',
  },
  {
    minute: 'Terkonfirmasi',
    title: 'Apresiasi & sinkronisasi 180 hari',
    detail:
      'Suara apresiasi berputar, status berubah hijau di perangkat pasien, PMO, serta dokter, dan progres masuk ke Kalender 180 Hari.',
  },
] as const;

const PLATFORM_ACCESS_ROWS = [
  {
    platform: 'Web App Responsif (iOS, Android, Desktop)',
    audience: 'Pengguna iPhone/iPad, laptop Dokter Puskesmas, & browser HP',
    benefit:
      'Langsung buka dari Safari atau Chrome tanpa instalasi. Mendukung seluruh portal Dokter, Pasien, dan PMO dalam satu akun.',
  },
  {
    platform: 'Aplikasi Mobile Android Native',
    audience: 'Pasien TBC & PMO dengan perangkat Android',
    benefit:
      'Akses cepat dari layar utama dengan 6 berkas audio pengingat & apresiasi tersimpan lokal agar tetap berbunyi meski sinyal lemah.',
  },
  {
    platform: 'Satu Akun & Sinkronisasi Realtime',
    audience: 'Seluruh peran yang saling terhubung',
    benefit:
      'Perubahan jadwal dari Dokter dan konfirmasi obat dari Pasien langsung tersinkronisasi lintas perangkat secara otomatis.',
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
    <div className="pulih-canvas flex min-h-screen flex-col text-ink">
      <PublicHeader activePath="/" />

      <main className="flex-1">
        {/* 1. Asymmetric Hero + Live Interactive Preview (ENERGY 2 / RHYTHM 3) */}
        <section className="pulih-hero-backdrop border-b border-rule">
          <div className="pulih-shell grid items-center gap-10 py-12 lg:grid-cols-12 lg:gap-12 lg:py-20">
            <div className="min-w-0 lg:col-span-7">
              <p className="text-sm font-semibold text-accent-deep">
                Pulih: Pendamping Untuk Literasi dan Informasi Harian
              </p>
              <h1 className="mt-3 font-display text-4xl font-extrabold leading-[1.08] tracking-tight text-ink sm:text-5xl lg:text-[3.4rem]">
                Pendamping pengobatan TBC tuntas 180 hari
              </h1>
              <p className="mt-5 max-w-[48ch] text-lg leading-relaxed text-ink-2">
                Satu akun menyatukan Dokter Puskesmas, Pasien TBC, dan PMO
                keluarga.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                <Link
                  href="/login"
                  className="pulih-btn pulih-btn-primary !min-h-[54px] !px-6"
                >
                  Masuk ke Akun Pulih
                </Link>
                <Link
                  href="/register"
                  className="pulih-btn !min-h-[54px] !px-6"
                >
                  Daftar Akun Pasien atau PMO
                </Link>
              </div>

              {/* Real product-fact rail (no fabricated metrics) */}
              <dl className="mt-10 grid grid-cols-1 gap-4 border-t border-rule pt-6 sm:grid-cols-3">
                <div>
                  <dt className="text-xs font-medium text-muted">
                    Cakupan terapi
                  </dt>
                  <dd className="pulih-mono mt-1 text-base font-medium text-ink">
                    180 hari (2 fase)
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-muted">
                    Bahasa pengingat suara
                  </dt>
                  <dd className="mt-1 text-base font-semibold text-ink">
                    Indonesia & Basa Sunda
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-muted">
                    Akses perangkat
                  </dt>
                  <dd className="mt-1 text-base font-semibold text-ink">
                    Web (iOS/PC) & Android
                  </dd>
                </div>
              </dl>
            </div>

            <div className="min-w-0 lg:col-span-5">
              <PulihHeroSimulator />
            </div>
          </div>
        </section>

        {/* 2. Asymmetric Editorial Split: Understanding 180-Day TB Treatment */}
        <section
          id="edukasi-tbc"
          aria-labelledby="terapi-180-heading"
          className="pulih-shell py-16 lg:py-24"
        >
          <div className="grid gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-5">
              <h2
                id="terapi-180-heading"
                className="font-display text-3xl font-bold leading-tight tracking-tight text-ink sm:text-4xl"
              >
                Mengapa pendampingan penuh 6 bulan menentukan kesembuhan?
              </h2>
              <p className="mt-4 text-base leading-relaxed text-ink-2">
                Mengacu pada pedoman Kemenkes RI (TOSS TBC) dan WHO, pengobatan
                TBC sensitif obat berlangsung dalam dua tahap berurutan selama
                180 hari. Tantangan terbesar bukan hanya memulai terapi,
                melainkan menjaga ritme minum obat ketika kondisi tubuh mulai
                terasa membaik.
              </p>

              {/* Visual 2-phase timeline anatomy */}
              <div className="pulih-panel mt-7 p-5">
                <div className="flex items-center justify-between text-xs font-semibold text-ink">
                  <span>Fase Intensif (60 hari)</span>
                  <span>Fase Lanjutan (120 hari)</span>
                </div>
                <div
                  className="pulih-phase-bar mt-2.5"
                  aria-label="Proporsi Fase Intensif 60 hari dan Fase Lanjutan 120 hari"
                >
                  <div className="pulih-phase-intensive" />
                  <div className="pulih-phase-continuation" />
                </div>
                <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                  <div>
                    <p className="font-semibold text-accent-deep">
                      Bulan 1 sampai 2
                    </p>
                    <p className="mt-0.5 text-ink-2">
                      Obat diminum setiap hari sesuai jadwal dokter untuk
                      menekan jumlah kuman dengan cepat.
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-accent-deep">
                      Bulan 3 sampai 6
                    </p>
                    <p className="mt-0.5 text-ink-2">
                      Frekuensi harian atau hari tertentu sesuai resep dokter
                      untuk membersihkan sisa kuman hingga sembuh tuntas.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="divide-y divide-rule border-y border-rule">
                {THERAPY_PRINCIPLES.map((item, idx) => (
                  <article
                    key={item.title}
                    className="grid gap-3 py-6 sm:grid-cols-12 sm:gap-5"
                  >
                    <span className="pulih-mono text-lg font-medium text-accent sm:col-span-2">
                      0{idx + 1}
                    </span>
                    <div className="sm:col-span-10">
                      <h3 className="font-display text-xl font-bold text-ink">
                        {item.title}
                      </h3>
                      <p className="mt-2 text-base leading-relaxed text-ink-2">
                        {item.body}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 3. Interactive Role Explorer on Soft Mint Band */}
        <section
          id="cara-kerja"
          aria-labelledby="alur-peran-heading"
          className="pulih-band-mint border-y border-rule py-16 lg:py-24"
        >
          <div className="pulih-shell">
            <div className="max-w-3xl">
              <h2
                id="alur-peran-heading"
                className="font-display text-3xl font-bold leading-tight tracking-tight text-ink sm:text-4xl"
              >
                Satu ekosistem untuk Dokter, Pasien, dan PMO Keluarga
              </h2>
              <p className="mt-3 text-base leading-relaxed text-ink-2">
                Pilih tiap peran di bawah untuk melihat bagaimana jadwal yang
                ditetapkan di ruang periksa tersinkronisasi sampai ke rumah
                pasien setiap hari.
              </p>
            </div>

            <PulihRoleExplorer />
          </div>
        </section>

        {/* 4. Deep Forest Anchor Band: 4-Stage Stigma-Free Escalation Flow */}
        <section
          aria-labelledby="eskalasi-heading"
          className="pulih-band-forest py-16 lg:py-24"
        >
          <div className="pulih-shell">
            <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
              <div className="lg:col-span-7">
                <h2
                  id="eskalasi-heading"
                  className="font-display text-3xl font-bold leading-tight tracking-tight text-accent-ink sm:text-4xl"
                >
                  Alur pengingat bertahap yang hangat dan bebas stigma
                </h2>
              </div>
              <p className="text-base leading-relaxed text-accent-soft lg:col-span-5">
                Dirancang agar pasien tidak merasa diawasi secara kaku, namun
                keluarga tetap sigap membantu bila dosis harian terlewat.
              </p>
            </div>

            <ol className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
              {ESCALATION_STAGES.map((stage) => (
                <li
                  key={stage.minute}
                  className="border-t-2 border-accent-mint pt-5"
                >
                  <p className="pulih-mono text-sm font-medium text-accent-mint">
                    {stage.minute}
                  </p>
                  <h3 className="mt-2 font-display text-lg font-bold text-accent-ink">
                    {stage.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-accent-soft">
                    {stage.detail}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* 5. Dual Asymmetric Section: Cross-Platform Access + Real Micro-Education Topics */}
        <section
          aria-labelledby="platform-edukasi-heading"
          className="pulih-shell py-16 lg:py-24"
        >
          <div className="grid gap-12 lg:grid-cols-12">
            {/* Left: Cross-platform ledger */}
            <div className="lg:col-span-6">
              <h2
                id="platform-edukasi-heading"
                className="font-display text-2xl font-bold leading-tight tracking-tight text-ink sm:text-3xl"
              >
                Dirancang untuk perangkat yang sudah dimiliki keluarga
              </h2>
              <p className="mt-3 text-base leading-relaxed text-ink-2">
                Tidak semua pasien atau kerabat memakai perangkat yang sama.
                Pulih menjaga pengalaman tetap konsisten di ponsel Android,
                iPhone (iOS), maupun komputer Puskesmas.
              </p>

              <div className="mt-8 divide-y divide-rule border-y border-rule">
                {PLATFORM_ACCESS_ROWS.map((row) => (
                  <div key={row.platform} className="py-5">
                    <p className="font-display text-base font-bold text-ink">
                      {row.platform}
                    </p>
                    <p className="mt-0.5 text-xs font-semibold text-accent-deep">
                      {row.audience}
                    </p>
                    <p className="mt-2 text-sm leading-relaxed text-ink-2">
                      {row.benefit}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Right: Real micro-education catalog from @ingat-obat/shared */}
            <div className="lg:col-span-6">
              <div className="pulih-panel h-full p-6 sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-4">
                  <h2 className="font-display text-2xl font-bold tracking-tight text-ink">
                    Pojok Literasi Video Mikro
                  </h2>
                  <span className="pulih-mono rounded-chip bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent-deep">
                    30 hingga 60 detik
                  </span>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-ink-2">
                  Materi singkat berbahasa mudah dipahami lengkap dengan
                  takarir Bahasa Indonesia yang dapat diakses pasien dan PMO
                  kapan saja di dalam portal.
                </p>

                <ul className="mt-5 divide-y divide-rule">
                  {DEFAULT_EDUCATION_VIDEOS.map((video, index) => (
                    <li key={video.id} className="py-4 first:pt-2">
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-accent">
                            Topik 0{index + 1}
                          </p>
                          <h3 className="mt-0.5 font-display text-base font-bold text-ink">
                            {video.title}
                          </h3>
                        </div>
                        <span className="pulih-mono shrink-0 rounded-chip bg-paper-2 px-2.5 py-1 text-xs font-medium text-ink">
                          {video.duration_seconds} dtk
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-ink-2">
                        {video.description}
                      </p>
                    </li>
                  ))}
                </ul>

                <div className="mt-5 border-t border-rule pt-5">
                  <Link
                    href="/login"
                    className="pulih-btn w-full !min-h-[46px] !text-sm"
                  >
                    Masuk untuk Membuka Pojok Edukasi
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 6. Real Domain FAQ Accordion (Asymmetric 4 / 8) */}
        <section
          id="tanya-jawab"
          aria-labelledby="faq-heading"
          className="pulih-band-mint border-t border-rule py-16 lg:py-24"
        >
          <div className="pulih-shell grid gap-10 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <h2
                id="faq-heading"
                className="font-display text-3xl font-bold leading-tight tracking-tight text-ink"
              >
                Pertanyaan yang sering ditanyakan
              </h2>
              <p className="mt-3 text-base leading-relaxed text-ink-2">
                Ringkasan hal penting mengenai batasan medis, alur pendaftaran,
                penautan PMO, dan penggunaan lintas perangkat.
              </p>
              <Link
                href="/about"
                className="mt-6 inline-flex min-h-[44px] items-center font-semibold text-accent-deep underline underline-offset-4 hover:text-ink"
              >
                Baca halaman Tentang & Referensi Resmi
              </Link>
            </div>

            <div className="lg:col-span-8">
              <PulihFaqAccordion />
            </div>
          </div>
        </section>

        {/* 7. Medical Boundary & Action Strip */}
        <section
          aria-labelledby="catatan-medis-ringkas"
          className="pulih-band-forest py-14 lg:py-16"
        >
          <div className="pulih-shell flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
            <div className="max-w-3xl">
              <p className="pulih-mono text-xs font-medium text-accent-mint">
                Batasan Medis Pulih
              </p>
              <h2
                id="catatan-medis-ringkas"
                className="mt-2 font-display text-2xl font-bold leading-tight tracking-tight text-accent-ink sm:text-3xl"
              >
                Pulih tidak menghitung, menentukan, atau mengubah dosis obat.
              </h2>
              <p className="mt-2.5 text-base leading-relaxed text-accent-soft">
                Seluruh jadwal minum obat dan catatan medis berasal dari input
                dokter atau petugas Puskesmas saat pemeriksaan.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/register"
                className="pulih-btn pulih-btn-on-forest shrink-0"
              >
                Mulai Daftar Akun
              </Link>
              <Link
                href="/about"
                className="pulih-btn shrink-0 !border-accent-mint/50 !bg-transparent !text-accent-ink hover:!bg-forest-soft"
              >
                Disclaimer & Kredit Tim
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Asymmetric Brand Mast Footer */}
      <footer className="border-t border-rule bg-surface-card py-12">
        <div className="pulih-shell grid gap-10 md:grid-cols-12">
          <div className="md:col-span-6">
            <img
              src="/brand/pulih-logo-utama.svg"
              alt="Pulih - Pendamping Untuk Literasi dan Informasi Harian"
              width={240}
              height={80}
              className="h-14 w-auto"
            />
            <p className="mt-3 max-w-[46ch] text-sm leading-relaxed text-ink-2">
              Dikembangkan oleh Kelompok 1 Mata Kuliah Sistem Multimedia (ITG
              Peduli TBC, Kabupaten Garut) sebagai pendamping kepatuhan
              pengobatan TBC 180 hari yang ramah dan bebas stigma.
            </p>
          </div>

          <div className="md:col-span-3">
            <p className="font-display text-sm font-bold text-ink">
              Informasi Beranda
            </p>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <a
                  href="#edukasi-tbc"
                  className="text-ink-2 hover:text-accent-deep hover:underline"
                >
                  Terapi TBC 180 Hari
                </a>
              </li>
              <li>
                <a
                  href="#cara-kerja"
                  className="text-ink-2 hover:text-accent-deep hover:underline"
                >
                  Alur 3 Peran
                </a>
              </li>
              <li>
                <a
                  href="#tanya-jawab"
                  className="text-ink-2 hover:text-accent-deep hover:underline"
                >
                  Tanya Jawab
                </a>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3">
            <p className="font-display text-sm font-bold text-ink">
              Akses Portal
            </p>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <Link
                  href="/login"
                  className="text-ink-2 hover:text-accent-deep hover:underline"
                >
                  Masuk ke Akun
                </Link>
              </li>
              <li>
                <Link
                  href="/register"
                  className="text-ink-2 hover:text-accent-deep hover:underline"
                >
                  Daftar Pasien atau PMO
                </Link>
              </li>
              <li>
                <Link
                  href="/about"
                  className="text-ink-2 hover:text-accent-deep hover:underline"
                >
                  Tentang, Referensi, & Kredit
                </Link>
              </li>
            </ul>
          </div>
        </div>
      </footer>
    </div>
  );
}
