'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  Info,
  Loader2,
  LogOut,
  Mail,
  Phone,
  ShieldOff,
  User,
  Users,
} from 'lucide-react';
import { formatQrPayload, type Profile } from '@ingat-obat/shared';
import { QrDisplay } from '@/components/QrDisplay';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { fetchLinkedPatients, type LinkedPatientEntry } from '../lib/pmo-data';

export default function PmoProfilePage() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [linkedPatients, setLinkedPatients] = useState<LinkedPatientEntry[]>(
    [],
  );
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [revokingLinkId, setRevokingLinkId] = useState<string | null>(null);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const loadProfileData = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const supabase = createBrowserSupabaseClient();
      const { data: authData, error: authError } =
        await supabase.auth.getUser();
      if (authError || !authData.user) {
        throw new Error('Sesi masuk tidak ditemukan. Silakan masuk kembali.');
      }

      const pmoId = authData.user.id;
      const [profileRes, patients] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', pmoId).single(),
        fetchLinkedPatients(supabase, pmoId),
      ]);

      if (profileRes.error) {
        throw new Error(profileRes.error.message);
      }

      setProfile(profileRes.data as Profile);
      setLinkedPatients(patients);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Gagal memuat profil PMO. Silakan coba lagi.',
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProfileData();
  }, [loadProfileData]);

  async function handleLeaveMonitoring(linkId: string, patientName: string) {
    if (!profile) {
      return;
    }

    setActionError(null);
    setStatusMessage(null);
    setRevokingLinkId(linkId);

    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase
        .from('pmo_links')
        .update({ status: 'revoked', updated_at: new Date().toISOString() })
        .eq('id', linkId)
        .eq('pmo_id', profile.id);

      if (error) {
        throw new Error(error.message);
      }

      setLinkedPatients((prev) =>
        prev.filter((entry) => entry.link.id !== linkId),
      );
      setStatusMessage(
        `Anda telah keluar dari pantauan untuk ${patientName}.`,
      );
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Gagal keluar dari pantauan pasien. Silakan coba lagi.',
      );
    } finally {
      setRevokingLinkId(null);
    }
  }

  async function handleSignOut() {
    setActionError(null);
    setIsSigningOut(true);

    try {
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
          Memuat profil pendamping PMO...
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
              Gagal Memuat Profil PMO
            </h1>
            <p className="mt-1 text-sm text-[#334155]">
              {errorMessage || 'Profil PMO tidak ditemukan.'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void loadProfileData()}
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

  let pmoQrPayload: string | null = null;
  if (profile.email) {
    try {
      pmoQrPayload = formatQrPayload('pmo', profile.email);
    } catch {
      pmoQrPayload = null;
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-2xl border border-[#99F6E4] bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#0F766E]">
              Identitas Pendamping
            </p>
            <h1 className="mt-1 text-2xl font-extrabold text-[#0F172A]">
              {profile.full_name}
            </h1>
            <div className="mt-2 flex flex-col gap-1 text-sm text-[#334155]">
              {profile.email ? (
                <div className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
                  <span>{profile.email}</span>
                </div>
              ) : null}
              {profile.phone ? (
                <div className="flex items-center gap-2">
                  <Phone
                    className="h-4 w-4 text-[#0F766E]"
                    aria-hidden="true"
                  />
                  <span>{profile.phone}</span>
                </div>
              ) : null}
            </div>
          </div>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#CCFBF1] text-[#0F766E]">
            <User className="h-6 w-6" aria-hidden="true" />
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

      {/* PMO QR Code for Two-Way Patient Linking */}
      {pmoQrPayload ? (
        <section aria-label="QR Akun PMO Anda" className="flex flex-col gap-2">
          <QrDisplay
            payload={pmoQrPayload}
            label="QR Akun PMO Anda"
            sublabel="Tunjukkan atau salin kode QR ini agar pasien dapat menautkan Anda langsung dari halaman Kelola PMO."
          />
        </section>
      ) : null}

      {/* Linked Patients List with Leave Monitoring Action */}
      <section
        aria-labelledby="linked-patients-heading"
        className="flex flex-col gap-4 rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-sm"
      >
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#CCFBF1] text-[#0F766E]">
            <Users className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2
              id="linked-patients-heading"
              className="text-lg font-extrabold text-[#0F172A]"
            >
              Pasien yang Dipantau ({linkedPatients.length})
            </h2>
            <p className="text-xs font-medium text-[#334155]">
              Kelola daftar pasien yang terhubung dengan akun pendamping Anda
            </p>
          </div>
        </div>

        {linkedPatients.length === 0 ? (
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-sm font-medium text-[#334155]">
            Belum ada pasien yang dipantau. Hubungkan pasien melalui kode
            referral di halaman Beranda.
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {linkedPatients.map(({ link, patientProfile }) => {
              const displayName =
                patientProfile?.full_name || 'Pasien Terhubung';
              const isRevoking = revokingLinkId === link.id;

              return (
                <li
                  key={link.id}
                  className="flex flex-col gap-3 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-extrabold text-[#0F172A]">
                        {displayName}
                      </h3>
                      {link.relationship_label ? (
                        <span className="mt-1 inline-flex rounded-full border border-[#99F6E4] bg-[#F0FDFA] px-2.5 py-0.5 text-xs font-bold text-[#0F766E]">
                          {link.relationship_label}
                        </span>
                      ) : null}
                    </div>
                    <span className="rounded-full border border-[#86EFAC] bg-[#DCFCE7] px-2.5 py-0.5 text-xs font-bold text-[#166534]">
                      Aktif
                    </span>
                  </div>

                  {patientProfile?.phone ? (
                    <div className="flex items-center gap-2 text-sm text-[#334155]">
                      <Phone
                        className="h-4 w-4 text-[#0F766E]"
                        aria-hidden="true"
                      />
                      <span>{patientProfile.phone}</span>
                    </div>
                  ) : null}

                  <button
                    type="button"
                    disabled={isRevoking}
                    aria-label={`Keluar dari Pantauan ${displayName}`}
                    onClick={() =>
                      void handleLeaveMonitoring(link.id, displayName)
                    }
                    className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#FCA5A5] bg-white px-4 py-2.5 text-sm font-extrabold text-[#991B1B] transition-colors hover:bg-[#FEE2E2] disabled:opacity-60"
                  >
                    {isRevoking ? (
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        aria-hidden="true"
                      />
                    ) : (
                      <ShieldOff className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>Keluar dari Pantauan</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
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
