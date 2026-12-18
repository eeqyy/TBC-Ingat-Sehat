'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  publicRegisterSchema,
  type AudioLanguage,
  type PublicSignupRole,
} from '@ingat-obat/shared';
import { CheckCircle2, Eye, EyeOff, Loader2, UserPlus } from 'lucide-react';
import { PublicHeader } from '@/components/PublicHeader';
import { getDashboardPathForRole } from '@/lib/routing';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';

type FieldErrors = Partial<
  Record<
    'role' | 'full_name' | 'email' | 'phone' | 'nik' | 'password' | 'preferred_language',
    string
  >
>;

function mapSignUpErrorMessage(rawMessage: string): string {
  const lower = rawMessage.toLowerCase();
  if (lower.includes('already registered') || lower.includes('already exists')) {
    return 'Email ini sudah terdaftar. Silakan masuk melalui halaman Masuk.';
  }
  if (lower.includes('nik') && (lower.includes('unique') || lower.includes('duplicate'))) {
    return 'NIK ini sudah terdaftar pada akun lain. Periksa kembali atau hubungi petugas Puskesmas.';
  }
  if (lower.includes('nik')) {
    return 'NIK pasien wajib diisi tepat 16 digit angka.';
  }
  return rawMessage || 'Pendaftaran belum berhasil. Silakan periksa data Anda.';
}

