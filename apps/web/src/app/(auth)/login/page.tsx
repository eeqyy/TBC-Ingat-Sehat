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
    if (queryError === 'env_missing') {
      return 'Konfigurasi Supabase belum diisi pada file .env.local sehingga akses portal terproteksi belum aktif.';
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

  const submitLabel = isSubmitting ? 'Memeriksa Akun…' : 'Masuk ke Akun';

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-8 space-y-5">
      {errorMessage ? (
        <div role="alert" className="pulih-alert text-sm font-medium">
          {errorMessage}
        </div>
      ) : null}

      <div>
        <label
          htmlFor="login-email"
          className="block text-sm font-medium text-ink"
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
          className="pulih-input mt-2"
        />
      </div>

      <div>
        <label
          htmlFor="login-password"
          className="block text-sm font-medium text-ink"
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
            className="pulih-input pr-14"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={
              showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'
            }
            className="absolute inset-y-1 right-1 inline-flex min-w-[44px] items-center justify-center rounded-input text-muted transition-colors hover:bg-paper-2 hover:text-ink"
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
        className="pulih-btn pulih-btn-primary w-full whitespace-nowrap !min-h-[56px]"
      >
        {isSubmitting ? (
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
        ) : (
          <LogIn className="h-5 w-5" aria-hidden="true" />
        )}
        <span>{submitLabel}</span>
      </button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <div className="pulih-canvas flex min-h-screen flex-col text-ink">
      <PublicHeader activePath="/login" />

      <main className="pulih-shell flex flex-1 flex-col justify-center py-10 sm:py-14">
        <div className="pulih-surface mx-auto w-full max-w-lg border border-rule p-6 sm:p-10">
          <div className="border-b border-rule pb-5">
            <h1 className="font-display text-3xl font-bold tracking-tight text-ink">
              Masuk ke Pulih
            </h1>
            <p className="mt-2 text-base text-ink-2">
              Satu akun untuk Dokter, Pasien, dan PMO di Web maupun Mobile.
            </p>
          </div>

          <Suspense
            fallback={
              <div className="mt-6 py-6 text-center text-sm text-muted">
                Memuat formulir masuk…
              </div>
            }
          >
            <LoginForm />
          </Suspense>

          <div className="pulih-divider-dashed mt-8 space-y-3 pt-6 text-center text-sm">
            <p className="text-ink-2">
              Belum punya akun Pasien atau PMO?{' '}
              <Link
                href="/register"
                className="font-medium text-accent-deep underline underline-offset-4 hover:text-ink"
              >
                Daftar Sekarang
              </Link>
            </p>
            <p>
              <Link
                href="/about"
                className="font-medium text-muted underline underline-offset-4 hover:text-accent-deep"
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
