'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Mail,
  Phone,
  RefreshCw,
  ShieldOff,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  formatQrPayload,
  linkPmoByEmail,
  parseQrPayload,
  type IngatObatSupabaseClient,
  type PmoInvite,
  type PmoLink,
  type Profile,
} from '@ingat-obat/shared';
import { QrDisplay } from '@/components/QrDisplay';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';

const INVITE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

interface LinkedPmoEntry {
  link: PmoLink;
  pmoProfile: Pick<Profile, 'id' | 'full_name' | 'email' | 'phone'> | null;
}

function generateSixCharCode(): string {
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    const idx = Math.floor(Math.random() * INVITE_CHARS.length);
    code += INVITE_CHARS[idx];
  }
  return code;
}

async function createFreshInvite(
  supabase: IngatObatSupabaseClient,
  patientId: string,
): Promise<PmoInvite> {
  const { error: deleteError } = await supabase
    .from('pmo_invites')
    .delete()
    .eq('patient_id', patientId);

  if (deleteError) {
    throw new Error(deleteError.message);
  }

  const expiresAt = new Date(
    Date.now() + 7 * 24 * 60 * 60 * 1000,
  ).toISOString();

  let lastError = 'Gagal membuat kode undangan PMO.';
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const inviteCode = generateSixCharCode();
    const { data, error } = await supabase
      .from('pmo_invites')
      .insert({
        patient_id: patientId,
        invite_code: inviteCode,
        expires_at: expiresAt,
      })
      .select()
      .single();

    if (!error && data) {
      return data as PmoInvite;
    }
    if (error) {
      lastError = error.message;
    }
  }

  throw new Error(lastError);
}

async function fetchActiveLinkedPmos(
  supabase: IngatObatSupabaseClient,
  patientId: string,
): Promise<LinkedPmoEntry[]> {
  const { data: linksData, error: linksError } = await supabase
    .from('pmo_links')
    .select('*')
    .eq('patient_id', patientId)
    .eq('status', 'active')
    .order('created_at', { ascending: false });

  if (linksError) {
    throw new Error(linksError.message);
  }

  const activeLinks = (linksData as PmoLink[] | null) ?? [];
  if (activeLinks.length === 0) {
    return [];
  }

  const pmoIds = Array.from(new Set(activeLinks.map((item) => item.pmo_id)));
  const { data: profilesData, error: profilesError } = await supabase
    .from('profiles')
    .select('id, full_name, email, phone')
    .in('id', pmoIds);

  if (profilesError) {
    throw new Error(profilesError.message);
  }

  const profileMap = new Map<
    string,
    Pick<Profile, 'id' | 'full_name' | 'email' | 'phone'>
  >();
  for (const row of (profilesData as Array<
    Pick<Profile, 'id' | 'full_name' | 'email' | 'phone'>
  > | null) ?? []) {
    profileMap.set(row.id, row);
  }

  return activeLinks.map((link) => ({
    link,
    pmoProfile: profileMap.get(link.pmo_id) ?? null,
  }));
}

