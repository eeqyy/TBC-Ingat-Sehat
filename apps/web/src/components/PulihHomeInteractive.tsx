'use client';

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import Link from 'next/link';
import { Check, ChevronDown, Pause, Play } from 'lucide-react';

type PreviewRole = 'patient' | 'pmo' | 'doctor';
type SimDoseStatus = 'pending' | 'escalated' | 'taken';

interface MotionContextValue {
  paused: boolean;
  togglePaused: () => void;
}

const PulihMotionContext = createContext<MotionContextValue>({
  paused: false,
  togglePaused: () => {},
});

/**
 * Provides a page-level motion state (`data-motion="playing" | "paused"`)
 * so visitors can pause all continuous ambient animations at any time (R-39).
 */
export function PulihMotionShell({ children }: { children: ReactNode }) {
  const [paused, setPaused] = useState(false);

  return (
    <PulihMotionContext.Provider
      value={{
        paused,
        togglePaused: () => setPaused((prev) => !prev),
      }}
    >
      <div
        data-motion={paused ? 'paused' : 'playing'}
        className="pulih-canvas flex min-h-screen flex-col text-ink"
      >
        {children}
      </div>
    </PulihMotionContext.Provider>
  );
}

/** Accessible button to pause or resume continuous ambient background motion. */
export function PulihMotionToggle() {
  const { paused, togglePaused } = useContext(PulihMotionContext);
  const label = paused ? 'Putar animasi latar' : 'Jeda animasi latar';

  return (
    <button
      type="button"
      onClick={togglePaused}
      aria-pressed={paused}
      className="inline-flex min-h-[44px] items-center gap-2 rounded-chip border border-rule bg-transparent px-3 text-xs font-semibold text-muted transition-colors hover:border-accent hover:bg-paper-2 hover:text-accent-deep"
    >
      {paused ? (
        <Play className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
      ) : (
        <Pause className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
      )}
      <span>{label}</span>
    </button>
  );
}

/**
 * Progressive scroll-reveal wrapper: fully visible by default during SSR and without JS,
 * and glides smoothly into view as sections enter the viewport.
 */
export function PulihReveal({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [revealState, setRevealState] = useState<'visible' | 'hidden'>('visible');

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      return;
    }

    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.92) {
      return;
    }

    document.documentElement.classList.add('js');
    setRevealState('hidden');
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setRevealState('visible');
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={containerRef}
      data-reveal={revealState}
      className={`pulih-reveal ${className}`.trim()}
    >
      {children}
    </div>
  );
}

interface RoleDetail {
  id: PreviewRole;
  label: string;
  headline: string;
  summary: string;
  keyTag: string;
  ctaHref: '/login' | '/register';
  ctaLabel: string;
  capabilities: readonly {
    title: string;
    detail: string;
  }[];
}

