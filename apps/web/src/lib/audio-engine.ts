import {
  AUDIO_MANIFEST,
  type AudioAssetEntry,
  type AudioAssetKey,
  type AudioLanguage,
} from '@ingat-obat/shared';

export type AudioCueInput = AudioAssetKey | 'remind' | 'praise' | 'alarm' | 'confirm';

let currentAudio: HTMLAudioElement | null = null;

/** Resolves an audio cue key + optional language to the matching AUDIO_MANIFEST entry. */
export function resolveAudioAsset(
  cueKey: AudioCueInput,
  language?: AudioLanguage,
): AudioAssetEntry {
  if (cueKey === 'alarm' || cueKey === 'alarm_gentle') {
    return AUDIO_MANIFEST.alarm_gentle;
  }

  if (cueKey === 'confirm' || cueKey === 'sfx_confirm') {
    return AUDIO_MANIFEST.sfx_confirm;
  }

  if (cueKey === 'praise' || cueKey === 'vo_praise_id' || cueKey === 'vo_praise_su') {
    const resolvedLang =
      language ?? (cueKey === 'vo_praise_su' ? 'su' : 'id');
    return resolvedLang === 'su'
      ? AUDIO_MANIFEST.vo_praise_su
      : AUDIO_MANIFEST.vo_praise_id;
  }

  const resolvedLang =
    language ?? (cueKey === 'vo_remind_su' ? 'su' : 'id');
  return resolvedLang === 'su'
    ? AUDIO_MANIFEST.vo_remind_su
    : AUDIO_MANIFEST.vo_remind_id;
}

/** Stops any currently playing audio element cleanly. */
export function stopCurrentAudio(): void {
  if (!currentAudio) {
    return;
  }
  try {
    currentAudio.pause();
    currentAudio.currentTime = 0;
  } catch {
    // Ignore errors from detached or stubbed audio instances
  } finally {
    currentAudio = null;
  }
}

async function playWebAudioFallback(
  category: AudioAssetEntry['category'],
): Promise<boolean> {
  if (typeof window === 'undefined') {
    return false;
  }

  const AudioCtx =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) {
    return false;
  }

  try {
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    const now = ctx.currentTime;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();

    oscillator.type = 'sine';
    const baseFreq =
      category === 'praise' || category === 'sfx' ? 587.33 : 440;
    oscillator.frequency.setValueAtTime(baseFreq, now);
    if (category === 'praise' || category === 'sfx') {
      oscillator.frequency.setValueAtTime(783.99, now + 0.12);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.12, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.36);

    oscillator.onended = () => {
      void ctx.close().catch(() => {});
    };
    return true;
  } catch {
    return false;
  }
}

/**
 * Plays a bilingual INGAT OBAT audio cue safely, respecting Safari iOS autoplay rules
 * without ever throwing unhandled promise rejections.
 */
export async function playCue(
  cueKey: AudioCueInput,
  language?: AudioLanguage,
): Promise<boolean> {
  if (typeof window === 'undefined') {
    return false;
  }

  const asset = resolveAudioAsset(cueKey, language);
  stopCurrentAudio();

  if (typeof Audio !== 'undefined') {
    let audio: HTMLAudioElement | null = null;
    try {
      audio = new Audio(asset.webPath);
      audio.preload = 'auto';
      if (typeof audio.setAttribute === 'function') {
        audio.setAttribute('playsinline', 'true');
      }
      currentAudio = audio;
      const playResult = audio.play();
      if (playResult && typeof playResult.then === 'function') {
        await playResult;
      }
      return currentAudio === audio;
    } catch {
      if (audio && currentAudio !== audio) {
        return false;
      }
      currentAudio = null;
      return playWebAudioFallback(asset.category);
    }
  }

  return playWebAudioFallback(asset.category);
}
