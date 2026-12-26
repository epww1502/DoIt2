/**
 * The Christmas dressing: when it is on, when the opening notice may show, and the small celebration.
 * Everything here goes by the Korean date and turns itself off after December 25.
 */
import { create } from 'zustand';

import { inDayWindow, koreanDay } from '@/lib/date';

/** Same days as the Christmas collection (see SEASON_COLLECTIONS) */
export const XMAS_FROM: [number, number] = [12, 1];
export const XMAS_TO: [number, number] = [12, 25];
/** The opening notice starts later than the rest: Monday, December 21, 2026 */
const NOTICE_FROM: [number, number] = [12, 21];

export function isChristmasSeason(now: Date = new Date()) {
  return inDayWindow(koreanDay(now), XMAS_FROM, XMAS_TO);
}

/** Key kept on the phone once the opening notice was closed or tapped (a new one each year) */
export const christmasNoticeKey = (now: Date) =>
  `xmas-notice:${koreanDay(now).year}`;

/** Whether the opening notice is still to be shown: inside its dates and never closed on this phone */
export function christmasNoticeDue(now: Date, closed: string[]) {
  return (
    inDayWindow(koreanDay(now), NOTICE_FROM, XMAS_TO) &&
    !closed.includes(christmasNoticeKey(now))
  );
}

/**
 * Whether an address means the app was opened for something else (invite link, widget, share).
 * Expo Go always has an address of its own, so only the part after `/--/` counts there.
 */
export function openedForSomething(url: string | null) {
  if (!url) return false;
  if (/^exps?:\/\//.test(url)) return /\/--\/./.test(url);
  return true;
}

type CelebrationState = {
  /** When the last celebration started (ms). 0 = none yet */
  startedAt: number;
};

export const useCelebration = create<CelebrationState>(() => ({
  startedAt: 0,
}));

/** Let a little snow fall after something was added or done. Does nothing outside the season */
export function celebrateChristmas(now: Date = new Date()) {
  if (!isChristmasSeason(now)) return;
  useCelebration.setState({ startedAt: now.getTime() });
}