export default function RegisterPage() {
  const router = useRouter();

  const [role, setRole] = useState<PublicSignupRole>('patient');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [nik, setNik] = useState('');
  const [preferredLanguage, setPreferredLanguage] =
    useState<AudioLanguage>('id');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  function handleRoleChange(nextRole: PublicSignupRole) {
    setRole(nextRole);
    setFieldErrors((prev) => ({ ...prev, nik: undefined, role: undefined }));
    setSubmitError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);
    setFieldErrors({});

    const parsed = publicRegisterSchema.safeParse({
      role,
      full_name: fullName,
      email,
      password,
      phone,
      nik: role === 'patient' ? nik : null,
      preferred_language: preferredLanguage,
    });

    if (!parsed.success) {
      const nextErrors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (typeof key === 'string' && !(key in nextErrors)) {
          nextErrors[key as keyof FieldErrors] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      setSubmitError(
        'Mohon periksa kembali data yang ditandai pada formulir di bawah ini.',
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const normalizedEmail = parsed.data.email.toLowerCase();
      const { data, error } = await supabase.auth.signUp({
        email: normalizedEmail,
        password: parsed.data.password,
        options: {
          data: {
            role: parsed.data.role,
            full_name: parsed.data.full_name,
            phone: parsed.data.phone,
            nik: parsed.data.role === 'patient' ? (parsed.data.nik ?? null) : null,
            preferred_language: parsed.data.preferred_language,
          },
        },
      });

      if (error) {
        setSubmitError(mapSignUpErrorMessage(error.message));
        return;
      }

      let activeSession = data?.session ?? null;
      if (!activeSession) {
        try {
          const { data: signInData } = await supabase.auth.signInWithPassword({
            email: normalizedEmail,
            password: parsed.data.password,
          });
          activeSession = signInData?.session ?? null;
        } catch {
          activeSession = null;
        }
      }

      if (!activeSession) {
        setSubmitError(
          'Akun berhasil dibuat. Silakan cek email Anda atau minta admin menonaktifkan konfirmasi email di Supabase sebelum masuk.',
        );
        return;
      }

      const targetPath = getDashboardPathForRole(parsed.data.role) ?? '/patient';
      router.replace(targetPath);
      router.refresh();
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Terjadi gangguan jaringan saat mendaftar. Silakan coba lagi.';
      setSubmitError(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  const submitLabel = isSubmitting ? 'Membuat Akun…' : 'Buat Akun & Masuk';

  return (
    <div className="pulih-canvas flex min-h-screen flex-col text-ink">
      <PublicHeader activePath="/register" />

      <main className="pulih-shell flex-1 py-10 sm:py-14">
        <div className="pulih-surface mx-auto w-full max-w-xl border border-rule p-6 sm:p-10">
          <div className="border-b border-rule pb-5">
            <h1 className="font-display text-3xl font-bold tracking-tight text-ink">
              Daftar Akun Pulih
            </h1>
            <p className="mt-2 text-base text-ink-2">
              Pilih peran Anda sebagai Pasien atau PMO (Keluarga/Pendamping).
              Akun langsung aktif tanpa perlu verifikasi email.
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate className="mt-7 space-y-5">
            {submitError ? (
              <div role="alert" className="pulih-alert text-sm font-medium">
                {submitError}
              </div>
            ) : null}

            <fieldset>
              <legend className="text-sm font-medium text-ink">
                Daftar Sebagai
              </legend>
              <div
                role="radiogroup"
                aria-label="Pilih peran akun"
                className="mt-2.5 grid gap-3 sm:grid-cols-2"
              >
                <label
                  htmlFor="role-patient"
                  className={`pulih-choice ${
                    role === 'patient' ? 'pulih-choice--checked' : ''
                  }`}
                >
                  <input
                    id="role-patient"
                    type="radio"
                    name="role"
                    value="patient"
                    checked={role === 'patient'}
                    onChange={() => handleRoleChange('patient')}
                    className="mt-1 h-5 w-5 accent-accent"
                  />
                  <span className="flex-1">
                    <span className="flex items-center gap-1.5 text-base font-medium text-ink">
                      Pasien
                      {role === 'patient' ? (
                        <CheckCircle2
                          className="h-4 w-4 text-accent-deep"
                          aria-hidden="true"
                        />
                      ) : null}
                    </span>
                    <span className="mt-0.5 block text-sm text-ink-2">
                      Pasien yang menjalani pengobatan TBC harian
                    </span>
                  </span>
                </label>

                <label
                  htmlFor="role-pmo"
                  className={`pulih-choice ${
                    role === 'pmo' ? 'pulih-choice--checked' : ''
                  }`}
                >
                  <input
                    id="role-pmo"
                    type="radio"
                    name="role"
                    value="pmo"
                    checked={role === 'pmo'}
                    onChange={() => handleRoleChange('pmo')}
                    className="mt-1 h-5 w-5 accent-accent"
                  />
                  <span className="flex-1">
                    <span className="flex items-center gap-1.5 text-base font-medium text-ink">
                      PMO (Pendamping)
                      {role === 'pmo' ? (
                        <CheckCircle2
                          className="h-4 w-4 text-accent-deep"
                          aria-hidden="true"
                        />
                      ) : null}
                    </span>
                    <span className="mt-0.5 block text-sm text-ink-2">
                      Keluarga atau kerabat Pengawas Minum Obat
                    </span>
                  </span>
                </label>
              </div>
              <p className="mt-2.5 text-xs text-muted">
                Akun dokter dan petugas Puskesmas dikelola langsung oleh admin
                klinik melalui halaman Masuk.
              </p>
            </fieldset>

            <div>
              <label
                htmlFor="register-full-name"
                className="block text-sm font-medium text-ink"
              >
                Nama Lengkap
              </label>
              <input
                id="register-full-name"
                name="full_name"
                type="text"
                autoComplete="name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Nama sesuai KTP"
                aria-invalid={Boolean(fieldErrors.full_name)}
                aria-describedby={
                  fieldErrors.full_name ? 'register-full-name-error' : undefined
                }
                className="pulih-input mt-2"
              />
              {fieldErrors.full_name ? (
                <p
                  id="register-full-name-error"
                  className="mt-1.5 text-sm font-medium text-error"
                >
                  {fieldErrors.full_name}
                </p>
              ) : null}
            </div>

            {role === 'patient' ? (
              <div className="border-y border-rule bg-paper-2/60 px-4 py-4">
                <label
                  htmlFor="register-nik"
                  className="block text-sm font-medium text-ink"
                >
                  NIK (16 digit)
                </label>
                <input
                  id="register-nik"
                  name="nik"
                  type="text"
                  inputMode="numeric"
                  maxLength={16}
                  required
                  value={nik}
                  onChange={(e) => setNik(e.target.value.replace(/\D/g, ''))}
                  placeholder="Contoh: 3205010101800001"
                  aria-invalid={Boolean(fieldErrors.nik)}
                  aria-describedby={
                    fieldErrors.nik ? 'register-nik-error' : 'register-nik-help'
                  }
                  className="pulih-input pulih-mono mt-2"
                />
                <p id="register-nik-help" className="mt-1.5 text-sm text-ink-2">
                  Digunakan oleh Dokter saat pemeriksaan untuk mencari akun Anda
                  dan mengatur jadwal pengobatan.
                </p>
                {fieldErrors.nik ? (
                  <p
                    id="register-nik-error"
                    role="alert"
                    className="mt-1.5 text-sm font-medium text-error"
                  >
                    {fieldErrors.nik}
                  </p>
                ) : null}
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="register-email"
                  className="block text-sm font-medium text-ink"
                >
                  Email
                </label>
                <input
                  id="register-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@email.com"
                  aria-invalid={Boolean(fieldErrors.email)}
                  aria-describedby={
                    fieldErrors.email ? 'register-email-error' : undefined
                  }
                  className="pulih-input mt-2"
                />
                {fieldErrors.email ? (
                  <p
                    id="register-email-error"
                    className="mt-1.5 text-sm font-medium text-error"
                  >
                    {fieldErrors.email}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="register-phone"
                  className="block text-sm font-medium text-ink"
                >
                  Nomor HP / WhatsApp
                </label>
                <input
                  id="register-phone"
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="081234567890"
                  aria-invalid={Boolean(fieldErrors.phone)}
                  aria-describedby={
                    fieldErrors.phone ? 'register-phone-error' : undefined
                  }
                  className="pulih-input mt-2"
                />
                {fieldErrors.phone ? (
                  <p
                    id="register-phone-error"
                    className="mt-1.5 text-sm font-medium text-error"
                  >
                    {fieldErrors.phone}
                  </p>
                ) : null}
              </div>
            </div>

            <div>
              <label
                htmlFor="register-language"
                className="block text-sm font-medium text-ink"
              >
                Bahasa Pengingat & Suara
              </label>
              <select
                id="register-language"
                name="preferred_language"
                value={preferredLanguage}
                onChange={(e) =>
                  setPreferredLanguage(e.target.value as AudioLanguage)
                }
                className="pulih-input mt-2"
              >
                <option value="id">Bahasa Indonesia</option>
                <option value="su">Basa Sunda</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="register-password"
                className="block text-sm font-medium text-ink"
              >
                Kata Sandi
              </label>
              <div className="relative mt-2">
                <input
                  id="register-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby={
                    fieldErrors.password ? 'register-password-error' : undefined
                  }
                  className="pulih-input pr-14"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword
                      ? 'Sembunyikan kata sandi'
                      : 'Tampilkan kata sandi'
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
              {fieldErrors.password ? (
                <p
                  id="register-password-error"
                  className="mt-1.5 text-sm font-medium text-error"
                >
                  {fieldErrors.password}
                </p>
              ) : null}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="pulih-btn pulih-btn-primary w-full whitespace-nowrap !min-h-[56px]"
            >
              {isSubmitting ? (
                <Loader2
                  className="h-5 w-5 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <UserPlus className="h-5 w-5" aria-hidden="true" />
              )}
              <span>{submitLabel}</span>
            </button>
          </form>

          <div className="pulih-divider-dashed mt-8 space-y-3 pt-6 text-center text-sm">
            <p className="text-ink-2">
              Sudah punya akun?{' '}
              <Link
                href="/login"
                className="font-medium text-accent-deep underline underline-offset-4 hover:text-ink"
              >
                Masuk di Sini
              </Link>
            </p>
            <p>
              <Link
                href="/about"
                className="font-medium text-muted underline underline-offset-4 hover:text-accent-deep"
              >
                Baca Disclaimer Medis & Kredit Tim
              </Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