const ROLE_DETAILS: readonly RoleDetail[] = [
  {
    id: 'doctor',
    label: 'Dokter & Puskesmas',
    headline: 'Atur jadwal resmi pasien langsung saat pemeriksaan',
    summary:
      'Petugas kesehatan mencari akun pasien menggunakan NIK 16 digit atau ID Pasien, menetapkan jadwal Fase Intensif dan Fase Lanjutan, lalu memantau kepatuhan harian dari satu dashboard web.',
    keyTag: 'Cari via NIK / IO-XXXXXX, Ekspor CSV',
    ctaHref: '/login',
    ctaLabel: 'Masuk ke Dashboard Dokter',
    capabilities: [
      {
        title: 'Pencarian cepat akun pasien',
        detail:
          'Temukan pasien yang sudah mendaftar melalui NIK, Kode ID Pasien (IO-XXXXXX), atau nama lengkap.',
      },
      {
        title: 'Jadwal 2 fase yang fleksibel',
        detail:
          'Tentukan tanggal mulai, durasi total (standar 180 hari), durasi Fase Intensif (60 hari), jam minum obat, serta frekuensi harian atau hari tertentu untuk Fase Lanjutan.',
      },
      {
        title: 'Catatan medis & kontak Puskesmas',
        detail:
          'Sertakan instruksi khusus dokter, nomor telepon poli, dan tautan lokasi Puskesmas yang langsung tampil di layar pasien dan PMO.',
      },
      {
        title: 'Pemantauan kepatuhan & laporan',
        detail:
          'Lihat ringkasan persentase kepatuhan, status dosis hari ini, serta unduh rekap riwayat minum obat dalam format CSV.',
      },
    ],
  },
  {
    id: 'patient',
    label: 'Pasien TBC',
    headline: 'Konfirmasi satu ketuk dengan tampilan ramah lansia',
    summary:
      'Pasien fokus menjalani rutinitas minum obat harian dengan huruf besar yang jelas, pengingat suara Bahasa Indonesia atau Basa Sunda, kalender 180 hari, dan tautan keluarga pendamping.',
    keyTag: 'Batal 10 detik, 26 Lencana Mingguan',
    ctaHref: '/register',
    ctaLabel: 'Daftar Sebagai Pasien',
    capabilities: [
      {
        title: 'Tombol konfirmasi besar + jeda batal 10 detik',
        detail:
          'Tekan sekali saat obat sudah diminum. Jika tertekan tidak sengaja, tersedia jeda 10 detik untuk membatalkan tanpa memengaruhi catatan.',
      },
      {
        title: 'Pengingat suara dwibahasa & maskot suportif',
        detail:
          'Pilih rekaman suara pengingat dan apresiasi dalam Bahasa Indonesia atau Basa Sunda, ditemani ilustrasi paru-paru yang ramah.',
      },
      {
        title: 'Kalender 180 hari & 26 lencana mingguan',
        detail:
          'Pantau jejak kepatuhan setiap hari selama 6 bulan penuh bersama capaian mingguan yang menjaga semangat hingga tuntas.',
      },
      {
        title: 'Undang keluarga / PMO dengan mudah',
        detail:
          'Bagikan kode undangan 6 karakter, QR Code, atau tautkan email akun PMO agar jadwal otomatis tersinkronisasi.',
      },
    ],
  },
  {
    id: 'pmo',
    label: 'Keluarga / PMO',
    headline: 'Pantau jadwal bersama dan ingatkan dengan hangat',
    summary:
      'Pengawas Menelan Obat dari keluarga atau kerabat ikut menerima jadwal yang sama secara otomatis, memantau status hari ini, dan siap mengingatkan tanpa nada menyalahkan.',
    keyTag: 'Sinkronisasi Realtime, Pesan WA Bebas Stigma',
    ctaHref: '/register',
    ctaLabel: 'Daftar Sebagai PMO',
    capabilities: [
      {
        title: 'Tautkan pasien dalam hitungan detik',
        detail:
          'Masukkan kode undangan 6 karakter atau pindai QR Code dari akun pasien untuk berbagi jadwal secara otomatis.',
      },
      {
        title: 'Tanda perhatian otomatis di menit ke-30',
        detail:
          'Bila dosis harian belum dikonfirmasi 30 menit melewati jadwal, status perhatian langsung tampil di portal PMO melalui Supabase Realtime.',
      },
      {
        title: 'Tombol Telepon & WhatsApp bernada suportif',
        detail:
          'Hubungi pasien sekali ketuk atau kirim templat pesan penyemangat bebas stigma dalam Bahasa Indonesia maupun Basa Sunda.',
      },
      {
        title: 'Riwayat & edukasi pendampingan',
        detail:
          'Akses kalender kepatuhan pasien yang didampingi dan tonton video singkat peran keluarga selama terapi 6 bulan.',
      },
    ],
  },
];

