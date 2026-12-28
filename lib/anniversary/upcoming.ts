/**
 * 다가오는 일정에 기념일을 섞는다. 홈에서는 기념일마다 다음 한 번만, 가까운 것 몇 개만.
 * 다가오는 일정 화면에서는 내릴수록 그 뒤의 날도 이어서 보여 준다 (upcomingPage).
 * 특별한 날(설날)도 함께 섞는다. 그날로 정해 둔 버킷리스트가 있으면 따로 보이지 않고 기념일 줄 밑에 붙는다.
 */
import dayjs from 'dayjs';

import { groupOf, type Upcoming } from '@/lib/bucket/upcoming';
import { dayCourses } from '@/lib/bucket/nearby';
import type { BucketItem } from '@/lib/bucket/types';
import { DATE_FORMAT } from '@/lib/date';
import type { SpecialDate } from '@/lib/specialDays';

import { upcomingDates } from './dates';
import { isPlannedFor } from './link';
import type { Anniversary } from './types';

/** 며칠 안에 오는 기념일만 */
export const ANNIVERSARY_WINDOW_DAYS = 60;
/** 다가오는 일정에 섞는 기념일 수 (정기 모임은 따로 가장 가까운 하나만 더한다) */
export const MAX_UPCOMING_ANNIVERSARIES = 3;

export type UpcomingAnniversary = {
  anniversary: Anniversary;
  date: string;
  label: string;
  /** 그날 하기로 한 (아직 안 한) 버킷리스트. 연결된 것은 다른 날로 잡았어도 들어 있다 */
  planned: BucketItem[];
};

/** 자주 오는 정기 모임 (맨 위에 둔 것은 다른 기념일처럼 센다) */
const minor = (a: Anniversary) => a.kind === 'meet' && !a.pinned;

/** 가까운 기념일 몇 개 (기념일마다 다음 한 번) */
export function upcomingAnniversaries(
  anniversaries: Anniversary[],
  items: BucketItem[],
  today: string,
  {
    days = ANNIVERSARY_WINDOW_DAYS,
    max = MAX_UPCOMING_ANNIVERSARIES,
  }: { days?: number; max?: number } = {}
): UpcomingAnniversary[] {
  const last = dayjs(today).add(days, 'day').format(DATE_FORMAT);
  const alive = new Set(anniversaries.map((a) => a.id));
  const near = anniversaries
    .flatMap((anniversary) => {
      const next = upcomingDates(anniversary, today, 1)[0];
      if (!next || next.date > last) return [];
      return [
        {
          anniversary,
          date: next.date,
          label: next.label,
          planned: items.filter((it) =>
            isPlannedFor(it, anniversary.id, next.date, alive)
          ),
        },
      ];
    })
    .sort(
      (x, y) =>
        x.date.localeCompare(y.date) ||
        Number(y.anniversary.pinned) - Number(x.anniversary.pinned)
    );
  // 큰 날은 가까운 max개, 정기 모임은 매주 돌아와서 가장 가까운 하나만 (모임이 생일을 밀어내지 않게)
  const big = near.filter((e) => !minor(e.anniversary)).slice(0, max);
  const meet = near.find((e) => minor(e.anniversary));
  return [...big, ...(meet ? [meet] : [])].sort((x, y) =>
    x.date.localeCompare(y.date)
  );
}

/** 이보다 자주 오는 날은 목록을 가득 채워서 다음 한 번만 보여준다 */
const OFTEN_DAYS = 28;

/** 이 기념일이 며칠마다 오는지 (규칙이 여럿이면 가장 잦은 것) */
function everyDays(a: Anniversary) {
  const each = { week: 7, month: 28, year: 365, lunar: 354 };
  return Math.min(
    ...a.rules.map((r) => (r.type === 'days' ? r.n : each[r.type])),
    365
  );
}

