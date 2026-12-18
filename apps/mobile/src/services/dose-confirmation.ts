import type { AudioLanguage } from '@ingat-obat/shared';

export type PraiseCueKey = 'vo_praise_id' | 'vo_praise_su';

export interface ConfirmDoseWithFeedbackParams<T> {
  confirm: () => Promise<T>;
  language: AudioLanguage;
  playPraise: (cueKey: PraiseCueKey, language: AudioLanguage) => void;
}

/**
 * Executes a medication confirmation request and triggers praise audio strictly after success.
 * Ensures patients never hear celebratory feedback when network or database confirmation fails.
 */
export async function confirmDoseWithFeedback<T>({
  confirm,
  language,
  playPraise,
}: ConfirmDoseWithFeedbackParams<T>): Promise<T> {
  const confirmed = await confirm();
  const praiseKey: PraiseCueKey =
    language === 'su' ? 'vo_praise_su' : 'vo_praise_id';
  playPraise(praiseKey, language);
  return confirmed;
}

/**
 * Returns true once initial screen data has loaded so subsequent tab focuses refresh silently
 * without replacing active UI with a full-screen loading spinner.
 */
export function shouldUseSilentRefresh(hasLoadedOnce: boolean): boolean {
  return hasLoadedOnce;
}
