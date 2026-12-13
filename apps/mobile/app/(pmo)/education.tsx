import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { VideoView, useVideoPlayer } from 'expo-video';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Clock,
  Film,
  Play,
  Subtitles,
} from 'lucide-react-native';
import {
  DEFAULT_EDUCATION_VIDEOS,
  type EducationVideo,
} from '@ingat-obat/shared';
import { mobileSupabase } from '@/lib/supabase';
import { shouldUseSilentRefresh } from '@/services/dose-confirmation';

const DEFAULT_WEB_BASE_URL = 'https://ingat-obat.vercel.app';

const CATEGORY_LABELS: Readonly<Record<string, string>> = {
  'dasar-pengobatan': 'Dasar Pengobatan',
  'efek-samping': 'Efek Ringan Obat',
  'dukungan-keluarga': 'Dukungan Keluarga & PMO',
};

const KEY_TAKEAWAYS_BY_ID: Readonly<Record<string, readonly string[]>> = {
  'edu-pengobatan-tuntas': [
    'Fase intensif 2 bulan pertama membantu menurunkan jumlah kuman dengan cepat.',
    'Fase lanjutan 4 bulan berikutnya memastikan kuman benar-benar bersih agar tidak kambuh.',
    'Dampingi pasien agar tidak menghentikan obat sendiri meski keluhan batuk sudah membaik.',
  ],
  'edu-efek-ringan': [
    'Urine berwarna kemerahan atau oranye adalah reaksi wajar dari salah satu obat TBC.',
    'Ingatkan pasien minum obat dengan air putih dan atur jadwal setelah makan ringan bila mual.',
    'Segera hubungi dokter atau Puskesmas jika muncul kulit atau mata kuning atau gatal hebat.',
  ],
  'edu-peran-pmo': [
    'Sapa dan ingatkan pasien dengan nada lembut serta penuh dukungan setiap hari.',
    'Bantu memastikan obat benar-benar diminum dan tercatat di aplikasi INGAT OBAT.',
    'Apresiasi setiap minggu yang berhasil tuntas agar semangat sembuh tetap terjaga.',
  ],
};

