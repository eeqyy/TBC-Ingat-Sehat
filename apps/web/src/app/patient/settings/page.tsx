'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  BellRing,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  Loader2,
  LogOut,
  RotateCcw,
  Settings,
  Sparkles,
  Volume2,
} from 'lucide-react';
import {
  resetDemoLogs,
  triggerDemoEscalation,
  type AudioLanguage,
  type DemoEscalationStage,
  type Profile,
} from '@ingat-obat/shared';
import { playCue, stopCurrentAudio } from '@/lib/audio-engine';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';

const DEMO_STAGE_LABELS: Readonly<Record<DemoEscalationStage, string>> = {
  minute_0: 'Simulasi Menit ke-0 (Alarm Pengingat) aktif.',
  minute_15: 'Simulasi Menit ke-15 (Pengingat Lembut 2) aktif.',
  minute_30: 'Simulasi Menit ke-30 (Eskalasi ke PMO) aktif.',
  taken: 'Simulasi Dosis Diminum (Demo) berhasil dicatat.',
};

export default function PatientSettingsPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [language, setLanguage] = useState<AudioLanguage>('id');
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isSavingLang, setIsSavingLang] = useState(false);

  const [isDemoOpen, setIsDemoOpen] = useState(false);
  const [isRunningDemo, setIsRunningDemo] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const loadSettings = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const supabase = createBrowserSupabaseClient();
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) {
        throw new Error('Sesi masuk tidak ditemukan. Silakan masuk kembali.');
      }

      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', authData.user.id)
        .single();

      if (error) {
        throw new Error(error.message);
      }

      const loaded = data as Profile;
      setProfile(loaded);
      setLanguage(loaded.preferred_language === 'su' ? 'su' : 'id');
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Gagal memuat pengaturan akun Anda. Silakan coba lagi.',
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
    return () => {
      stopCurrentAudio();
    };
  }, [loadSettings]);

  async function handleSelectLanguage(nextLang: AudioLanguage) {
    setActionError(null);
    setStatusMessage(null);
    const previousLanguage = language;
    setLanguage(nextLang);

    if (!profile) {
      return;
    }

    setIsSavingLang(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase
        .from('profiles')
        .update({ preferred_language: nextLang })
        .eq('id', profile.id);

      if (error) {
        throw new Error(error.message);
      }

      setProfile({ ...profile, preferred_language: nextLang });
      setStatusMessage(
        nextLang === 'su'
          ? 'Bahasa suara berhasil diubah ke Basa Sunda.'
          : 'Bahasa suara berhasil diubah ke Bahasa Indonesia.',
      );
    } catch (err) {
      setLanguage(previousLanguage);
      setActionError(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan pilihan bahasa suara.',
      );
    } finally {
      setIsSavingLang(false);
    }
  }

  function handleTestAudio() {
    setActionError(null);
    const cueKey = language === 'su' ? 'vo_remind_su' : 'vo_remind_id';
    void playCue(cueKey, language);
    setStatusMessage(
      language === 'su'
        ? 'Memutar contoh suara pengingat dalam Basa Sunda.'
        : 'Memutar contoh suara pengingat dalam Bahasa Indonesia.',
    );
  }

  async function handleDemoStage(stage: DemoEscalationStage) {
    setActionError(null);
    setStatusMessage(null);
    setIsRunningDemo(true);

    try {
      const supabase = createBrowserSupabaseClient();
      await triggerDemoEscalation(supabase, stage);

      if (stage === 'minute_0' || stage === 'minute_30') {
        void playCue('alarm_gentle', language);
      } else if (stage === 'minute_15') {
        void playCue(language === 'su' ? 'vo_remind_su' : 'vo_remind_id', language);
      } else {
        void playCue(language === 'su' ? 'vo_praise_su' : 'vo_praise_id', language);
      }

      setStatusMessage(DEMO_STAGE_LABELS[stage]);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Gagal menjalankan simulasi demo. Pastikan jadwal pengobatan aktif sudah tersedia.',
      );
    } finally {
      setIsRunningDemo(false);
    }
  }

  async function handleResetDemo() {
    setActionError(null);
    setStatusMessage(null);
    setIsRunningDemo(true);

    try {
      const supabase = createBrowserSupabaseClient();
      const deletedCount = await resetDemoLogs(supabase);
      stopCurrentAudio();
      setStatusMessage(
        deletedCount > 0
          ? `Data simulasi demo berhasil dibersihkan (${deletedCount} baris).`
          : 'Data simulasi demo sudah bersih.',
      );
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Gagal mereset data simulasi demo.',
      );
    } finally {
      setIsRunningDemo(false);
    }
  }

  async function handleSignOut() {
    setActionError(null);
    setIsSigningOut(true);

    try {
      stopCurrentAudio();
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.auth.signOut();
      if (error) {
        throw new Error(error.message);
      }
      router.replace('/login');
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Gagal keluar dari akun. Silakan coba lagi.',
      );
      setIsSigningOut(false);
    }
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
          Memuat pengaturan aplikasi...
        </p>
      </div>
    );
  }

  if (errorMessage || !profile) {
    return (
      <div
        role="alert"
        className="flex flex-col gap-4 rounded-2xl border border-[#FCA5A5] bg-white p-6 shadow-sm"
      >
        <div className="flex items-start gap-3">
          <AlertCircle
            className="mt-0.5 h-6 w-6 shrink-0 text-[#991B1B]"
            aria-hidden="true"
          />
          <div>
            <h1 className="text-lg font-extrabold text-[#0F172A]">
              Gagal Memuat Pengaturan
            </h1>
            <p className="mt-1 text-sm text-[#334155]">
              {errorMessage || 'Profil pengguna tidak ditemukan.'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void loadSettings()}
            className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-xl bg-[#B45309] px-5 py-3 text-base font-bold text-white transition-colors hover:bg-[#92400E]"
          >
            Coba Lagi
          </button>
          <Link
            href="/login"
            className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-[#CBD5E1] bg-white px-5 py-3 text-sm font-bold text-[#0F172A] hover:bg-[#F8FAFC]"
          >
            Masuk Ulang
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-2xl border border-[#99F6E4] bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#0F766E]">
              Preferensi Pasien
            </p>
            <h1 className="mt-1 text-2xl font-extrabold text-[#0F172A]">
              Pengaturan
            </h1>
            <p className="mt-1 text-sm text-[#334155]">
              Masuk sebagai <span className="font-bold">{profile.full_name}</span>
            </p>
          </div>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#CCFBF1] text-[#0F766E]">
            <Settings className="h-6 w-6" aria-hidden="true" />
          </span>
        </div>
      </section>

      {statusMessage ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-start gap-2.5 rounded-xl border border-[#86EFAC] bg-[#DCFCE7] p-4 text-sm font-bold text-[#166534]"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
      ) : null}

      {actionError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] p-4 text-sm font-bold text-[#991B1B]"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      ) : null}

      {/* Audio Language & Sound Test */}
      <section
        aria-labelledby="audio-settings-heading"
        className="flex flex-col gap-4 rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-sm"
      >
        <div>
          <h2
            id="audio-settings-heading"
            className="text-lg font-extrabold text-[#0F172A]"
          >
            Bahasa Suara &amp; Tes Alarm
          </h2>
          <p className="mt-1 text-sm text-[#334155]">
            Pilih bahasa pengingat dan suara penyemangat yang paling nyaman
            untuk Anda.
          </p>
        </div>

        <div
          role="group"
          aria-label="Pilihan bahasa suara"
          className="grid grid-cols-2 gap-2.5"
        >
          <button
            type="button"
            disabled={isSavingLang}
            aria-pressed={language === 'id'}
            onClick={() => void handleSelectLanguage('id')}
            className={`min-h-[48px] rounded-xl border px-4 py-3 text-sm font-extrabold transition-colors ${
              language === 'id'
                ? 'border-[#0F766E] bg-[#0F766E] text-white'
                : 'border-[#CBD5E1] bg-[#F8FAFC] text-[#0F172A] hover:bg-[#F0FDFA]'
            }`}
          >
            Bahasa Indonesia
          </button>

          <button
            type="button"
            disabled={isSavingLang}
            aria-pressed={language === 'su'}
            onClick={() => void handleSelectLanguage('su')}
            className={`min-h-[48px] rounded-xl border px-4 py-3 text-sm font-extrabold transition-colors ${
              language === 'su'
                ? 'border-[#0F766E] bg-[#0F766E] text-white'
                : 'border-[#CBD5E1] bg-[#F8FAFC] text-[#0F172A] hover:bg-[#F0FDFA]'
            }`}
          >
            Basa Sunda
          </button>
        </div>

        <button
          type="button"
          onClick={handleTestAudio}
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border-2 border-[#0F766E] bg-[#F0FDFA] px-4 py-3 text-base font-extrabold text-[#0F766E] transition-colors hover:bg-[#CCFBF1]"
        >
          <Volume2 className="h-5 w-5" aria-hidden="true" />
          <span>Tes Alarm &amp; Suara Penyemangat</span>
        </button>
      </section>

      {/* Collapsible Showcase Demo Simulation Mode (closed by default) */}
      <section className="rounded-2xl border border-[#CBD5E1] bg-white shadow-sm">
        <button
          type="button"
          aria-expanded={isDemoOpen}
          aria-controls="demo-simulation-panel"
          onClick={() => setIsDemoOpen((prev) => !prev)}
          className="flex min-h-[56px] w-full items-center justify-between gap-3 rounded-2xl px-5 py-4 text-left transition-colors hover:bg-[#F8FAFC]"
        >
          <span className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#92400E]">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>
              <span className="block text-base font-extrabold text-[#0F172A]">
                Mode Simulasi Demo (Showcase)
              </span>
              <span className="block text-xs font-medium text-[#334155]">
                Uji eskalasi pengingat secara langsung tanpa mengubah riwayat
                kepatuhan nyata
              </span>
            </span>
          </span>
          {isDemoOpen ? (
            <ChevronUp className="h-5 w-5 shrink-0 text-[#334155]" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-5 w-5 shrink-0 text-[#334155]" aria-hidden="true" />
          )}
        </button>

        {isDemoOpen ? (
          <div
            id="demo-simulation-panel"
            className="flex flex-col gap-3 border-t border-[#E2E8F0] px-5 py-4"
          >
            <p className="rounded-xl border border-[#FCD34D] bg-[#FFFBEB] p-3 text-xs font-semibold leading-relaxed text-[#92400E]">
              Semua status simulasi memakai penanda khusus demo dan tidak
              memengaruhi persentase kepatuhan nyata maupun lencana mingguan.
            </p>

            <div className="grid grid-cols-1 gap-2.5">
              <button
                type="button"
                disabled={isRunningDemo}
                onClick={() => void handleDemoStage('minute_0')}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-4 py-2.5 text-sm font-extrabold text-[#0F172A] transition-colors hover:border-[#0F766E] hover:bg-[#F0FDFA] disabled:opacity-60"
              >
                <BellRing className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
                <span>Menit ke-0 (Alarm)</span>
              </button>

              <button
                type="button"
                disabled={isRunningDemo}
                onClick={() => void handleDemoStage('minute_15')}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#FCD34D] bg-[#FFFBEB] px-4 py-2.5 text-sm font-extrabold text-[#92400E] transition-colors hover:bg-[#FEF3C7] disabled:opacity-60"
              >
                <BellRing className="h-4 w-4" aria-hidden="true" />
                <span>Menit ke-15 (Pengingat 2)</span>
              </button>

              <button
                type="button"
                disabled={isRunningDemo}
                onClick={() => void handleDemoStage('minute_30')}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#B45309] px-4 py-2.5 text-sm font-extrabold text-white transition-colors hover:bg-[#92400E] disabled:opacity-60"
              >
                <AlertCircle className="h-4 w-4" aria-hidden="true" />
                <span>Menit ke-30 (Eskalasi PMO)</span>
              </button>

              <button
                type="button"
                disabled={isRunningDemo}
                onClick={() => void handleDemoStage('taken')}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2.5 text-sm font-extrabold text-white transition-colors hover:bg-[#115E59] disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>Tandai Diminum (Demo)</span>
              </button>

              <button
                type="button"
                disabled={isRunningDemo}
                onClick={() => void handleResetDemo()}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#FCA5A5] bg-white px-4 py-2.5 text-sm font-extrabold text-[#991B1B] transition-colors hover:bg-[#FEE2E2] disabled:opacity-60"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Reset Demo</span>
              </button>
            </div>
          </div>
        ) : null}
      </section>

      {/* About & Sign Out */}
      <section className="flex flex-col gap-3 rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-sm">
        <Link
          href="/about"
          className="inline-flex min-h-[48px] items-center justify-between gap-2 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-4 py-3 text-sm font-extrabold text-[#0F172A] transition-colors hover:border-[#0F766E] hover:bg-[#F0FDFA] hover:text-[#0F766E]"
        >
          <span className="flex items-center gap-2.5">
            <Info className="h-5 w-5 text-[#0F766E]" aria-hidden="true" />
            <span>Tentang, Disclaimer Medis &amp; Kredit</span>
          </span>
        </Link>

        <button
          type="button"
          disabled={isSigningOut}
          onClick={() => void handleSignOut()}
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#FCA5A5] bg-white px-4 py-3 text-base font-extrabold text-[#991B1B] transition-colors hover:bg-[#FEE2E2] disabled:opacity-60"
        >
          {isSigningOut ? (
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          ) : (
            <LogOut className="h-5 w-5" aria-hidden="true" />
          )}
          <span>Keluar Akun</span>
        </button>
      </section>
    </div>
  );
}
