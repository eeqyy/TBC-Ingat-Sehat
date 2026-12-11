/** Supported two-way QR payload categories in INGAT OBAT. */
export type QrPayloadKind = 'patient' | 'invite' | 'pmo';

/** Discriminated result returned by parseQrPayload. */
export type QrParseResult =
  | { ok: true; kind: QrPayloadKind; value: string }
  | { ok: false; error: string };

const QR_NAMESPACE = 'ingatobat';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Formats an official INGAT OBAT QR payload string. */
export function formatQrPayload(kind: QrPayloadKind, value: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error('Nilai kode QR tidak boleh kosong.');
  }

  if (kind === 'pmo') {
    if (!EMAIL_REGEX.test(trimmed)) {
      throw new Error('Alamat email PMO tidak valid untuk membuat kode QR.');
    }
    return `${QR_NAMESPACE}:pmo:${trimmed.toLowerCase()}`;
  }

  if (/\s/.test(trimmed)) {
    throw new Error('Kode QR tidak boleh mengandung spasi.');
  }

  return `${QR_NAMESPACE}:${kind}:${trimmed}`;
}

/** Strictly parses official INGAT OBAT QR strings and rejects invalid input with friendly Indonesian errors. */
export function parseQrPayload(raw: string): QrParseResult {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!trimmed) {
    return {
      ok: false,
      error: 'Kode QR kosong. Silakan pindai ulang kode QR resmi INGAT OBAT.',
    };
  }

  const parts = trimmed.split(':');
  if (parts.length !== 3 || parts[0] !== QR_NAMESPACE) {
    return {
      ok: false,
      error:
        'Kode QR tidak dikenali. Pastikan Anda memindai kode QR resmi aplikasi INGAT OBAT.',
    };
  }

  const [, rawKind, rawValue] = parts;
  const value = rawValue.trim();

  if (rawKind === 'patient') {
    if (!value || /\s/.test(value)) {
      return {
        ok: false,
        error:
          'Kode pasien pada QR tidak valid. Minta pasien menampilkan ulang QR miliknya.',
      };
    }
    return { ok: true, kind: 'patient', value };
  }

  if (rawKind === 'invite') {
    if (!value || /\s/.test(value)) {
      return {
        ok: false,
        error:
          'Kode undangan PMO pada QR tidak valid. Silakan buat kode undangan baru.',
      };
    }
    return { ok: true, kind: 'invite', value };
  }

  if (rawKind === 'pmo') {
    if (!EMAIL_REGEX.test(value)) {
      return {
        ok: false,
        error:
          'Alamat email PMO pada QR tidak valid. Pastikan PMO menampilkan QR akun yang benar.',
      };
    }
    return { ok: true, kind: 'pmo', value: value.toLowerCase() };
  }

  return {
    ok: false,
    error:
      'Jenis kode QR tidak didukung. Gunakan QR Pasien, Undangan, atau PMO resmi INGAT OBAT.',
  };
}
