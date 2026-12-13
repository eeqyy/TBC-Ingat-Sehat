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

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-[#0F172A]">
      <PublicHeader activePath="/register" />

      <main className="mx-auto w-full max-w-xl flex-1 px-4 py-8 sm:px-6">
        <div className="rounded-3xl border border-[#CBD5E1] bg-white p-6 shadow-sm sm:p-8">
          <div className="rounded-2xl bg-[#F0FDFA] p-4">
            <h1 className="text-2xl font-extrabold tracking-tight text-[#0F172A]">
              Daftar Akun INGAT OBAT
            </h1>
            <p className="mt-1 text-base text-[#334155]">
              Pilih peran Anda sebagai Pasien atau PMO (Keluarga/Pendamping).
              Akun langsung aktif tanpa perlu verifikasi email.
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
            {submitError ? (
              <div
                role="alert"
                className="rounded-xl border border-[#D97706] bg-[#FFFBEB] p-4 text-sm font-semibold text-[#92400E]"
              >
                {submitError}
              </div>
            ) : null}

            <fieldset>
              <legend className="text-base font-bold text-[#0F172A]">
                Daftar Sebagai
              </legend>
              <div
                role="radiogroup"
                aria-label="Pilih peran akun"
                className="mt-2 grid gap-3 sm:grid-cols-2"
              >
                <label
                  htmlFor="role-patient"
                  className={`flex min-h-[72px] items-start gap-3 rounded-2xl border-2 p-4 transition-colors ${
                    role === 'patient'
                      ? 'border-[#0F766E] bg-[#F0FDFA]'
                      : 'border-[#CBD5E1] bg-white hover:border-[#0F766E]'
                  }`}
                >
                  <input
                    id="role-patient"
                    type="radio"
                    name="role"
                    value="patient"
                    checked={role === 'patient'}
                    onChange={() => handleRoleChange('patient')}
                    className="mt-1 h-5 w-5 accent-[#0F766E]"
                  />
                  <span className="flex-1">
                    <span className="flex items-center gap-1.5 text-base font-bold text-[#0F172A]">
                      Pasien
                      {role === 'patient' ? (
                        <CheckCircle2
                          className="h-4 w-4 text-[#15803D]"
                          aria-hidden="true"
                        />
                      ) : null}
                    </span>
                    <span className="mt-0.5 block text-sm text-[#334155]">
                      Pasien yang menjalani pengobatan TBC harian
                    </span>
                  </span>
                </label>

                <label
                  htmlFor="role-pmo"
                  className={`flex min-h-[72px] items-start gap-3 rounded-2xl border-2 p-4 transition-colors ${
                    role === 'pmo'
                      ? 'border-[#0F766E] bg-[#F0FDFA]'
                      : 'border-[#CBD5E1] bg-white hover:border-[#0F766E]'
                  }`}
                >
                  <input
                    id="role-pmo"
                    type="radio"
                    name="role"
                    value="pmo"
                    checked={role === 'pmo'}
                    onChange={() => handleRoleChange('pmo')}
                    className="mt-1 h-5 w-5 accent-[#0F766E]"
                  />
                  <span className="flex-1">
                    <span className="flex items-center gap-1.5 text-base font-bold text-[#0F172A]">
                      PMO (Pendamping)
                      {role === 'pmo' ? (
                        <CheckCircle2
                          className="h-4 w-4 text-[#15803D]"
                          aria-hidden="true"
                        />
                      ) : null}
                    </span>
                    <span className="mt-0.5 block text-sm text-[#334155]">
                      Keluarga atau kerabat Pengawas Minum Obat
                    </span>
                  </span>
                </label>
              </div>
              <p className="mt-2 text-xs text-[#334155]">
                Akun dokter dan petugas Puskesmas dikelola langsung oleh admin
                klinik melalui halaman Masuk.
              </p>
            </fieldset>

            <div>
              <label
                htmlFor="register-full-name"
                className="block text-base font-semibold text-[#0F172A]"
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
                className="mt-2 min-h-[52px] w-full rounded-xl border border-[#94A3B8] bg-white px-4 text-base text-[#0F172A] placeholder:text-[#64748B] focus:border-[#0F766E]"
              />
              {fieldErrors.full_name ? (
                <p
                  id="register-full-name-error"
                  className="mt-1 text-sm font-medium text-[#92400E]"
                >
                  {fieldErrors.full_name}
                </p>
              ) : null}
            </div>

            {role === 'patient' ? (
              <div className="rounded-2xl border border-[#99F6E4] bg-[#F0FDFA] p-4">
                <label
                  htmlFor="register-nik"
                  className="block text-base font-semibold text-[#0F172A]"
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
                  className="mt-2 min-h-[52px] w-full rounded-xl border border-[#94A3B8] bg-white px-4 text-base tracking-wider text-[#0F172A] placeholder:text-[#64748B] focus:border-[#0F766E]"
                />
                <p
                  id="register-nik-help"
                  className="mt-1.5 text-sm text-[#334155]"
                >
                  Digunakan oleh Dokter saat pemeriksaan untuk mencari akun Anda
                  dan mengatur jadwal pengobatan.
                </p>
                {fieldErrors.nik ? (
                  <p
                    id="register-nik-error"
                    role="alert"
                    className="mt-1.5 text-sm font-semibold text-[#92400E]"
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
                  className="block text-base font-semibold text-[#0F172A]"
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
                  className="mt-2 min-h-[52px] w-full rounded-xl border border-[#94A3B8] bg-white px-4 text-base text-[#0F172A] placeholder:text-[#64748B] focus:border-[#0F766E]"
                />
                {fieldErrors.email ? (
                  <p
                    id="register-email-error"
                    className="mt-1 text-sm font-medium text-[#92400E]"
                  >
                    {fieldErrors.email}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="register-phone"
                  className="block text-base font-semibold text-[#0F172A]"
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
                  className="mt-2 min-h-[52px] w-full rounded-xl border border-[#94A3B8] bg-white px-4 text-base text-[#0F172A] placeholder:text-[#64748B] focus:border-[#0F766E]"
                />
                {fieldErrors.phone ? (
                  <p
                    id="register-phone-error"
                    className="mt-1 text-sm font-medium text-[#92400E]"
                  >
                    {fieldErrors.phone}
                  </p>
                ) : null}
              </div>
            </div>

            <div>
              <label
                htmlFor="register-language"
                className="block text-base font-semibold text-[#0F172A]"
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
                className="mt-2 min-h-[52px] w-full rounded-xl border border-[#94A3B8] bg-white px-4 text-base text-[#0F172A] focus:border-[#0F766E]"
              >
                <option value="id">Bahasa Indonesia</option>
                <option value="su">Basa Sunda</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="register-password"
                className="block text-base font-semibold text-[#0F172A]"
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
                  className="min-h-[52px] w-full rounded-xl border border-[#94A3B8] bg-white py-2 pr-14 pl-4 text-base text-[#0F172A] placeholder:text-[#64748B] focus:border-[#0F766E]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword
                      ? 'Sembunyikan kata sandi'
                      : 'Tampilkan kata sandi'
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
              {fieldErrors.password ? (
                <p
                  id="register-password-error"
                  className="mt-1 text-sm font-medium text-[#92400E]"
                >
                  {fieldErrors.password}
                </p>
              ) : null}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0F766E] px-6 text-base font-bold text-white shadow-sm transition-colors hover:bg-[#115E59] disabled:opacity-70"
            >
              {isSubmitting ? (
                <>
                  <Loader2
                    className="h-5 w-5 animate-spin"
                    aria-hidden="true"
                  />
                  Membuat Akun...
                </>
              ) : (
                <>
                  <UserPlus className="h-5 w-5" aria-hidden="true" />
                  Buat Akun & Masuk
                </>
              )}
            </button>
          </form>

          <div className="mt-6 space-y-3 border-t border-[#E2E8F0] pt-5 text-center text-base">
            <p className="text-[#334155]">
              Sudah punya akun?{' '}
              <Link
                href="/login"
                className="font-bold text-[#0F766E] underline underline-offset-4 hover:text-[#115E59]"
              >
                Masuk di Sini
              </Link>
            </p>
            <p className="text-sm text-[#334155]">
              <Link
                href="/about"
                className="font-semibold text-[#0F766E] underline underline-offset-4 hover:text-[#115E59]"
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
