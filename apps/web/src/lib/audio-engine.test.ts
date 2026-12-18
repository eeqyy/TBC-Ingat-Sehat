import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { playCue, resolveAudioAsset, stopCurrentAudio } from './audio-engine';

describe('audio-engine', () => {
  const originalAudio = globalThis.Audio;
  const originalAudioContext = globalThis.AudioContext;

  beforeEach(() => {
    vi.clearAllMocks();
    stopCurrentAudio();
  });

  afterEach(() => {
    stopCurrentAudio();
    globalThis.Audio = originalAudio;
    globalThis.AudioContext = originalAudioContext;
  });

  it('resolves Indonesian, Sundanese, and universal audio cues from AUDIO_MANIFEST', () => {
    expect(resolveAudioAsset('vo_remind_id', 'su').key).toBe('vo_remind_su');
    expect(resolveAudioAsset('vo_praise_su', 'id').key).toBe('vo_praise_id');
    expect(resolveAudioAsset('alarm_gentle', 'su').key).toBe('alarm_gentle');
    expect(resolveAudioAsset('sfx_confirm', 'su').key).toBe('sfx_confirm');
  });

  it('does not clobber newer audio or invoke WebAudio fallback when rapid playCue cancels pending play', async () => {
    const rejectCallbacks: Array<(reason?: unknown) => void> = [];
    const firstPause = vi.fn();
    const secondPause = vi.fn();
    const audioInstances: Array<{
      src: string;
      preload: string;
      currentTime: number;
      pause: ReturnType<typeof vi.fn>;
      play: ReturnType<typeof vi.fn>;
      setAttribute: ReturnType<typeof vi.fn>;
    }> = [];

    const AudioMock = vi.fn((src: string) => {
      const index = audioInstances.length;
      const instance = {
        src,
        preload: '',
        currentTime: 0,
        pause: index === 0 ? firstPause : secondPause,
        setAttribute: vi.fn(),
        play: vi.fn(() => {
          if (index === 0) {
            return new Promise<void>((_resolve, reject) => {
              rejectCallbacks.push(reject);
            });
          }
          return Promise.resolve();
        }),
      };
      audioInstances.push(instance);
      return instance;
    });

    const audioContextMock = vi.fn();
    globalThis.Audio = AudioMock as unknown as typeof Audio;
    globalThis.AudioContext = audioContextMock as unknown as typeof AudioContext;

    const firstPromise = playCue('vo_remind_id', 'id');
    const secondPromise = playCue('vo_remind_su', 'su');

    // Simulate browser rejecting superseded pending play() with AbortError after pause()
    expect(firstPause).toHaveBeenCalledTimes(1);
    rejectCallbacks[0]?.(
      new DOMException('The play() request was interrupted', 'AbortError'),
    );

    const [firstPlayed, secondPlayed] = await Promise.all([
      firstPromise,
      secondPromise,
    ]);

    expect(firstPlayed).toBe(false);
    expect(secondPlayed).toBe(true);
    expect(secondPause).not.toHaveBeenCalled();
    expect(audioContextMock).not.toHaveBeenCalled();

    // Stopping afterwards should still pause the active second audio instance
    stopCurrentAudio();
    expect(secondPause).toHaveBeenCalledTimes(1);
  });

  it('falls back gracefully to WebAudio without throwing when HTMLAudioElement.play rejects', async () => {
    const AudioMock = vi.fn(() => ({
      preload: '',
      currentTime: 0,
      pause: vi.fn(),
      setAttribute: vi.fn(),
      play: vi.fn().mockRejectedValue(new DOMException('NotAllowedError')),
    }));

    const mockOscillator = {
      type: 'sine',
      frequency: { setValueAtTime: vi.fn() },
      connect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
      onended: null as (() => void) | null,
    };
    const mockGain = {
      gain: {
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
    };
    const AudioContextMock = vi.fn(() => ({
      state: 'running',
      currentTime: 0,
      destination: {},
      resume: vi.fn().mockResolvedValue(undefined),
      close: vi.fn().mockResolvedValue(undefined),
      createOscillator: () => mockOscillator,
      createGain: () => mockGain,
    }));

    globalThis.Audio = AudioMock as unknown as typeof Audio;
    globalThis.AudioContext = AudioContextMock as unknown as typeof AudioContext;

    const played = await playCue('vo_praise_id', 'id');

    expect(played).toBe(true);
    expect(AudioContextMock).toHaveBeenCalledTimes(1);
    expect(mockOscillator.start).toHaveBeenCalledTimes(1);
  });
});