const FAQ_ITEMS = [
  {
    id: 'faq-dosis',
    question: 'Apakah Pulih menghitung atau mengubah dosis obat TBC saya?',
    answer:
      'Tidak. Pulih adalah pendamping literasi, pengingat jadwal, dan pencatat kepatuhan harian. Seluruh jadwal minum obat, durasi fase terapi, dan catatan medis sepenuhnya diisi oleh dokter atau petugas Puskesmas sesuai hasil pemeriksaan Anda.',
  },
  {
    id: 'faq-dokter-pasien',
    question: 'Bagaimana cara dokter menghubungkan jadwal ke akun pasien?',
    answer:
      'Pasien mendaftar akun lebih dulu di halaman Daftar dengan memasukkan NIK 16 digit, lalu sistem membuatkan ID Pasien unik (format IO-XXXXXX). Saat pemeriksaan di Puskesmas, dokter cukup mencari NIK, ID Pasien, atau nama pasien di Dashboard Dokter dan langsung mengatur jadwalnya.',
  },
  {
    id: 'faq-pmo',
    question: 'Bagaimana keluarga atau kerabat ikut memantau sebagai PMO?',
    answer:
      'Keluarga membuat akun dengan peran PMO di halaman Daftar. Setelah itu, pasien bisa menambahkan email PMO atau membagikan kode undangan 6 karakter dan QR Code. Begitu tertaut, jadwal dan status harian otomatis tersinkronisasi di kedua perangkat.',
  },
  {
    id: 'faq-ios',
    question: 'Saya menggunakan iPhone (iOS), apakah tetap bisa memakai Pulih?',
    answer:
      'Bisa. Satu akun Pulih berlaku di Web App maupun Android. Pengguna iPhone, iPad, atau laptop dapat langsung mengakses semua fitur Pasien, PMO, maupun Dokter lewat browser Safari atau Chrome tanpa perlu memasang aplikasi tambahan.',
  },
  {
    id: 'faq-salah-pencet',
    question: 'Bagaimana jika tombol sudah minum obat tertekan tidak sengaja?',
    answer:
      'Setiap kali pasien menekan konfirmasi minum obat, tersedia tombol jeda pembatalan selama 10 detik. Catatan dapat dibatalkan dengan satu ketukan sehingga data kepatuhan 180 hari tetap akurat.',
  },
] as const;

/**
 * Interactive Hero Simulator: lets visitors switch between Pasien, PMO, and Dokter views
 * and trigger a live simulated dose confirmation or +30-minute escalation right in the hero.
 */
