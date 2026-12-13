import { parseQrPayload } from '@ingat-obat/shared';

export type PatientQrScanResult =
  | { ok: true; pmoEmail: string }
  | { ok: false; message: string };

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
