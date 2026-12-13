'use client';

import { Suspense, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Eye, EyeOff, Loader2, LogIn } from 'lucide-react';
import { PublicHeader } from '@/components/PublicHeader';
import { isUserRole, resolveSafeNextPath } from '@/lib/routing';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';

function mapLoginErrorMessage(rawMessage: string): string {
  const lower = rawMessage.toLowerCase();
  if (
    lower.includes('invalid login credentials') ||
    lower.includes('invalid_credentials')
  ) {
    return 'Email atau kata sandi belum sesuai. Silakan periksa kembali.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Akun email ini belum aktif. Silakan hubungi petugas atau admin.';
  }
  return rawMessage || 'Gagal masuk ke akun. Silakan coba beberapa saat lagi.';
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(() => {
    const queryError = searchParams.get('error');
    if (queryError === 'profile_unavailable') {
      return 'Profil akun belum ditemukan. Silakan masuk kembali atau hubungi petugas Puskesmas.';
    }
    return null;
  });

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !normalizedEmail.includes('@')) {
      setErrorMessage('Masukkan alamat email yang valid.');
      return;
    }
    if (!password) {
      setErrorMessage('Masukkan kata sandi akun Anda.');
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });

      if (error || !data.user) {
        setErrorMessage(
          mapLoginErrorMessage(error?.message ?? 'Gagal masuk ke akun.'),
        );
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', data.user.id)
        .maybeSingle();

      if (profileError || !profile || !isUserRole(profile.role)) {
        setErrorMessage(
          'Peran akun belum dapat dimuat. Silakan hubungi petugas Puskesmas atau admin.',
        );
        return;
      }

      const destination = resolveSafeNextPath(
        searchParams.get('next'),
        profile.role,
      );
      router.replace(destination);
      router.refresh();
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Terjadi gangguan jaringan saat masuk. Silakan coba lagi.';
      setErrorMessage(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
      {errorMessage ? (
        <div
          role="alert"
          className="rounded-xl border border-[#D97706] bg-[#FFFBEB] p-4 text-sm font-semibold text-[#92400E]"
        >
          {errorMessage}
        </div>
      ) : null}

      <div>
        <label
          htmlFor="login-email"
          className="block text-base font-semibold text-[#0F172A]"
        >
          Email
        </label>
        <input
          id="login-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="contoh@email.com"
          className="mt-2 min-h-[52px] w-full rounded-xl border border-[#94A3B8] bg-white px-4 text-base text-[#0F172A] placeholder:text-[#64748B] focus:border-[#0F766E]"
        />
      </div>

      <div>
        <label
          htmlFor="login-password"
          className="block text-base font-semibold text-[#0F172A]"
        >
          Kata Sandi
        </label>
        <div className="relative mt-2">
          <input
            id="login-password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Masukkan kata sandi"
            className="min-h-[52px] w-full rounded-xl border border-[#94A3B8] bg-white py-2 pr-14 pl-4 text-base text-[#0F172A] placeholder:text-[#64748B] focus:border-[#0F766E]"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={
              showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'
            }
            className="absolute inset-y-1 right-1 inline-flex min-w-[48px] items-center justify-center rounded-lg text-[#334155] hover:bg-[#F0FDFA] hover:text-[#0F766E]"
          >
            {showPassword ? (
              <EyeOff className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Eye className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0F766E] px-6 text-base font-bold text-white shadow-sm transition-colors hover:bg-[#115E59] disabled:opacity-70"
      >
        {isSubmitting ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            Memeriksa Akun...
          </>
        ) : (
          <>
            <LogIn className="h-5 w-5" aria-hidden="true" />
            Masuk ke Akun
          </>
        )}
      </button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-[#0F172A]">
      <PublicHeader activePath="/login" />

      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-4 py-8 sm:px-6">
        <div className="rounded-3xl border border-[#CBD5E1] bg-white p-6 shadow-sm sm:p-8">
          <div className="rounded-2xl bg-[#F0FDFA] p-4">
            <h1 className="text-2xl font-extrabold tracking-tight text-[#0F172A]">
              Masuk ke INGAT OBAT
            </h1>
            <p className="mt-1 text-base text-[#334155]">
              Satu akun untuk Dokter, Pasien, dan PMO di Web maupun Mobile.
            </p>
          </div>

          <Suspense
            fallback={
              <div className="mt-6 rounded-xl bg-[#F8FAFC] p-6 text-center text-sm text-[#334155]">
                Memuat formulir masuk...
              </div>
            }
          >
            <LoginForm />
          </Suspense>

          <div className="mt-6 space-y-3 border-t border-[#E2E8F0] pt-5 text-center text-base">
            <p className="text-[#334155]">
              Belum punya akun Pasien atau PMO?{' '}
              <Link
                href="/register"
                className="font-bold text-[#0F766E] underline underline-offset-4 hover:text-[#115E59]"
              >
                Daftar Sekarang
              </Link>
            </p>
            <p className="text-sm text-[#334155]">
              <Link
                href="/about"
                className="font-semibold text-[#0F766E] underline underline-offset-4 hover:text-[#115E59]"
              >
                Lihat Disclaimer Medis & Kredit Tim
              </Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