export function PulihHeroSimulator() {
  const [role, setRole] = useState<PreviewRole>('patient');
  const [doseStatus, setDoseStatus] = useState<SimDoseStatus>('pending');

  const statusMeta: Record<
    SimDoseStatus,
    { label: string; badgeClass: string; timeNote: string }
  > = {
    pending: {
      label: 'Menunggu konfirmasi',
      badgeClass: 'bg-paper-2 text-ink',
      timeNote: 'Jadwal pagi 07:00 WIB',
    },
    escalated: {
      label: 'Perlu perhatian (+30 mnt)',
      badgeClass: 'bg-warn-soft text-warn',
      timeNote: 'Kabar terkirim ke PMO keluarga',
    },
    taken: {
      label: 'Sudah diminum 07:04',
      badgeClass: 'bg-accent-soft text-accent-deep',
      timeNote: 'Tercatat ke Kalender 180 Hari',
    },
  };

  const currentStatus = statusMeta[doseStatus];

  return (
    <div
      aria-label="Pratinjau interaktif alur harian Pulih"
      className="pulih-surface pulih-surface--interactive border border-rule p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule pb-4">
        <div className="flex items-center gap-2.5">
          <img
            src="/brand/pulih-ikon.svg"
            alt=""
            width={28}
            height={28}
            fetchPriority="high"
            className="h-7 w-7 rounded-[7px]"
          />
          <div>
            <p className="font-display text-sm font-bold text-ink">
              Pratinjau interaktif Pulih
            </p>
            <p className="text-xs text-muted">
              Coba ganti peran atau tekan aksi di bawah
            </p>
          </div>
        </div>
        <span className="pulih-mono rounded-chip bg-paper-2 px-2.5 py-1 text-xs font-medium text-accent-deep">
          Hari 14 / 180
        </span>
      </div>

      {/* Role switcher tabs */}
      <div
        role="tablist"
        aria-label="Pilih tampilan peran pratinjau"
        className="mt-4 grid grid-cols-3 gap-1.5 rounded-input bg-paper-2 p-1"
      >
        {(
          [
            { id: 'patient', label: 'Pasien' },
            { id: 'pmo', label: 'PMO' },
            { id: 'doctor', label: 'Dokter' },
          ] as const
        ).map((tab) => {
          const isSelected = role === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setRole(tab.id)}
              className={`pulih-tab !min-h-[40px] !px-2 !text-xs sm:!text-sm ${
                isSelected ? 'pulih-tab--active' : ''
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Role-specific preview body */}
      <div className="mt-4 rounded-panel border border-rule bg-paper p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-muted">
              {role === 'patient'
                ? 'Jadwal hari ini (Fase Intensif)'
                : role === 'pmo'
                  ? 'Pasien didampingi: Budi (Istri/PMO)'
                  : 'Rekap klinik: Puskesmas Tarogong'}
            </p>
            <p className="pulih-mono mt-1 text-2xl font-medium text-ink">
              07:00 WIB
            </p>
          </div>
          <span
            className={`rounded-chip px-2.5 py-1 text-xs font-semibold ${currentStatus.badgeClass}`}
          >
            {currentStatus.label}
          </span>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          {role === 'patient' && doseStatus === 'pending'
            ? 'Pengingat suara Bahasa Indonesia & Basa Sunda siap diputar. Minum obat pagi sebelum sarapan sesuai arahan dokter.'
            : role === 'patient' && doseStatus === 'escalated'
              ? 'Sudah melewati 30 menit dari jadwal 07:00 WIB. PMO keluarga ikut mendapat pengingat hangat untuk mendampingi Anda.'
              : role === 'patient'
                ? 'Terima kasih sudah minum obat hari ini. Progres Hari ke-14 tersimpan dan disinkronkan ke PMO serta Dokter.'
                : role === 'pmo' && doseStatus === 'escalated'
                  ? 'Dosis 07:00 WIB belum dikonfirmasi selama 30 menit. Tombol Telepon & WhatsApp penyemangat aktif untuk mengingatkan dengan lembut.'
                  : role === 'pmo' && doseStatus === 'taken'
                    ? 'Obat pagi sudah dikonfirmasi pada 07:04 WIB. Tidak ada tindakan pengingat yang perlu dilakukan hari ini.'
                    : role === 'pmo'
                      ? 'Jadwal tersinkronisasi otomatis. Anda akan diberi tahu bila obat belum diminum melewati 30 menit.'
                      : doseStatus === 'taken'
                        ? 'Pasien IO-KDXXQB tercatat patuh hari ini (07:04 WIB). Rencana Fase Intensif berjalan sesuai jadwal 60 hari.'
                        : doseStatus === 'escalated'
                          ? 'Pasien IO-KDXXQB berstatus eskalasi +30 menit. PMO tertaut sudah menerima pemberitahuan pendampingan.'
                          : 'Jadwal aktif 180 hari (60 hari intensif harian, 120 hari lanjutan) terhubung langsung ke akun pasien.'}
        </p>

        <div className="pulih-divider-dashed mt-4 flex items-center justify-between gap-2 pt-3 text-xs text-muted">
          <span>{currentStatus.timeNote}</span>
          <span className="pulih-sync-beacon pulih-mono text-accent-deep">
            <span className="pulih-sync-ring" aria-hidden="true" />
            Realtime sync
          </span>
        </div>
      </div>

      {/* Real interactive simulator buttons */}
      <div className="mt-4 flex flex-wrap gap-2">
        {doseStatus !== 'taken' ? (
          <button
            type="button"
            onClick={() => setDoseStatus('taken')}
            className="pulih-btn pulih-btn-primary flex-1 !min-h-[44px] !px-4 !text-sm"
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>Tandai Sudah Minum</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setDoseStatus('pending')}
            className="pulih-btn flex-1 !min-h-[44px] !px-4 !text-sm"
          >
            Ulangi Simulasi
          </button>
        )}

        {doseStatus !== 'escalated' ? (
          <button
            type="button"
            onClick={() => {
              setDoseStatus('escalated');
              setRole('pmo');
            }}
            className="pulih-btn !min-h-[44px] !px-4 !text-sm"
          >
            Uji +30 mnt ke PMO
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setDoseStatus('pending')}
            className="pulih-btn !min-h-[44px] !px-4 !text-sm"
          >
            Reset Status
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Interactive 3-role explorer section with asymmetric layout and direct route links.
 */
export function PulihRoleExplorer() {
  const [activeRole, setActiveRole] = useState<PreviewRole>('doctor');
  const selected =
    ROLE_DETAILS.find((item) => item.id === activeRole) ?? ROLE_DETAILS[0];

  return (
    <div className="mt-10">
      <div
        role="tablist"
        aria-label="Pilih peran pengguna Pulih"
        className="inline-flex flex-wrap gap-2 rounded-panel border border-rule bg-surface-card p-1.5"
      >
        {ROLE_DETAILS.map((item) => {
          const isSelected = item.id === activeRole;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={`role-panel-${item.id}`}
              id={`role-tab-${item.id}`}
              onClick={() => setActiveRole(item.id)}
              className={`pulih-tab ${isSelected ? 'pulih-tab--active' : ''}`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id={`role-panel-${selected.id}`}
        aria-labelledby={`role-tab-${selected.id}`}
        className="pulih-panel pulih-panel--hover mt-6 grid gap-8 p-6 sm:p-8 lg:grid-cols-12 lg:p-10"
      >
        <div className="flex flex-col justify-between lg:col-span-5">
          <div>
            <p className="pulih-mono inline-block rounded-chip bg-accent-soft px-3 py-1 text-xs font-medium text-accent-deep">
              {selected.keyTag}
            </p>
            <h3 className="mt-4 font-display text-2xl font-bold leading-snug tracking-tight text-ink sm:text-3xl">
              {selected.headline}
            </h3>
            <p className="mt-3 text-base leading-relaxed text-ink-2">
              {selected.summary}
            </p>
          </div>

          <div className="mt-8">
            <Link
              href={selected.ctaHref}
              className="pulih-btn pulih-btn-primary"
            >
              {selected.ctaLabel}
            </Link>
          </div>
        </div>

        <ol className="divide-y divide-rule border-t border-rule lg:col-span-7 lg:border-l lg:border-t-0 lg:pl-8">
          {selected.capabilities.map((cap, index) => (
            <li
              key={cap.title}
              className="pulih-row-hover grid gap-2 py-4 first:pt-4 last:pb-2 sm:grid-cols-12 sm:gap-4 lg:first:pt-2"
            >
              <span className="pulih-mono text-sm font-medium text-accent sm:col-span-2">
                0{index + 1}
              </span>
              <div className="sm:col-span-10">
                <p className="font-display text-base font-bold text-ink">
                  {cap.title}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-ink-2">
                  {cap.detail}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/**
 * Interactive accessible FAQ accordion addressing real Pulih & TB accompaniment questions.
 */
export function PulihFaqAccordion() {
  const [openId, setOpenId] = useState<string | null>(FAQ_ITEMS[0].id);

  return (
    <div className="divide-y divide-rule border-y border-rule">
      {FAQ_ITEMS.map((item) => {
        const isOpen = openId === item.id;
        return (
          <div key={item.id}>
            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={`${item.id}-panel`}
              onClick={() => setOpenId(isOpen ? null : item.id)}
              className="pulih-faq-trigger"
            >
              <span>{item.question}</span>
              <ChevronDown
                className={`h-5 w-5 shrink-0 text-accent transition-transform duration-200 ${
                  isOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>
            {isOpen ? (
              <div
                id={`${item.id}-panel`}
                className="pb-5 pl-2 pr-8 text-base leading-relaxed text-ink-2"
              >
                {item.answer}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