function resolveVideoUri(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  const baseUrl = (
    process.env.EXPO_PUBLIC_WEB_URL?.trim() || DEFAULT_WEB_BASE_URL
  ).replace(/\/+$/, '');
  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${baseUrl}${normalizedPath}`;
}

function formatDuration(seconds: number): string {
  if (seconds < 60) {
    return `${seconds} detik`;
  }
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  return rem === 0 ? `${mins} menit` : `${mins} mnt ${rem} dtk`;
}

interface InlineVideoPlayerProps {
  videoUrl: string;
  subtitleCaption: string;
  onUnavailable: () => void;
}

function InlineVideoPlayer({
  videoUrl,
  subtitleCaption,
  onUnavailable,
}: InlineVideoPlayerProps) {
  const resolvedUrl = resolveVideoUri(videoUrl);
  const player = useVideoPlayer(resolvedUrl, (instance) => {
    instance.loop = false;
    instance.play();
  });

  useEffect(() => {
    const sub = player.addListener('statusChange', (payload) => {
      if (payload.status === 'error') {
        onUnavailable();
      }
    });
    return () => {
      sub.remove();
    };
  }, [player, onUnavailable]);

  return (
    <View style={styles.playerWrapper}>
      <VideoView
        player={player}
        style={styles.videoView}
        nativeControls
        contentFit="contain"
      />
      <View style={styles.subtitleOverlayBar}>
        <Subtitles size={16} color="#CCFBF1" />
        <Text style={styles.subtitleOverlayText}>{subtitleCaption}</Text>
      </View>
    </View>
  );
}

export default function PmoEducationScreen() {
  const [videos, setVideos] = useState<EducationVideo[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const [unavailableVideoIds, setUnavailableVideoIds] = useState<
    Record<string, boolean>
  >({});

  const hasLoadedOnceRef = useRef(false);

  const loadVideos = useCallback(
    async (mode: 'initial' | 'refresh' | 'silent' = 'initial') => {
      if (mode === 'refresh') {
        setIsRefreshing(true);
      } else if (mode === 'initial') {
        setIsLoading(true);
      }
      if (mode !== 'silent') {
        setErrorMessage(null);
      }

      try {
        const { data, error } = await mobileSupabase
          .from('education_videos')
          .select('*')
          .order('sort_order', { ascending: true });

        if (error) {
          throw new Error(error.message);
        }

        const rows = (data as EducationVideo[] | null) ?? [];
        setVideos(rows.length > 0 ? rows : [...DEFAULT_EDUCATION_VIDEOS]);
        setErrorMessage(null);
      } catch (err) {
        if (mode !== 'silent' || !hasLoadedOnceRef.current) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : 'Gagal memuat daftar video edukasi dari server.',
          );
        }
        if (!hasLoadedOnceRef.current) {
          setVideos([...DEFAULT_EDUCATION_VIDEOS]);
        }
      } finally {
        hasLoadedOnceRef.current = true;
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [],
  );

  useFocusEffect(
    useCallback(() => {
      const mode = shouldUseSilentRefresh(hasLoadedOnceRef.current)
        ? 'silent'
        : 'initial';
      void loadVideos(mode);
    }, [loadVideos]),
  );

  const markVideoUnavailable = useCallback((videoId: string) => {
    setUnavailableVideoIds((prev) =>
      prev[videoId] ? prev : { ...prev, [videoId]: true },
    );
  }, []);

  if (isLoading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#0F766E" />
          <Text style={styles.loadingText}>
            Memuat Pojok Edukasi PMO...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void loadVideos('refresh')}
            tintColor="#0F766E"
          />
        }
      >
        <View style={styles.heroCard}>
          <View style={styles.headerRow}>
            <View style={styles.flex}>
              <Text style={styles.heroTag}>POJOK EDUKASI MIKRO PMO</Text>
              <Text style={styles.heroTitle}>Panduan & Video Edukasi</Text>
              <Text style={styles.heroSubtitle}>
                Materi ringkas 30 sampai 60 detik dengan teks Bahasa Indonesia
                untuk membantu Anda mendampingi pasien dengan hangat dan tepat.
              </Text>
            </View>
            <View style={styles.iconSquareTeal}>
              <BookOpen size={22} color="#0F766E" />
            </View>
          </View>
        </View>

        {errorMessage ? (
          <View style={styles.warningCard}>
            <View style={styles.rowGap}>
              <AlertCircle size={20} color="#92400E" />
              <View style={styles.flex}>
                <Text style={styles.warningTitle}>
                  Menampilkan materi edukasi bawaan karena koneksi server
                  terkendala.
                </Text>
                <Text style={styles.warningSub}>{errorMessage}</Text>
              </View>
            </View>
            <Pressable
              onPress={() => void loadVideos('initial')}
              accessibilityRole="button"
              style={styles.warningButton}
            >
              <Text style={styles.warningButtonText}>
                Muat Ulang dari Server
              </Text>
            </Pressable>
          </View>
        ) : null}

        {videos.length === 0 ? (
          <View style={styles.emptyCard}>
            <Film size={36} color="#0F766E" />
            <Text style={styles.emptyTitle}>Belum Ada Video Edukasi</Text>
            <Text style={styles.bodyText}>
              Materi video edukasi sedang disiapkan oleh tim Puskesmas.
            </Text>
          </View>
        ) : (
          videos.map((video, index) => {
            const categoryLabel =
              CATEGORY_LABELS[video.category] ?? video.category;
            const takeaways = KEY_TAKEAWAYS_BY_ID[video.id];
            const isActive = activeVideoId === video.id;
            const isUnavailable = Boolean(unavailableVideoIds[video.id]);
            const subtitleCaption =
              takeaways && takeaways.length > 0
                ? takeaways[0]
                : video.description;

            return (
              <View key={video.id} style={styles.videoCard}>
                <View style={styles.metaRow}>
                  <View style={styles.categoryPill}>
                    <Text style={styles.categoryPillText}>
                      {index + 1}. {categoryLabel}
                    </Text>
                  </View>
                  <View style={styles.metaRight}>
                    <View style={styles.metaBadge}>
                      <Clock size={14} color="#0F766E" />
                      <Text style={styles.metaBadgeText}>
                        {formatDuration(video.duration_seconds)}
                      </Text>
                    </View>
                    <View style={styles.metaBadge}>
                      <Subtitles size={14} color="#0F766E" />
                      <Text style={styles.metaBadgeText}>Subtitle ID</Text>
                    </View>
                  </View>
                </View>

                <Text style={styles.videoTitle}>{video.title}</Text>
                <Text style={styles.bodyText}>{video.description}</Text>

                {isActive && !isUnavailable ? (
                  <InlineVideoPlayer
                    videoUrl={video.video_url}
                    subtitleCaption={subtitleCaption}
                    onUnavailable={() => markVideoUnavailable(video.id)}
                  />
                ) : (
                  <Pressable
                    onPress={() => {
                      setUnavailableVideoIds((prev) => ({
                        ...prev,
                        [video.id]: false,
                      }));
                      setActiveVideoId(video.id);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Putar Video ${video.title}`}
                    style={({ pressed }) => [
                      styles.playPosterBox,
                      pressed && styles.playPosterBoxPressed,
                    ]}
                  >
                    <View style={styles.playCircle}>
                      <Play size={26} color="#FFFFFF" />
                    </View>
                    <Text style={styles.playPosterText}>
                      {isUnavailable
                        ? 'Coba Putar Video Lagi'
                        : 'Putar Video Edukasi'}
                    </Text>
                    <Text style={styles.playPosterSub}>
                      Tersedia teks ringkasan Bahasa Indonesia di bawah
                    </Text>
                  </Pressable>
                )}

                {isUnavailable ? (
                  <View style={styles.unavailableBanner}>
                    <Text style={styles.unavailableText}>
                      Video belum tersedia di perangkat atau jaringan saat ini.
                      Anda tetap dapat membaca ringkasan materi utama di bawah
                      ini.
                    </Text>
                  </View>
                ) : null}

                <View style={styles.takeawayBox}>
                  <Text style={styles.takeawayHeading}>
                    RINGKASAN MATERI UTAMA
                  </Text>
                  {takeaways && takeaways.length > 0 ? (
                    <View style={styles.takeawayList}>
                      {takeaways.map((point) => (
                        <View key={point} style={styles.takeawayItem}>
                          <CheckCircle2 size={18} color="#0F766E" />
                          <Text style={styles.takeawayText}>{point}</Text>
                        </View>
                      ))}
                    </View>
                  ) : (
                    <Text style={styles.takeawayText}>
                      Putar video edukasi di atas dengan subtitle Bahasa
                      Indonesia, dan konsultasikan ke Puskesmas bila ada
                      pertanyaan lanjutan.
                    </Text>
                  )}
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 16,
    paddingBottom: 28,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  loadingText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
  },
  heroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#99F6E4',
    padding: 18,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  rowGap: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  heroTag: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F766E',
    letterSpacing: 0.4,
  },
  heroTitle: {
    marginTop: 2,
    fontSize: 23,
    fontWeight: '800',
    color: '#0F172A',
  },
  heroSubtitle: {
    marginTop: 6,
    fontSize: 14,
    color: '#334155',
    lineHeight: 21,
  },
  iconSquareTeal: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#CCFBF1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  warningCard: {
    backgroundColor: '#FFFBEB',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#F59E0B',
    padding: 16,
    gap: 12,
  },
  warningTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#92400E',
  },
  warningSub: {
    marginTop: 2,
    fontSize: 13,
    color: '#92400E',
  },
  warningButton: {
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: '#B45309',
    alignItems: 'center',
    justifyContent: 'center',
  },
  warningButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  videoCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: 18,
    gap: 12,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  categoryPill: {
    backgroundColor: '#F0FDFA',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#99F6E4',
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  categoryPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F766E',
  },
  metaRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F8FAFC',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  metaBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  videoTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0F172A',
    lineHeight: 25,
  },
  bodyText: {
    fontSize: 15,
    color: '#334155',
    lineHeight: 22,
  },
  playerWrapper: {
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#0F172A',
  },
  videoView: {
    width: '100%',
    aspectRatio: 16 / 9,
    backgroundColor: '#0F172A',
  },
  subtitleOverlayBar: {
    backgroundColor: '#1E293B',
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  subtitleOverlayText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#F8FAFC',
    lineHeight: 18,
  },
  playPosterBox: {
    minHeight: 156,
    borderRadius: 16,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
    gap: 8,
  },
  playPosterBoxPressed: {
    backgroundColor: '#1E293B',
  },
  playCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#0F766E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playPosterText: {
    fontSize: 17,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  playPosterSub: {
    fontSize: 13,
    color: '#CBD5E1',
    textAlign: 'center',
  },
  unavailableBanner: {
    backgroundColor: '#FFFBEB',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FCD34D',
    padding: 12,
  },
  unavailableText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#92400E',
    lineHeight: 19,
  },
  takeawayBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 8,
  },
  takeawayHeading: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F766E',
    letterSpacing: 0.4,
  },
  takeawayList: {
    gap: 8,
  },
  takeawayItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  takeawayText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
    lineHeight: 20,
  },
});
