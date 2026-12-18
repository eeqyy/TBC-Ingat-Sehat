'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Clock,
  Film,
  Loader2,
  Subtitles,
} from 'lucide-react';
import {
  DEFAULT_EDUCATION_VIDEOS,
  type EducationVideo,
} from '@ingat-obat/shared';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';

const CATEGORY_LABELS: Readonly<Record<string, string>> = {
  'dasar-pengobatan': 'Dasar Pengobatan',
  'efek-samping': 'Efek Ringan Obat',
  'dukungan-keluarga': 'Dukungan Keluarga & PMO',
};

const KEY_TAKEAWAYS_BY_ID: Readonly<Record<string, readonly string[]>> = {
  'edu-pengobatan-tuntas': [
    'Fase intensif 2 bulan pertama membantu menurunkan jumlah kuman dengan cepat.',
    'Fase lanjutan 4 bulan berikutnya memastikan kuman benar-benar bersih agar tidak kambuh.',
    'Dampingi pasien agar tidak menghentikan obat sendiri meski keluhan sudah membaik.',
  ],
  'edu-efek-ringan': [
    'Urine berwarna kemerahan atau oranye adalah reaksi wajar dari salah satu obat TBC.',
    'Anjurkan minum obat dengan air putih atau setelah makan ringan bila perut terasa mual.',
    'Segera hubungi dokter atau Puskesmas jika muncul kulit/mata kuning atau gatal hebat.',
  ],
  'edu-peran-pmo': [
    'Sapa dan ingatkan pasien dengan nada lembut serta penuh dukungan setiap hari.',
    'Bantu memastikan obat benar-benar diminum dan tercatat di aplikasi INGAT OBAT.',
    'Apresiasi setiap pekan yang berhasil tuntas agar semangat sembuh pasien tetap terjaga.',
  ],
};

function formatDuration(seconds: number): string {
  if (seconds < 60) {
    return `${seconds} detik`;
  }
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  return rem === 0 ? `${mins} menit` : `${mins} mnt ${rem} dtk`;
}

