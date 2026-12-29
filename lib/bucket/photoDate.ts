/** 사진 찍은 날로 기록 날짜를 채우기 */
import dayjs from 'dayjs';

import { DATE_FORMAT, todayKey } from '@/lib/date';

/** 이보다 길게 벌어진 사진들은 한 번의 여행으로 보지 않는다 */
const MAX_TRIP_DAYS = 14;

/**
 * 사진 정보(EXIF)에서 찍은 날만 꺼낸다 (YYYY-MM-DD). 없거나 이상하면 null.
 * 'DateTime'은 고치거나 저장한 때라서 쓰지 않는다. 위치 같은 다른 정보는 보지 않는다.
 */
export function takenDay(
  exif: Record<string, unknown> | null | undefined,
  today = todayKey()
): string | null {
  for (const key of ['DateTimeOriginal', 'DateTimeDigitized']) {
    const value = exif?.[key];
    if (typeof value !== 'string') continue;
    // '2026:12:27 14:03:22'
    const m = value.match(/^(\d{4})[:-](\d{2})[:-](\d{2})/);
    if (!m) continue;
    const day = `${m[1]}-${m[2]}-${m[3]}`;
    // 시계가 안 맞는 카메라: 없는 날, 너무 옛날, 앞날은 믿지 않는다
    if (dayjs(day).format(DATE_FORMAT) !== day) continue;
    if (day < '1990-01-01' || day > today) continue;
    return day;
  }
  return null;
}

/**
 * 사진 찍은 날들 → 기록 날짜. 며칠에 걸쳐 찍었으면 기간으로,
 * 너무 벌어졌으면 가장 나중 날만 쓴다. 아는 날이 없으면 null
 */
export function recordDates(
  days: (string | null)[]
): { date: string; startDate: string | null } | null {
  const sorted = days.filter((day) => day !== null).sort();
  if (sorted.length === 0) return null;
  const first = sorted[0];
  const date = sorted[sorted.length - 1];
  const span = dayjs(date).diff(dayjs(first), 'day') + 1;
  return {
    date,
    startDate: span > 1 && span <= MAX_TRIP_DAYS ? first : null,
  };
}
