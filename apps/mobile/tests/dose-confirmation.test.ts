import { describe, expect, it, vi } from 'vitest';
import {
  confirmDoseWithFeedback,
  shouldUseSilentRefresh,
} from '../src/services/dose-confirmation';

describe('confirmDoseWithFeedback', () => {
  it('plays praise audio only after confirmation succeeds', async () => {
    const callOrder: string[] = [];
    const confirm = vi.fn(async () => {
      callOrder.push('confirm');
      return { id: 'log-1', status: 'taken' as const };
    });
    const playPraise = vi.fn((cueKey: 'vo_praise_id' | 'vo_praise_su') => {
      callOrder.push(`play:${cueKey}`);
    });

    const result = await confirmDoseWithFeedback({
      confirm,
      language: 'su',
      playPraise,
    });

    expect(result).toEqual({ id: 'log-1', status: 'taken' });
    expect(callOrder).toEqual(['confirm', 'play:vo_praise_su']);
    expect(playPraise).toHaveBeenCalledTimes(1);
    expect(playPraise).toHaveBeenCalledWith('vo_praise_su', 'su');
  });

  it('never plays praise audio when confirmation fails', async () => {
    const confirm = vi.fn(async () => {
      throw new Error('Network error');
    });
    const playPraise = vi.fn();

    await expect(
      confirmDoseWithFeedback({
        confirm,
        language: 'id',
        playPraise,
      }),
    ).rejects.toThrow('Network error');

    expect(playPraise).not.toHaveBeenCalled();
  });
});

describe('shouldUseSilentRefresh', () => {
  it('uses initial loading on first focus and silent refresh on subsequent focuses', () => {
    expect(shouldUseSilentRefresh(false)).toBe(false);
    expect(shouldUseSilentRefresh(true)).toBe(true);
  });
});
