import dayjs from 'dayjs';
import 'dayjs/locale/ko';

dayjs.locale('ko');

export const DATE_FORMAT = 'YYYY-MM-DD';

export function todayKey(): string {
  return dayjs().format(DATE_FORMAT);
}

/** Today in Korea, whatever time zone the phone is set to */
export function koreanDay(now: Date) {
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  return {
    year: kst.getUTCFullYear(),
    month: kst.getUTCMonth() + 1,
    day: kst.getUTCDate(),
  };
}

const dayOfYearKey = (m: number, d: number) => m * 100 + d;

/** Whether a day is inside a month/day window (both ends included, may wrap over the new year) */
export function inDayWindow(
  { month, day }: { month: number; day: number },
  [fm, fd]: [number, number],
  [tm, td]: [number, number]
) {
  const key = dayOfYearKey(month, day);
  const from = dayOfYearKey(fm, fd);
  const to = dayOfYearKey(tm, td);
  return from <= to ? key >= from && key <= to : key >= from || key <= to;
}
