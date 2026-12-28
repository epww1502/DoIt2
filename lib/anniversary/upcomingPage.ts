/**
 * 다가오는 일정 화면: 가까운 것부터 count줄. 내리면 count를 늘려 이어 보여준다.
 * 기념일과 특별한 날은 해마다 돌아와서 끝이 없으니, 줄 수를 채울 때까지 한 해씩 더 만든다.
 */
import dayjs from 'dayjs';

import type { Upcoming } from '@/lib/bucket/upcoming';
import type { BucketItem } from '@/lib/bucket/types';
import { upcomingSpecialDates } from '@/lib/specialDays';

import type { Anniversary } from './types';
import {
  allUpcomingAnniversaries,
  mixUpcoming,
  type MixedGroup,
  type UpcomingRowEntry,
} from './upcoming';

/** 음력 날짜 표가 2050년까지라 그때까지만 만든다 */
const LAST_YEAR = 2050;

export type PageGroup = MixedGroup & {
  /** 이 묶음에 있는 것 모두 (아직 안 보이는 줄도 센다) */
  size: number;
};

const dateOf = (row: UpcomingRowEntry) => {
  if (row.type === 'anniversary') return row.entry.date;
  if (row.type === 'special') return row.special.date;
  return row.type === 'course' ? row.date : row.item.goal!.date;
};

const rowSize = (row: UpcomingRowEntry) =>
  row.type === 'course' ? row.items.length : 1;

export function upcomingPage({
  upcoming,
  anniversaries,
  items,
  today,
  specials,
  spaceOf,
  count,
}: {
  upcoming: Upcoming;
  anniversaries: Anniversary[];
  items: BucketItem[];
  today: string;
  /** 설날 같은 특별한 날도 보일지 */
  specials: boolean;
  spaceOf?: (item: BucketItem) => string | null;
  count: number;
}): { groups: PageGroup[]; more: boolean } {
  const endless = specials || anniversaries.length > 0;
  const lastYear = Math.max(LAST_YEAR, dayjs(today).year() + 1);
  let year = endless ? dayjs(today).year() + 1 : lastYear;
  for (; ; year++) {
    const until = `${year}-12-31`;
    const days = dayjs(until).diff(dayjs(today), 'day');
    const mixed = mixUpcoming(
      upcoming,
      allUpcomingAnniversaries(anniversaries, items, today, until),
      today,
      specials ? upcomingSpecialDates(today, days) : [],
      spaceOf
    );
    const complete = year >= lastYear;
    // 아직 만들지 않은 해의 일정은 빼 둔다 (먼저 보이면 그 위에 새 줄이 끼어든다)
    const groups = complete
      ? mixed.groups
      : mixed.groups
          .map((g) => ({
            ...g,
            rows: g.rows.filter((row) => dateOf(row) <= until),
          }))
          .filter((g) => g.rows.length > 0);
    const total = groups.reduce((n, g) => n + g.rows.length, 0);
    if (total < count && !complete) continue;
    return {
      groups: firstRows(groups, count),
      more: !complete || total > count,
    };
  }
}

/** 앞에서부터 count줄만 */
function firstRows(groups: MixedGroup[], count: number): PageGroup[] {
  const out: PageGroup[] = [];
  let left = count;
  for (const group of groups) {
    if (left <= 0) break;
    out.push({
      ...group,
      rows: group.rows.slice(0, left),
      size: group.rows.reduce((n, row) => n + rowSize(row), 0),
    });
    left -= group.rows.length;
  }
  return out;
}
