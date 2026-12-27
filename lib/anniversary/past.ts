/**
 * 지난 기념일에 한 것: 지난 기념일 날(1주년, 100일, 생일…)에 남긴 기록을 모은다.
 * 기간 기록(여행처럼 며칠에 걸친 것)은 그 기간에 기념일이 들어 있으면 넣는다.
 * 그 기념일에 연결해 둔 것은 다른 날에 했어도 넣는다.
 */
import { allRecordPhotos, type AuthoredPhoto } from '@/lib/bucket/reviews';
import type { BucketItem } from '@/lib/bucket/types';

import { upcomingDates } from './dates';
import type { Anniversary } from './types';

/** 거슬러 셀 기념일 날 수의 한도 (매주 모임은 몇 년이면 수백 번이라) */
const MAX_PAST_DAYS = 400;

export type PastRecord = {
  item: BucketItem;
  /** 그 기념일 날 (YYYY-MM-DD) */
  date: string;
  /** '1주년', '100일', '지우 생일' */
  label: string;
  photos: AuthoredPhoto[];
};

type DateInfo = Pick<Anniversary, 'kind' | 'title' | 'date' | 'rules'>;

/** 오늘(today) 전의 기념일 날들. 가까운 날이 먼저 */
export function pastOccurrences(a: DateInfo, today: string) {
  return upcomingDates(a, a.date, MAX_PAST_DAYS)
    .filter((o) => o.date < today)
    .reverse();
}

/**
 * 지난 기념일 날에 해낸 기록. 가까운 날부터, 같은 날이면 사진 있는 것 먼저.
 * 한 기록은 한 번만 (기간 기록이 기념일 두 번에 걸쳐도 가까운 쪽에)
 */
export function pastRecords(
  a: DateInfo & { id?: string },
  items: BucketItem[],
  today: string
): PastRecord[] {
  const days = pastOccurrences(a, today);
  const out: PastRecord[] = [];
  for (const item of items) {
    const done = item.done;
    if (!done?.date) continue;
    const from =
      done.startDate && done.startDate < done.date ? done.startDate : done.date;
    const link = item.anniversary;
    const hit =
      link && link.id === a.id && link.date < today
        ? link
        : days.find((o) => o.date >= from && o.date <= done.date);
    if (!hit) continue;
    out.push({
      item,
      date: hit.date,
      label: hit.label,
      photos: allRecordPhotos(item).filter((p) => p.uri || p.path),
    });
  }
  return out.sort((x, y) =>
    x.date !== y.date
      ? x.date < y.date
        ? 1
        : -1
      : Number(y.photos.length > 0) - Number(x.photos.length > 0)
  );
}
