/**
 * The look of the year recap, chosen by the Korean date: a Christmas present from December 20 through 25,
 * a New Year's Eve night until the home entry closes, and the person's own theme color otherwise.
 */
import { isChristmasSeason } from '@/lib/christmas';

import { recapCardYear } from './yearRecap';

export type RecapTheme = 'xmas' | 'yearend' | 'plain';

/** Fixed colors: a saved picture looks the same in light and dark mode */
const THEME_COLOR = { xmas: '#1F5C4A', yearend: '#27315F' } as const;
export const RECAP_GOLD = '#FFD166';

/** `year` is the year being looked back on. Only the year that is ending gets dressed up */
export function recapTheme(year: number | null, now: Date): RecapTheme {
  if (recapCardYear(year, now) === null) return 'plain';
  return isChristmasSeason(now) ? 'xmas' : 'yearend';
}

/** Cover background and accent color. `primary` is the person's theme color */
export const recapColor = (theme: RecapTheme, primary: string) =>
  theme === 'plain' ? primary : THEME_COLOR[theme];
