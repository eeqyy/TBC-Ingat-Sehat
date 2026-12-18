import { parseQrPayload } from '@ingat-obat/shared';

export type PatientQrScanResult =
  | { ok: true; pmoEmail: string }
  | { ok: false; message: string };

export type PmoQrScanResult =
  | { ok: true; inviteCode: string }
  | { ok: false; message: string };

const REFERRAL_CODE_REGEX = /^[A-Z0-9]{6}$/;

/**
 * Validates QR strings scanned by a patient when linking a PMO account.
 * Accepts only `ingatobat:pmo:<email>` and rejects other payloads with friendly Indonesian copy.
 */
export function handlePatientQrScan(raw: string): PatientQrScanResult {
  const parsed = parseQrPayload(raw);
  if (!parsed.ok) {
    return {
      ok: false,
      message: parsed.error,
    };
  }

  if (parsed.kind === 'pmo') {
    return {
      ok: true,
      pmoEmail: parsed.value,
    };
  }

  if (parsed.kind === 'patient') {
    return {
      ok: false,
      message:
        'Ini adalah kode QR kartu Pasien, bukan QR akun PMO. Minta pendamping Anda membuka QR Akun PMO dari aplikasinya.',
    };
  }

  return {
    ok: false,
    message:
      'Ini adalah kode QR undangan pasien. Untuk memindai dari halaman ini, gunakan QR Akun PMO milik pendamping.',
  };
}

/**
 * Validates QR strings scanned by a PMO when linking to a patient via invite QR.
 * Accepts only `ingatobat:invite:<6-char-code>` and rejects other payloads with friendly Indonesian copy.
 */
export function handlePmoQrScan(raw: string): PmoQrScanResult {
  const parsed = parseQrPayload(raw);
  if (!parsed.ok) {
    return {
      ok: false,
      message: parsed.error,
    };
  }

  if (parsed.kind === 'invite') {
    const normalizedCode = parsed.value.trim().toUpperCase();
    if (!REFERRAL_CODE_REGEX.test(normalizedCode)) {
      return {
        ok: false,
        message:
          'Kode undangan pada QR harus terdiri dari 6 karakter huruf atau angka.',
      };
    }

    return {
      ok: true,
      inviteCode: normalizedCode,
    };
  }

  if (parsed.kind === 'patient') {
    return {
      ok: false,
      message:
        'Ini adalah kode QR kartu Pasien, bukan QR Undangan PMO. Minta pasien membuka halaman Kelola PMO untuk menampilkan QR Undangan.',
    };
  }

  return {
    ok: false,
    message:
      'Ini adalah kode QR akun PMO, bukan QR Undangan Pasien. Gunakan QR Undangan yang tampil di perangkat pasien.',
  };
}
