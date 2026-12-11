import type { AudioLanguage } from './types';

/** Indonesian time-of-day greeting buckets. */
export type TimeOfDayBucket = 'pagi' | 'siang' | 'sore' | 'malam';

const HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Maps an HH:MM 24-hour clock string to an Indonesian time-of-day bucket. */
export function getTimeOfDayBucket(hhmm: string): TimeOfDayBucket {
  const match = HHMM_REGEX.exec(hhmm.trim());
  if (!match) {
    throw new Error(`Format jam harus HH:MM (contoh: 07:00), diterima: ${hhmm}`);
  }

  const hour = Number(match[1]);
  if (hour >= 4 && hour <= 10) {
    return 'pagi';
  }
  if (hour >= 11 && hour <= 14) {
    return 'siang';
  }
  if (hour >= 15 && hour <= 17) {
    return 'sore';
  }
  return 'malam';
}

/** Normalizes Indonesian phone numbers (e.g. 08... or +62 8...) into WhatsApp-ready 628... digits. */
export function normalizeIndonesianPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) {
    return '';
  }
  if (digits.startsWith('0')) {
    return `62${digits.slice(1)}`;
  }
  if (digits.startsWith('62')) {
    return digits;
  }
  if (digits.startsWith('8')) {
    return `62${digits}`;
  }
  return digits;
}

/** Builds a wa.me deep link with a warm, stigma-free supportive reminder in Indonesian or Sundanese. */
export function buildSupportiveWhatsAppUrl(
  phone: string,
  patientName: string,
  language: AudioLanguage,
): string {
  const normalizedPhone = normalizeIndonesianPhone(phone);
  const trimmedName = patientName.trim();
  const safeName = trimmedName || 'Bapak/Ibu';

  const message =
    language === 'su'
      ? `Halo ${safeName}, mugia dinten ieu salawasna séhat sareng sumanget. Ngemutan deui kalayan nyaah kana jadwal nginum ubar dinten ieu nya. Upami parantos diinum atanapi peryogi bantosan, wartosan nya. Kami salawasna ngadukung kaséhatan anjeun!`
      : `Halo ${safeName}, semoga hari ini sehat dan penuh semangat. Sekadar mengingatkan dengan hangat untuk jadwal minum obat hari ini ya. Jika sudah diminum atau butuh bantuan, kabari ya. Kami selalu mendukung kesembuhan Anda!`;

  return `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}`;
}
