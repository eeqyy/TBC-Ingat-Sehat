import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { AboutCreditsContent } from '@/components/AboutCreditsContent';
import { PublicHeader } from '@/components/PublicHeader';

export default function AboutPage() {
  return (
    <div className="dose-paper flex min-h-screen flex-col text-ink">
      <PublicHeader activePath="/about" />

      <main className="dose-shell flex-1 py-10 sm:py-14">
        <div className="max-w-3xl">
          <Link
            href="/"
            className="dose-nav-link -ml-3 text-accent-deep"
          >
            <ArrowLeft className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Kembali ke Beranda
          </Link>
          <h1 className="mt-4 font-display text-3xl font-bold leading-tight tracking-tight text-ink sm:text-4xl">
            Tentang INGAT OBAT, Disclaimer Medis, & Kredit
          </h1>
          <p className="mt-3 max-w-[60ch] text-base leading-relaxed text-ink-2">
            Informasi resmi mengenai batasan medis aplikasi, identitas tim
            pengembang Kelompok 1, sumber referensi kesehatan, serta atribusi
            aset multimedia.
          </p>
        </div>

        <div className="mt-10">
          <AboutCreditsContent />
        </div>
      </main>
    </div>
  );
}
