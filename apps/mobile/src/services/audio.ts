import {
  AUDIO_MANIFEST,
  type AudioAssetKey,
  type AudioLanguage,
} from '@ingat-obat/shared';
import type * as ExpoAudioModule from 'expo-audio';
import type { AudioPlayer } from 'expo-audio';

export type NativeAudioCueInput =
  | AudioAssetKey
  | 'remind'
  | 'praise'
  | 'alarm'
  | 'confirm';

const AUDIO_ASSET_SOURCES: Readonly<Record<AudioAssetKey, number>> = {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  alarm_gentle: require('../../assets/audio/alarm_gentle.wav') as number,
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  vo_remind_id: require('../../assets/audio/vo_remind_id.wav') as number,
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  vo_remind_su: require('../../assets/audio/vo_remind_su.wav') as number,
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  vo_praise_id: require('../../assets/audio/vo_praise_id.wav') as number,
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  vo_praise_su: require('../../assets/audio/vo_praise_su.wav') as number,
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  sfx_confirm: require('../../assets/audio/sfx_confirm.wav') as number,
};

type ExpoAudioNamespace = typeof ExpoAudioModule;

let activePlayer: AudioPlayer | null = null;
let audioModeConfigured = false;

function getExpoAudioModule(): ExpoAudioNamespace | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-audio') as ExpoAudioNamespace;
  } catch {
    return null;
  }
}

/** Resolves a cue key + optional language to the matching AUDIO_MANIFEST key. */
export function resolveAudioAssetKey(
  cueKey: NativeAudioCueInput,
  language?: AudioLanguage,
): AudioAssetKey {
  if (cueKey === 'alarm' || cueKey === 'alarm_gentle') {
    return AUDIO_MANIFEST.alarm_gentle.key;
  }
  if (cueKey === 'confirm' || cueKey === 'sfx_confirm') {
    return AUDIO_MANIFEST.sfx_confirm.key;
  }
  if (
    cueKey === 'praise' ||
    cueKey === 'vo_praise_id' ||
    cueKey === 'vo_praise_su'
  ) {
    const resolvedLang = language ?? (cueKey === 'vo_praise_su' ? 'su' : 'id');
    return resolvedLang === 'su'
      ? AUDIO_MANIFEST.vo_praise_su.key
      : AUDIO_MANIFEST.vo_praise_id.key;
  }

  const resolvedLang = language ?? (cueKey === 'vo_remind_su' ? 'su' : 'id');
  return resolvedLang === 'su'
    ? AUDIO_MANIFEST.vo_remind_su.key
    : AUDIO_MANIFEST.vo_remind_id.key;
}

/** Stops and releases any active native audio player cleanly. */
export function stopNativeAudio(): void {
  if (!activePlayer) {
    return;
  }
  try {
    activePlayer.pause();
    activePlayer.remove();
  } catch {
    // Ignore errors when player was already released by the OS.
  } finally {
    activePlayer = null;
  }
}

/**
 * Plays an offline-bundled WAV reminder, praise, or alarm cue via expo-audio.
 * Never throws unhandled rejections so UI interactions remain responsive.
 */
export async function playNativeCue(
  cueKey: NativeAudioCueInput,
  language?: AudioLanguage,
): Promise<boolean> {
  const ExpoAudio = getExpoAudioModule();
  if (!ExpoAudio) {
    return false;
  }

  const resolvedKey = resolveAudioAssetKey(cueKey, language);
  const source = AUDIO_ASSET_SOURCES[resolvedKey];

  try {
    if (!audioModeConfigured) {
      await ExpoAudio.setAudioModeAsync({
        playsInSilentMode: true,
        interruptionMode: 'duckOthers',
      });
      audioModeConfigured = true;
    }

    stopNativeAudio();
    const player = ExpoAudio.createAudioPlayer(source);
    activePlayer = player;

    const sub = player.addListener('playbackStatusUpdate', (status) => {
      if (status.didJustFinish) {
        sub.remove();
        if (activePlayer === player) {
          stopNativeAudio();
        } else {
          try {
            player.remove();
          } catch {
            // Ignore cleanup errors
          }
        }
      }
    });

    player.play();
    return true;
  } catch {
    stopNativeAudio();
    return false;
  }
}