/** until까지 오는 기념일 모두, 가까운 날부터 (100일, 200일, 1주년이 각각 나온다) */
export function allUpcomingAnniversaries(
  anniversaries: Anniversary[],
  items: BucketItem[],
  today: string,
  until: string
): UpcomingAnniversary[] {
  const alive = new Set(anniversaries.map((a) => a.id));
  const span = dayjs(until).diff(dayjs(today), 'day');
  return anniversaries
    .flatMap((anniversary) => {
      const every = everyDays(anniversary);
      const often = minor(anniversary) || every < OFTEN_DAYS;
      // 규칙마다 이만큼씩 찾은 뒤 날짜로 거른다
      const times =
        (Math.ceil(span / every) + 1) * Math.max(1, anniversary.rules.length);
      return upcomingDates(anniversary, today, often ? 1 : times)
        .filter(({ date }) => date <= until)
        .map(({ date, label }) => ({
          anniversary,
          date,
          label,
          planned: items.filter((it) =>
            isPlannedFor(it, anniversary.id, date, alive)
          ),
        }));
    })
    .sort(
      (x, y) =>
        x.date.localeCompare(y.date) ||
        Number(y.anniversary.pinned) - Number(x.anniversary.pinned)
    );
}

export type UpcomingRowEntry =
  | { type: 'item'; item: BucketItem }
  /** 같은 날로 잡은 가까운 곳들 (도는 순서). 한 묶음으로 보인다 */
  | { type: 'course'; date: string; items: BucketItem[] }
  | { type: 'anniversary'; entry: UpcomingAnniversary }
  | { type: 'special'; special: SpecialDate };

/** 같은 날이면 기념일, 특별한 날, 담은 것 순서 */
const ORDER = { anniversary: 0, special: 1, course: 2, item: 2 };

export type MixedGroup = {
  key: string;
  label: string;
  rows: UpcomingRowEntry[];
};

/**
 * 버킷리스트 묶음(오늘·7일 안·달마다)에 기념일을 날짜 자리에 끼워 넣는다.
 * 기념일 날로 정해 둔 항목은 기념일 줄 밑으로 옮겨서 두 번 보이지 않게 한다
 */
export function mixUpcoming(
  upcoming: Upcoming,
  entries: UpcomingAnniversary[],
  today: string,
  /** 설날 같은 특별한 날 (담은 일정이 아니라서 total에는 세지 않는다) */
  specials: SpecialDate[] = [],
  /** 항목이 있는 공간. 전체 보기에서 다른 공간 것끼리 묶지 않게 */
  spaceOf: (item: BucketItem) => string | null = () => null
): { groups: MixedGroup[]; total: number } {
  // 다른 날(가까운 토요일)로 잡은 것은 그 날짜 자리에도 그대로 둔다
  const attached = new Set(
    entries.flatMap((e) => e.planned.filter((it) => it.goal?.date === e.date))
  );
  type Dated = { date: string; row: UpcomingRowEntry };
  const dated: Dated[] = [];
  // 같은 날 가까운 곳끼리 묶는다 (기념일 밑에 붙는 것은 거기에 보인다)
  const bySpace = new Map<string | null, BucketItem[]>();
  for (const item of upcoming.groups.flatMap((g) => g.items)) {
    if (attached.has(item)) continue;
    const key = spaceOf(item);
    bySpace.set(key, [...(bySpace.get(key) ?? []), item]);
  }
  const courseOf = new Map<BucketItem, BucketItem[]>();
  for (const course of [...bySpace.values()].flatMap(dayCourses)) {
    for (const item of course) courseOf.set(item, course);
  }
  let bundled = 0;
  for (const group of upcoming.groups) {
    for (const item of group.items) {
      if (attached.has(item)) continue;
      const course = courseOf.get(item);
      if (course) {
        // 묶음은 첫 곳의 자리에 한 번만
        if (course[0] !== item) {
          bundled += 1;
          continue;
        }
        const { date } = item.goal!;
        dated.push({ date, row: { type: 'course', date, items: course } });
        continue;
      }
      dated.push({
        // 이미 시작한 기간은 오늘 자리에
        date: item.goal!.date < today ? today : item.goal!.date,
        row: { type: 'item', item },
      });
    }
  }
  for (const entry of entries) {
    dated.push({ date: entry.date, row: { type: 'anniversary', entry } });
  }
  for (const special of specials) {
    dated.push({ date: special.date, row: { type: 'special', special } });
  }
  dated.sort(
    (x, y) =>
      x.date.localeCompare(y.date) || ORDER[x.row.type] - ORDER[y.row.type]
  );

  const groups: MixedGroup[] = [];
  for (const { date, row } of dated) {
    const { key, label } = groupOf(date, today);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.rows.push(row);
    else groups.push({ key, label, rows: [row] });
  }
  const shown =
    dated.length + bundled - specials.length + upcoming.overdue.length;
  return { groups, total: shown };
}
