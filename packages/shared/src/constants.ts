import type { DailyEncouragement, WeeklyBadge } from './types';

/** Default schedule timezone (WIB / UTC+7). */
export const DEFAULT_TIMEZONE = 'Asia/Jakarta';

/** Standard total TB treatment duration in calendar days (6 months). */
export const DEFAULT_DURATION_DAYS = 180;

/** Standard intensive phase duration in calendar days (2 months). */
export const DEFAULT_INTENSIVE_DAYS = 60;

/** Grace window in milliseconds to undo an accidental dose confirmation. */
export const UNDO_WINDOW_MS = 10_000;

/** Stigma-free daily encouragement messages in Indonesian (id) and Sundanese (su). */
export const DAILY_ENCOURAGEMENTS: readonly DailyEncouragement[] = [
  {
    id: 'Satu langkah hari ini membawa tubuh lebih kuat dan sehat. Terus semangat!',
    su: 'Saléngkah dinten ieu ngajantenkeun awak langkung kiat sareng séhat. Teras sumanget!',
  },
  {
    id: 'Setiap tablet yang diminum tepat waktu adalah hadiah terbaik untuk kesembuhan Anda.',
    su: 'Unggal ubar anu diinum pas waktosna mangrupikeun kado pangsaéna pikeun kaséhatan anjeun.',
  },
  {
    id: 'Anda tidak berjalan sendirian; keluarga dan tenaga kesehatan selalu mendukung Anda.',
    su: 'Anjeun henteu leumpang nyalira; kulawarga sareng patugas kaséhatan salawasna ngadukung anjeun.',
  },
  {
    id: 'Minum obat secara teratur hari ini menjaga napas tetap lega di hari esok.',
    su: 'Nginum ubar sacara teratur dinten ieu ngajaga napas tetep lega pikeun énjing jaganing géto.',
  },
  {
    id: 'Kesembuhan butuh kesabaran, dan Anda sudah melakukan hal yang hebat hari ini.',
    su: 'Cageur téh peryogi kasabaran, sareng anjeun parantos ngalakukeun hal anu saé pisan dinten ieu.',
  },
  {
    id: 'Tetap tenang dan rutin minum obat; hari demi hari tubuh Anda sedang pulih.',
    su: 'Sing tenang sareng rutin nginum ubar; sadidinten awak anjeun nuju pulih deui.',
  },
  {
    id: 'Terima kasih sudah peduli pada kesehatan diri sendiri dan orang-orang tercinta.',
    su: 'Hatur nuhun parantos nyaah ka kaséhatan diri sorangan sareng kulawarga anu dipikacinta.',
  },
  {
    id: 'Jangan ragu menghubungi Puskesmas atau pendamping bila ada keluhan ringan.',
    su: 'Ulah asa-asa ngahubungi Puskesmas atanapi kulawarga upami aya karerepet sakedik.',
  },
  {
    id: 'Kedisiplinan kecil hari ini adalah kemenangan besar bagi masa depan yang sehat.',
    su: 'Disiplin alit dinten ieu mangrupikeun kameunangan ageung pikeun mangsa hareup anu séhat.',
  },
  {
    id: 'Istirahat cukup, makan bergizi, dan minum obat sesuai jadwal adalah kunci pulih.',
    su: 'Istirahat anu cekap, tuang anu bergizi, sareng nginum ubar luyu sareng jadwal nyaéta konci cageur.',
  },
  {
    id: 'Setiap hari yang tuntas dijalani adalah bukti ketangguhan Anda.',
    su: 'Unggal dinten anu réngsé dilakonan mangrupikeun bukti kakuatan sareng sumanget anjeun.',
  },
  {
    id: 'Pengobatan tuntas melindungi diri Anda sekaligus menjaga lingkungan sekitar tetap sehat.',
    su: 'Pangobatan nepi ka réngsé ngajagi diri anjeun sakaligus ngajaga kulawarga tetep séhat.',
  },
  {
    id: 'Bangga pada diri sendiri! Sedikit demi sedikit, perjalanan menuju sembuh semakin dekat.',
    su: 'Reueus ka diri sorangan! Sakedik demi sakedik, jalan ka cageur téh beuki caket.',
  },
  {
    id: 'Semoga hari ini penuh ketenangan, kekuatan, dan kemajuan yang baik untuk kesehatan Anda.',
    su: 'Mugia dinten ieu pinuh ku katenangan, kakuatan, sareng kamajuan anu saé pikeun kaséhatan anjeun.',
  },
];

const WEEKLY_BADGE_TITLES: readonly string[] = [
  'Langkah Pertama',
  'Ritme Baik',
  'Tiga Pekan Tangguh',
  'Genap Sebulan',
  'Konsisten Hebat',
  'Enam Pekan Stabil',
  'Semangat Terjaga',
  'Delapan Pekan Kuat',
  'Gerbang Fase Lanjutan',
  'Sepuluh Pekan Setia',
  'Napas Lebih Lega',
  'Tiga Bulan Tuntas',
  'Separuh Perjalanan',
  'Terus Melaju',
  'Lima Belas Pekan',
  'Empat Bulan Tangguh',
  'Kian Mendekat',
  'Delapan Belas Pekan',
  'Sembilan Belas Pekan',
  'Lima Bulan Kuat',
  'Dua Puluh Satu Pekan',
  'Dua Puluh Dua Pekan',
  'Tiga Pekan Tersisa',
  'Hampir Garis Akhir',
  'Selangkah Lagi',
  'Pemenang Pengobatan',
];

/** 26 weekly milestone badges covering the full 180-day TB treatment journey. */
export const WEEKLY_BADGES: readonly WeeklyBadge[] = WEEKLY_BADGE_TITLES.map(
  (title, index): WeeklyBadge => {
    const week = index + 1;
    const phase = week <= 9 ? 'intensive' : 'continuation';
    const description =
      week === 26
        ? 'Seluruh dosis terjadwal hingga pekan ke-26 berhasil diselesaikan.'
        : `Semua dosis terjadwal pada pekan ke-${week} berhasil diminum tuntas.`;

    return {
      week,
      title,
      description,
      phase,
    };
  },
);