export default function PatientPmoPage() {
  const [patientId, setPatientId] = useState<string | null>(null);
  const [invite, setInvite] = useState<PmoInvite | null>(null);
  const [linkedPmos, setLinkedPmos] = useState<LinkedPmoEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [pmoIdentifier, setPmoIdentifier] = useState('');
  const [relationshipLabel, setRelationshipLabel] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [revokingLinkId, setRevokingLinkId] = useState<string | null>(null);

  const loadPmoData = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const supabase = createBrowserSupabaseClient();
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) {
        throw new Error('Sesi masuk tidak ditemukan. Silakan masuk kembali.');
      }

      const userId = authData.user.id;
      setPatientId(userId);

      const nowIso = new Date().toISOString();
      const [inviteRes, activePmos] = await Promise.all([
        supabase
          .from('pmo_invites')
          .select('*')
          .eq('patient_id', userId)
          .gt('expires_at', nowIso)
          .order('created_at', { ascending: false })
          .limit(1),
        fetchActiveLinkedPmos(supabase, userId),
      ]);

      if (inviteRes.error) {
        throw new Error(inviteRes.error.message);
      }

      const existingInvites = (inviteRes.data as PmoInvite[] | null) ?? [];
      if (existingInvites.length > 0) {
        setInvite(existingInvites[0]);
      } else {
        const created = await createFreshInvite(supabase, userId);
        setInvite(created);
      }

      setLinkedPmos(activePmos);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Gagal memuat data pendamping PMO. Silakan coba lagi.',
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPmoData();
  }, [loadPmoData]);

  async function handleRegenerateInvite() {
    if (!patientId) {
      return;
    }
    setFormError(null);
    setFormSuccess(null);
    setIsRegenerating(true);

    try {
      const supabase = createBrowserSupabaseClient();
      const fresh = await createFreshInvite(supabase, patientId);
      setInvite(fresh);
      setFormSuccess(
        `Kode undangan baru (${fresh.invite_code}) berhasil dibuat.`,
      );
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Gagal membuat kode undangan baru.',
      );
    } finally {
      setIsRegenerating(false);
    }
  }

  async function handleLinkPmo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!patientId) {
      return;
    }

    setFormError(null);
    setFormSuccess(null);

    const rawInput = pmoIdentifier.trim();
    if (!rawInput) {
      setFormError(
        'Masukkan email akun PMO atau tempel kode QR PMO terlebih dahulu.',
      );
      return;
    }

    let emailToLink = '';
    if (
      rawInput.toLowerCase().startsWith('ingatobat:') ||
      rawInput.includes(':')
    ) {
      const parsed = parseQrPayload(rawInput);
      if (!parsed.ok) {
        setFormError(parsed.error);
        return;
      }
      if (parsed.kind !== 'pmo') {
        setFormError(
          'Kode QR ini bukan QR akun PMO. Gunakan QR dari akun PMO (ingatobat:pmo:...) atau masukkan email PMO.',
        );
        return;
      }
      emailToLink = parsed.value;
    } else {
      if (!EMAIL_REGEX.test(rawInput)) {
        setFormError(
          'Format email PMO tidak valid. Periksa kembali alamat email atau tempel kode QR PMO.',
        );
        return;
      }
      emailToLink = rawInput.toLowerCase();
    }

    setIsSubmitting(true);
    try {
      const supabase = createBrowserSupabaseClient();
      await linkPmoByEmail(supabase, emailToLink, relationshipLabel.trim());
      const updatedList = await fetchActiveLinkedPmos(supabase, patientId);
      setLinkedPmos(updatedList);
      setPmoIdentifier('');
      setRelationshipLabel('');
      setFormSuccess(`PMO (${emailToLink}) berhasil ditautkan.`);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Gagal menautkan akun PMO. Pastikan email sudah terdaftar sebagai PMO.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRevokePmo(linkId: string, displayName: string) {
    if (!patientId) {
      return;
    }

    setFormError(null);
    setFormSuccess(null);
    setRevokingLinkId(linkId);

    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase
        .from('pmo_links')
        .update({ status: 'revoked', updated_at: new Date().toISOString() })
        .eq('id', linkId)
        .eq('patient_id', patientId);

      if (error) {
        throw new Error(error.message);
      }

      setLinkedPmos((prev) => prev.filter((item) => item.link.id !== linkId));
      setFormSuccess(`Akses pendampingan untuk ${displayName} telah dicabut.`);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Gagal mencabut akses PMO. Silakan coba lagi.',
      );
    } finally {
      setRevokingLinkId(null);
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
          Memuat pengaturan keluarga &amp; PMO...
        </p>
      </div>
    );
  }

  if (errorMessage) {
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
              Gagal Memuat Halaman PMO
            </h1>
            <p className="mt-1 text-sm text-[#334155]">{errorMessage}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void loadPmoData()}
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

  const inviteQrPayload = invite
    ? formatQrPayload('invite', invite.invite_code)
    : null;

  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-2xl border border-[#99F6E4] bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#0F766E]">
              Pengawas Menelan Obat
            </p>
            <h1 className="mt-1 text-2xl font-extrabold text-[#0F172A]">
              Kelola Keluarga &amp; PMO
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-[#334155]">
              Tautkan anggota keluarga atau pendamping agar mereka dapat membantu
              mengingatkan jadwal minum obat Anda.
            </p>
          </div>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#CCFBF1] text-[#0F766E]">
            <Users className="h-6 w-6" aria-hidden="true" />
          </span>
        </div>
      </section>

      {formSuccess ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-start gap-2.5 rounded-xl border border-[#86EFAC] bg-[#DCFCE7] p-4 text-sm font-bold text-[#166534]"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{formSuccess}</span>
        </div>
      ) : null}

      {formError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] p-4 text-sm font-bold text-[#991B1B]"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{formError}</span>
        </div>
      ) : null}

      {/* Referral Invite Code & QR */}
      <section
        aria-labelledby="invite-code-heading"
        className="flex flex-col gap-4 rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-sm"
      >
        <div>
          <h2
            id="invite-code-heading"
            className="text-lg font-extrabold text-[#0F172A]"
          >
            Kode Referral untuk PMO
          </h2>
          <p className="mt-1 text-sm text-[#334155]">
            Bagikan kode 6 huruf ini atau tunjukkan QR di bawah kepada keluarga
            Anda yang sudah masuk di portal PMO.
          </p>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#99F6E4] bg-[#F0FDFA] px-4 py-3">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
              Kode Referral Aktif
            </div>
            <div className="mt-0.5 font-mono text-3xl font-extrabold tracking-widest text-[#0F172A]">
              {invite?.invite_code ?? '------'}
            </div>
          </div>

          <button
            type="button"
            disabled={isRegenerating}
            onClick={() => void handleRegenerateInvite()}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#0F766E] bg-white px-4 py-2 text-sm font-bold text-[#0F766E] transition-colors hover:bg-[#CCFBF1] disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${isRegenerating ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Buat Kode Undangan Baru</span>
          </button>
        </div>

        {inviteQrPayload ? (
          <QrDisplay
            payload={inviteQrPayload}
            label="QR Undangan untuk PMO"
            sublabel="Keluarga/PMO dapat memindai atau menyalin kode ini untuk terhubung."
          />
        ) : null}
      </section>

      {/* Link PMO via Email or PMO QR */}
      <section
        aria-labelledby="add-pmo-heading"
        className="flex flex-col gap-4 rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-sm"
      >
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#CCFBF1] text-[#0F766E]">
            <UserPlus className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2
              id="add-pmo-heading"
              className="text-lg font-extrabold text-[#0F172A]"
            >
              Tambah PMO via Email atau QR PMO
            </h2>
            <p className="text-xs font-medium text-[#334155]">
              Masukkan email PMO terdaftar atau tempel kode QR resmi akun PMO
            </p>
          </div>
        </div>

        <form onSubmit={(e) => void handleLinkPmo(e)} className="flex flex-col gap-3.5">
          <div>
            <label
              htmlFor="pmo-identifier"
              className="block text-sm font-bold text-[#0F172A]"
            >
              Email Akun PMO atau Tempel Kode QR PMO
            </label>
            <input
              id="pmo-identifier"
              type="text"
              value={pmoIdentifier}
              onChange={(e) => setPmoIdentifier(e.target.value)}
              placeholder="Contoh: budi@keluarga.id atau ingatobat:pmo:budi@keluarga.id"
              className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-base text-[#0F172A] placeholder:text-[#64748B] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20"
            />
          </div>

          <div>
            <label
              htmlFor="pmo-relationship"
              className="block text-sm font-bold text-[#0F172A]"
            >
              Hubungan dengan Pasien (Opsional)
            </label>
            <input
              id="pmo-relationship"
              type="text"
              value={relationshipLabel}
              onChange={(e) => setRelationshipLabel(e.target.value)}
              placeholder="Contoh: Istri, Suami, Anak, Kader Puskesmas"
              className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-base text-[#0F172A] placeholder:text-[#64748B] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 py-3 text-base font-extrabold text-white transition-colors hover:bg-[#115E59] disabled:opacity-70"
          >
            {isSubmitting ? (
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            ) : (
              <UserPlus className="h-5 w-5" aria-hidden="true" />
            )}
            <span>Tautkan PMO</span>
          </button>
        </form>
      </section>

      {/* Active Linked PMOs List */}
      <section
        aria-labelledby="active-pmo-heading"
        className="flex flex-col gap-4 rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-sm"
      >
        <div className="flex items-center justify-between gap-2">
          <h2
            id="active-pmo-heading"
            className="text-lg font-extrabold text-[#0F172A]"
          >
            Daftar PMO Aktif ({linkedPmos.length})
          </h2>
        </div>

        {linkedPmos.length === 0 ? (
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-sm font-medium text-[#334155]">
            Belum ada PMO yang terhubung. Bagikan kode referral atau tautkan
            email akun keluarga Anda di atas.
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {linkedPmos.map(({ link, pmoProfile }) => {
              const displayName = pmoProfile?.full_name || 'Pendamping PMO';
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

                  <div className="flex flex-col gap-1 text-sm text-[#334155]">
                    {pmoProfile?.email ? (
                      <div className="flex items-center gap-2">
                        <Mail className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
                        <span>{pmoProfile.email}</span>
                      </div>
                    ) : null}
                    {pmoProfile?.phone ? (
                      <div className="flex items-center gap-2">
                        <Phone className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
                        <span>{pmoProfile.phone}</span>
                      </div>
                    ) : null}
                  </div>

                  <button
                    type="button"
                    disabled={isRevoking}
                    aria-label={`Cabut Akses ${displayName}`}
                    onClick={() => void handleRevokePmo(link.id, displayName)}
                    className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#FCA5A5] bg-white px-4 py-2.5 text-sm font-extrabold text-[#991B1B] transition-colors hover:bg-[#FEE2E2] disabled:opacity-60"
                  >
                    {isRevoking ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <ShieldOff className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>Cabut Akses</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
