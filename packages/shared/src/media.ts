import type { AudioLanguage, EducationVideo, MascotState } from './types';

/** Exact keys for offline-bundled audio cues and bilingual voice-overs. */
export type AudioAssetKey =
  | 'alarm_gentle'
  | 'vo_remind_id'
  | 'vo_remind_su'
  | 'vo_praise_id'
  | 'vo_praise_su'
  | 'sfx_confirm';

/** Metadata for a single audio asset shared between web and mobile clients. */
export interface AudioAssetEntry {
  key: AudioAssetKey;
  label: string;
  webPath: string;
  mobileFile: string;
  language: AudioLanguage | 'universal';
  category: 'alarm' | 'reminder' | 'praise' | 'sfx';
}

/** Manifest of all 6 INGAT OBAT audio files for web (/media/audio/<key>.wav) and mobile (<key>.wav). */
export const AUDIO_MANIFEST: Readonly<Record<AudioAssetKey, AudioAssetEntry>> = {
  alarm_gentle: {
    key: 'alarm_gentle',
    label: 'Nada Pengingat Lembut',
    webPath: '/media/audio/alarm_gentle.wav',
    mobileFile: 'alarm_gentle.wav',
    language: 'universal',
    category: 'alarm',
  },
  vo_remind_id: {
    key: 'vo_remind_id',
    label: 'Suara Pengingat (Bahasa Indonesia)',
    webPath: '/media/audio/vo_remind_id.wav',
    mobileFile: 'vo_remind_id.wav',
    language: 'id',
    category: 'reminder',
  },
  vo_remind_su: {
    key: 'vo_remind_su',
    label: 'Suara Pengingat (Basa Sunda)',
    webPath: '/media/audio/vo_remind_su.wav',
    mobileFile: 'vo_remind_su.wav',
    language: 'su',
    category: 'reminder',
  },
  vo_praise_id: {
    key: 'vo_praise_id',
    label: 'Suara Apresiasi (Bahasa Indonesia)',
    webPath: '/media/audio/vo_praise_id.wav',
    mobileFile: 'vo_praise_id.wav',
    language: 'id',
    category: 'praise',
  },
  vo_praise_su: {
    key: 'vo_praise_su',
    label: 'Suara Apresiasi (Basa Sunda)',
    webPath: '/media/audio/vo_praise_su.wav',
    mobileFile: 'vo_praise_su.wav',
    language: 'su',
    category: 'praise',
  },
  sfx_confirm: {
    key: 'sfx_confirm',
    label: 'Efek Suara Konfirmasi',
    webPath: '/media/audio/sfx_confirm.wav',
    mobileFile: 'sfx_confirm.wav',
    language: 'universal',
    category: 'sfx',
  },
};

/** Metadata describing each visual state of the friendly 2D lung mascot. */
export interface MascotStateConfig {
  state: MascotState;
  label: string;
  altText: string;
  svgPath: string;
  captionId: string;
  captionSu: string;
}

/** Visual expression states for the INGAT OBAT 2D mascot. */
export const MASCOT_STATES: Readonly<Record<MascotState, MascotStateConfig>> = {
  idle: {
    state: 'idle',
    label: 'Tenang & Siap Mendampingi',
    altText: 'Maskot paru-paru tersenyum tenang',
    svgPath: '/media/mascot/mascot_idle.svg',
    captionId: 'Halo! Saya siap menemani jadwal minum obat Anda hari ini.',
    captionSu: 'Halo! Abdi siap ngarencangan jadwal nginum ubar anjeun dinten ieu.',
  },
  remind_wave: {
    state: 'remind_wave',
    label: 'Mengingatkan Minum Obat',
    altText: 'Maskot paru-paru melambai ramah mengingatkan jadwal obat',
    svgPath: '/media/mascot/mascot_remind_wave.svg',
    captionId: 'Waktunya minum obat! Yuk siapkan air putih dan obat Anda.',
    captionSu: 'Parantos waktosna nginum ubar! Mangga siapkeun cai herang sareng ubarna.',
  },
  celebrate_thumbs_up: {
    state: 'celebrate_thumbs_up',
    label: 'Merayakan Konfirmasi Obat',
    altText: 'Maskot paru-paru mengacungkan jempol merayakan dosis yang diminum',
    svgPath: '/media/mascot/mascot_celebrate_thumbs_up.svg',
    captionId: 'Hebat! Obat hari ini sudah diminum. Terus semangat sampai sembuh!',
    captionSu: 'Saé pisan! Ubar dinten ieu parantos diinum. Teras sumanget dugi ka cageur!',
  },
};

/** Three concise micro-education videos (30-60s, 1080p MP4 with Indonesian VTT subtitles). */
export const DEFAULT_EDUCATION_VIDEOS: readonly EducationVideo[] = [
  {
    id: 'edu-pengobatan-tuntas',
    title: 'Kenapa Obat Harus Tuntas 6 Bulan?',
    description:
      'Penjelasan singkat tentang fase intensif 2 bulan dan fase lanjutan 4 bulan agar kuman benar-benar hilang dan tidak kambuh.',
    duration_seconds: 45,
    video_url: '/media/videos/edu-pengobatan-tuntas.mp4',
    subtitle_vtt_url: '/media/videos/edu-pengobatan-tuntas.id.vtt',
    thumbnail_url: '/media/videos/edu-pengobatan-tuntas.jpg',
    category: 'dasar-pengobatan',
    sort_order: 1,
  },
  {
    id: 'edu-efek-ringan',
    title: 'Cara Nyaman Menghadapi Efek Ringan Obat',
    description:
      'Panduan praktis mengenali reaksi ringan seperti urine berwarna kemerahan dan kapan perlu segera menghubungi Puskesmas.',
    duration_seconds: 50,
    video_url: '/media/videos/edu-efek-ringan.mp4',
    subtitle_vtt_url: '/media/videos/edu-efek-ringan.id.vtt',
    thumbnail_url: '/media/videos/edu-efek-ringan.jpg',
    category: 'efek-samping',
    sort_order: 2,
  },
  {
    id: 'edu-peran-pmo',
    title: 'Peran Hangat Keluarga dan PMO di Rumah',
    description:
      'Tips sederhana bagi keluarga dan pendamping untuk mengingatkan jadwal obat dengan penuh empati tanpa membuat pasien merasa terbebani.',
    duration_seconds: 40,
    video_url: '/media/videos/edu-peran-pmo.mp4',
    subtitle_vtt_url: '/media/videos/edu-peran-pmo.id.vtt',
    thumbnail_url: '/media/videos/edu-peran-pmo.jpg',
    category: 'dukungan-keluarga',
    sort_order: 3,
  },
];
