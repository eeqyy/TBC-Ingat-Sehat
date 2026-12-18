interface TeamMember {
  name: string;
  nim: string;
  role: string;
}

const TEAM_MEMBERS: readonly TeamMember[] = [
  {
    name: 'Rio Cahya Ramadhan',
    nim: '2406077',
    role: 'Project Manager & Riset (Ketua Kelompok)',
  },
  {
    name: 'Moch Rasky Putra Softiawan',
    nim: '2406083',
    role: 'Penulis Naskah',
  },
  {
    name: 'Nabil Fawwaz Safaat',
    nim: '2406079',
    role: 'Desainer Grafis / UI',
  },
  {
    name: 'Ficky Malvialudin',
    nim: '2406082',
    role: 'Programmer',
  },
  {
    name: 'Rizki Dzulfikar Al-qatiri',
    nim: '2406118',
    role: 'Audio Engineer',
  },
  {
    name: 'Naupal Nahban',
    nim: '2406119',
    role: 'Animator / Videografer',
  },
];

const HEALTH_REFERENCES = [
  {
    title: 'Kemenkes RI (TOSS TBC)',
    detail:
      'Kementerian Kesehatan Republik Indonesia: Pedoman Nasional Pelayanan Kedokteran Tata Laksana Tuberkulosis serta materi kampanye Temukan Obati Sampai Sembuh (TOSS TBC).',
  },
  {
    title: 'World Health Organization (WHO)',
    detail:
      'Panduan global tata laksana pengobatan Tuberkulosis dan dukungan kepatuhan pasien berbasis pendampingan.',
  },
  {
    title: 'Dinas Kesehatan Kabupaten Garut (Dinkes Garut)',
    detail:
      'Materi edukasi pencegahan penularan, pendampingan PMO, dan layanan rujukan Puskesmas di Kabupaten Garut.',
  },
];

export interface AboutCreditsContentProps {
  compact?: boolean;
}

/**
 * Reusable medical disclaimer, Kelompok 1 credits, and open-license/reference
 * attribution block shared across /about and role settings views.
 */
export function AboutCreditsContent({ compact = false }: AboutCreditsContentProps) {
  return (
    <div className={compact ? 'space-y-8' : 'space-y-12'}>
      <section
        aria-labelledby="disclaimer-medis-heading"
        className="pulih-band-forest rounded-card p-6 sm:p-8"
      >
        <h2
          id="disclaimer-medis-heading"
          className="font-display text-2xl font-bold text-accent-ink"
        >
          Disclaimer Medis
        </h2>
        <p className="mt-3 max-w-[65ch] text-base leading-relaxed text-accent-ink">
          Pulih (Pendamping Untuk Literasi dan Informasi Harian) berfungsi
          sebagai pengingat jadwal minum obat dan pencatat kepatuhan harian bagi
          pasien Tuberkulosis dan Pengawas Minum Obat (PMO). Aplikasi ini{' '}
          <strong className="font-semibold text-accent-mint">
            tidak menghitung, menentukan, atau mengubah dosis obat
          </strong>{' '}
          secara otomatis.
        </p>
        <p className="mt-3 max-w-[65ch] text-base leading-relaxed text-accent-soft">
          Seluruh jadwal minum obat dan catatan medis berasal dari input dokter
          atau petugas Puskesmas saat pemeriksaan. Apabila muncul keluhan atau
          efek samping, segera hubungi Puskesmas atau dokter yang menangani
          Anda.
        </p>
      </section>

      <section aria-labelledby="tim-pengembang-heading">
        <div className="border-b border-rule pb-3">
          <h2
            id="tim-pengembang-heading"
            className="font-display text-2xl font-bold text-ink"
          >
            Identitas Tim Pengembang (Kelompok 1)
          </h2>
          <p className="mt-1 text-sm text-muted">
            Mata Kuliah Sistem Multimedia: ITG Peduli TBC (Subtema Pengobatan)
          </p>
        </div>

        <ul className="divide-y divide-rule border-b border-rule">
          {TEAM_MEMBERS.map((member) => (
            <li
              key={member.nim}
              className="grid gap-1 py-4 sm:grid-cols-12 sm:items-center sm:gap-4"
            >
              <p className="font-medium text-ink sm:col-span-5">{member.name}</p>
              <p className="pulih-mono text-sm text-muted sm:col-span-3">
                NIM {member.nim}
              </p>
              <p className="text-sm text-ink-2 sm:col-span-4 sm:text-right">
                {member.role}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <div className="grid gap-10 md:grid-cols-2">
        <section aria-labelledby="referensi-kesehatan-heading">
          <h2
            id="referensi-kesehatan-heading"
            className="border-b border-rule pb-3 font-display text-xl font-bold text-ink"
          >
            Referensi Materi Kesehatan
          </h2>

          <ul className="divide-y divide-rule">
            {HEALTH_REFERENCES.map((ref) => (
              <li key={ref.title} className="py-4">
                <p className="text-base font-semibold text-accent-deep">
                  {ref.title}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-ink-2">
                  {ref.detail}
                </p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="atribusi-aset-heading">
          <h2
            id="atribusi-aset-heading"
            className="border-b border-rule pb-3 font-display text-xl font-bold text-ink"
          >
            Atribusi Aset & Lisensi
          </h2>

          <div className="divide-y divide-rule text-sm leading-relaxed text-ink-2">
            <div className="py-4">
              <p className="text-base font-semibold text-ink">
                Karya Orisinal Tim
              </p>
              <p className="mt-1">
                Ilustrasi karakter maskot paru-paru 2D, naskah penyemangat bebas
                stigma, rekaman suara Bahasa Indonesia dan Bahasa Sunda, serta
                video edukasi mikro diproduksi oleh Kelompok 1.
              </p>
            </div>
            <div className="py-4">
              <p className="text-base font-semibold text-ink">
                Aset Terbuka (Creative Commons & Open Source)
              </p>
              <p className="mt-1">
                Ikonografi antarmuka menggunakan Lucide Icons (lisensi ISC/MIT)
                serta aset audio dan grafis pendukung menggunakan sumber
                berlisensi Creative Commons sesuai daftar pada Laporan Akhir
                proyek.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
