/**
 * The Christmas dressing: when it is on, when the opening notices (Christmas, new year) may show, and the small celebration.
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
  return seasonNoticeDue(now, closed)?.key === 'xmas';
}

/** A notice shown once when the app opens, for a season collection (see SEASON_COLLECTIONS) */
export type SeasonNotice = {
  key: 'xmas' | 'newyear' | 'greeting';
  /** The collection it opens. It shows only while that collection has something left. null: a greeting only */
  collection: string | null;
  from: [number, number];
  to: [number, number];
  title: string;
  body: string;
  /** Snow and Christmas art on the dialog */
  christmas: boolean;
};

export const SEASON_NOTICES: SeasonNotice[] = [
  {
    key: 'xmas',
    collection: 'xmas',
    from: NOTICE_FROM,
    to: XMAS_TO,
    title: '이번 크리스마스, 뭐 할지 정했어요?',
    body: '혼자여도, 함께여도 좋은\n크리스마스 추천을 모아 뒀어요.',
    christmas: true,
  },
  {
    key: 'newyear',
    collection: 'newyear',
    from: [12, 29],
    // From January 1 on the greeting below takes over
    to: [12, 31],
    title: '새해 첫날, 뭐 할지 정했어요?',
    body: '해돋이부터 떡국까지\n새해에 하기 좋은 것을 모아 뒀어요.',
    christmas: false,
  },
  {
    key: 'greeting',
    collection: null,
    from: [1, 1],
    to: [1, 15],
    title: '새해 복 많이 받으세요~',
    body: 'DoIt2와 함께 더 많은 추억을\n쌓아갈 수 있었으면 해요~\n앞으로 더 노력할게요!',
    christmas: false,
  },
];

/** Key kept on the phone once a notice was closed or tapped. A season over the new year counts as the year it starts */
export function seasonNoticeKey(notice: SeasonNotice, now: Date) {
  if (notice.key === 'xmas') return christmasNoticeKey(now);
  const { year, month } = koreanDay(now);
  return `${notice.key}-notice:${month < notice.from[0] ? year - 1 : year}`;
}

/** The notice to show today, if any: inside its dates and never closed on this phone */
export function seasonNoticeDue(now: Date, closed: string[]) {
  const today = koreanDay(now);
  return (
    SEASON_NOTICES.find(
      (n) =>
        inDayWindow(today, n.from, n.to) &&
        !closed.includes(seasonNoticeKey(n, now))
    ) ?? null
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