export default function PmoEducationPage() {
  const [videos, setVideos] = useState<EducationVideo[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [unavailableVideoIds, setUnavailableVideoIds] = useState<
    Record<string, boolean>
  >({});

  const loadVideos = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const supabase = createBrowserSupabaseClient();
      const { data, error } = await supabase
        .from('education_videos')
        .select('*')
        .order('sort_order', { ascending: true });

      if (error) {
        throw new Error(error.message);
      }

      const rows = (data as EducationVideo[] | null) ?? [];
      setVideos(rows.length > 0 ? rows : [...DEFAULT_EDUCATION_VIDEOS]);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Gagal memuat daftar video edukasi dari server.',
      );
      setVideos([...DEFAULT_EDUCATION_VIDEOS]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadVideos();
  }, [loadVideos]);

  function markVideoUnavailable(videoId: string) {
    setUnavailableVideoIds((prev) =>
      prev[videoId] ? prev : { ...prev, [videoId]: true },
    );
  }

  if (isLoading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-[#CBD5E1] bg-white px-6 py-12 text-center shadow-sm"
      >
        <Loader2
          className="h-10 w-10 animate-spin text-[#0F766E]"
          aria-hidden="true"
        />
        <p className="text-base font-bold text-[#0F172A]">
          Memuat Panduan Edukasi PMO...
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-2xl border border-[#99F6E4] bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#0F766E]">
              Pojok Edukasi Mikro PMO
            </p>
            <h1 className="mt-1 text-2xl font-extrabold text-[#0F172A]">
              Panduan Pendampingan &amp; Edukasi TBC
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-[#334155]">
              Video singkat 30 sampai 60 detik bersubtitle Bahasa Indonesia
              untuk membantu keluarga mendampingi pengobatan hingga tuntas.
            </p>
          </div>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#CCFBF1] text-[#0F766E]">
            <BookOpen className="h-6 w-6" aria-hidden="true" />
          </span>
        </div>
      </section>

      {errorMessage ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-[#F59E0B] bg-[#FFFBEB] p-4 text-sm text-[#92400E]"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle
              className="mt-0.5 h-5 w-5 shrink-0"
              aria-hidden="true"
            />
            <div>
              <p className="font-bold">
                Menampilkan materi edukasi bawaan karena koneksi server
                terkendala.
              </p>
              <p className="mt-0.5 text-xs">{errorMessage}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadVideos()}
            className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-[#B45309] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#92400E]"
          >
            Muat Ulang dari Server
          </button>
        </div>
      ) : null}

      {videos.length === 0 ? (
        <div className="rounded-2xl border border-[#CBD5E1] bg-white p-6 text-center shadow-sm">
          <Film
            className="mx-auto h-10 w-10 text-[#0F766E]"
            aria-hidden="true"
          />
          <h2 className="mt-3 text-lg font-extrabold text-[#0F172A]">
            Belum Ada Video Edukasi
          </h2>
          <p className="mt-1 text-sm text-[#334155]">
            Materi video edukasi sedang disiapkan oleh tim Puskesmas.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {videos.map((video, index) => {
            const categoryLabel =
              CATEGORY_LABELS[video.category] ?? video.category;
            const takeaways = KEY_TAKEAWAYS_BY_ID[video.id];
            const isVideoUnavailable = Boolean(unavailableVideoIds[video.id]);

            return (
              <article
                key={video.id}
                aria-labelledby={`pmo-edu-title-${video.id}`}
                className="flex flex-col gap-3.5 rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center rounded-full border border-[#99F6E4] bg-[#F0FDFA] px-3 py-1 text-xs font-extrabold text-[#0F766E]">
                    {index + 1}. {categoryLabel}
                  </span>
                  <div className="flex items-center gap-2 text-xs font-bold text-[#334155]">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#F8FAFC] px-2.5 py-1">
                      <Clock
                        className="h-3.5 w-3.5 text-[#0F766E]"
                        aria-hidden="true"
                      />
                      {formatDuration(video.duration_seconds)}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#F8FAFC] px-2.5 py-1">
                      <Subtitles
                        className="h-3.5 w-3.5 text-[#0F766E]"
                        aria-hidden="true"
                      />
                      Subtitle ID
                    </span>
                  </div>
                </div>

                <div>
                  <h2
                    id={`pmo-edu-title-${video.id}`}
                    className="text-lg font-extrabold text-[#0F172A]"
                  >
                    {video.title}
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#334155]">
                    {video.description}
                  </p>
                </div>

                <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#0F172A]">
                  <video
                    controls
                    playsInline
                    preload="metadata"
                    width={1280}
                    height={720}
                    poster={video.thumbnail_url || undefined}
                    className="aspect-video w-full bg-[#0F172A] object-cover"
                  >
                    <source
                      src={video.video_url}
                      type="video/mp4"
                      onError={() => markVideoUnavailable(video.id)}
                    />
                    {video.subtitle_vtt_url ? (
                      <track
                        kind="subtitles"
                        src={video.subtitle_vtt_url}
                        srcLang="id"
                        label="Bahasa Indonesia"
                        default
                      />
                    ) : null}
                  </video>
                </div>

                {isVideoUnavailable ? (
                  <p className="rounded-xl border border-[#FCD34D] bg-[#FFFBEB] px-3.5 py-2.5 text-xs font-semibold text-[#92400E]">
                    Berkas video belum diunggah pada perangkat ini. Anda tetap
                    dapat membaca ringkasan materi utama di bawah ini.
                  </p>
                ) : null}

                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-[#0F766E]">
                    Ringkasan Materi Utama
                  </div>
                  {takeaways && takeaways.length > 0 ? (
                    <ul className="mt-2 flex flex-col gap-2">
                      {takeaways.map((point) => (
                        <li
                          key={point}
                          className="flex items-start gap-2 text-sm font-medium text-[#0F172A]"
                        >
                          <CheckCircle2
                            className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]"
                            aria-hidden="true"
                          />
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1.5 text-sm font-medium text-[#0F172A]">
                      Putar video edukasi di atas dengan subtitle Bahasa
                      Indonesia aktif, dan konsultasikan ke Puskesmas bila ada
                      pertanyaan lanjutan.
                    </p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
