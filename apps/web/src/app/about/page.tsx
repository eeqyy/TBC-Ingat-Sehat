import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { AboutCreditsContent } from '@/components/AboutCreditsContent';
import { PublicHeader } from '@/components/PublicHeader';

export default function AboutPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-[#0F172A]">
      <PublicHeader activePath="/about" />

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-6">
          <Link
            href="/"
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl px-3 text-base font-semibold text-[#0F766E] hover:bg-[#F0FDFA]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            Kembali ke Beranda
          </Link>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-[#0F172A]">
            Tentang INGAT OBAT, Disclaimer Medis, & Kredit
          </h1>
          <p className="mt-2 text-base leading-relaxed text-[#334155]">
            Informasi resmi mengenai batasan medis aplikasi, identitas tim
            pengembang Kelompok 1, sumber referensi kesehatan, serta atribusi
            aset multimedia.
          </p>
        </div>

        <AboutCreditsContent />
      </main>
    </div>
  );
}
