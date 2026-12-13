import { BookOpen, HeartHandshake, ShieldAlert, Users } from 'lucide-react';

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
    <div className={compact ? 'space-y-6' : 'space-y-8'}>
      <section
        aria-labelledby="disclaimer-medis-heading"
        className="rounded-2xl border-2 border-[#D97706] bg-[#FFFBEB] p-6 text-[#0F172A] shadow-sm"
      >
        <div className="flex items-start gap-3">
          <div className="mt-0.5 rounded-xl bg-[#D97706] p-2.5 text-white">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h2
              id="disclaimer-medis-heading"
              className="text-xl font-bold text-[#92400E]"
            >
              Disclaimer Medis
            </h2>
            <p className="text-base leading-relaxed text-[#0F172A]">
              INGAT OBAT berfungsi sebagai pengingat jadwal minum obat dan
              pencatat kepatuhan harian bagi pasien Tuberkulosis dan Pengawas
              Minum Obat (PMO). Aplikasi ini{' '}
              <strong>
                tidak menghitung, menentukan, atau mengubah dosis obat
              </strong>{' '}
              secara otomatis.
            </p>
            <p className="text-base leading-relaxed text-[#334155]">
              Seluruh jadwal minum obat dan catatan medis berasal dari input
              dokter atau petugas Puskesmas saat pemeriksaan. Apabila muncul
              keluhan atau efek samping, segera hubungi Puskesmas atau dokter
              yang menangani Anda.
            </p>
          </div>
        </div>
      </section>

      <section
        aria-labelledby="tim-pengembang-heading"
        className="rounded-2xl border border-[#CBD5E1] bg-white p-6 shadow-sm"
      >
        <div className="mb-4 flex items-center gap-3">
          <div className="rounded-xl bg-[#F0FDFA] p-2.5 text-[#0F766E]">
            <Users className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h2
              id="tim-pengembang-heading"
              className="text-xl font-bold text-[#0F172A]"
            >
              Identitas Tim Pengembang (Kelompok 1)
            </h2>
            <p className="text-sm font-medium text-[#334155]">
              Mata Kuliah Sistem Multimedia: ITG Peduli TBC (Subtema Pengobatan)
            </p>
          </div>
        </div>

        <ul className="grid gap-3 sm:grid-cols-2">
          {TEAM_MEMBERS.map((member) => (
            <li
              key={member.nim}
              className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3"
            >
              <p className="text-base font-semibold text-[#0F172A]">
                {member.name}
              </p>
              <p className="text-sm text-[#334155]">
                NIM {member.nim} : {member.role}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <section
          aria-labelledby="referensi-kesehatan-heading"
          className="rounded-2xl border border-[#CBD5E1] bg-white p-6 shadow-sm"
        >
          <div className="mb-4 flex items-center gap-3">
            <div className="rounded-xl bg-[#F0FDFA] p-2.5 text-[#0F766E]">
              <BookOpen className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2
              id="referensi-kesehatan-heading"
              className="text-xl font-bold text-[#0F172A]"
            >
              Referensi Materi Kesehatan
            </h2>
          </div>

          <ul className="space-y-3">
            {HEALTH_REFERENCES.map((ref) => (
              <li
                key={ref.title}
                className="rounded-xl bg-[#F0FDFA] p-3.5 text-[#0F172A]"
              >
                <p className="text-base font-semibold text-[#0F766E]">
                  {ref.title}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-[#334155]">
                  {ref.detail}
                </p>
              </li>
            ))}
          </ul>
        </section>

        <section
          aria-labelledby="atribusi-aset-heading"
          className="rounded-2xl border border-[#CBD5E1] bg-white p-6 shadow-sm"
        >
          <div className="mb-4 flex items-center gap-3">
            <div className="rounded-xl bg-[#F0FDF4] p-2.5 text-[#15803D]">
              <HeartHandshake className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2
              id="atribusi-aset-heading"
              className="text-xl font-bold text-[#0F172A]"
            >
              Atribusi Aset & Lisensi
            </h2>
          </div>

          <div className="space-y-3 text-sm leading-relaxed text-[#334155]">
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
              <p className="font-semibold text-[#0F172A]">Karya Orisinal Tim</p>
              <p className="mt-1">
                Ilustrasi karakter maskot paru-paru 2D, naskah penyemangat bebas
                stigma, rekaman suara Bahasa Indonesia dan Bahasa Sunda, serta
                video edukasi mikro diproduksi oleh Kelompok 1.
              </p>
            </div>
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
              <p className="font-semibold text-[#0F172A]">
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
