/**
 * 버킷리스트와 기념일 잇기. '기념일 화면에서 담거나 고른 것'은 어느 기념일의 언제(1주년)에 할 것인지 기억한다.
 * 기념일이 지워지면 연결은 그냥 없는 것으로 본다 (해낸 기록과 휴지통에서 되살린 것을 따로 고치지 않아도 되게).
 */
import dayjs from 'dayjs';

import type { AnniversaryLink, BucketItem, GoalInfo } from '@/lib/bucket/types';
import { DATE_FORMAT } from '@/lib/date';

import { upcomingDates } from './dates';
import type { Anniversary } from './types';

/** 옮길 날을 찾을 때 내다볼 날 수의 한도 (매주 모임도 몇 년은 본다) */
const MAX_LOOKAHEAD = 400;

const SEPARATOR = ' · ';

/** 이 기념일의 그날에 하기로 한 (아직 안 한) 것인지. 연결이 없으면 목표 날짜가 그날인지로 본다 */
export function isPlannedFor(
  item: BucketItem,
  anniversaryId: string,
  day: string,
  /** 지금 있는 기념일들. 지워진 기념일과의 연결은 없는 것으로 본다 */
  alive: ReadonlySet<string>
) {
  if (item.done) return false;
  const link = item.anniversary;
  if (link && alive.has(link.id)) {
    return link.id === anniversaryId && link.date === day;
  }
  return item.goal?.date === day;
}

/** 이 기념일에 연결된 아직 안 한 것 */
export function openLinked(items: BucketItem[], anniversaryId: string) {
  return items.filter((it) => !it.done && it.anniversary?.id === anniversaryId);
}

/** 기념일을 지울 때 같이 지울지 물어볼 것: 그 기념일 때문에 새로 담은 것만 (원래 있던 것은 남긴다) */
export function removableWith(items: BucketItem[], anniversaryId: string) {
  return openLinked(items, anniversaryId).filter((it) => it.anniversary?.added);
}

export type LinkMove = {
  id: string;
  anniversary: AnniversaryLink;
  goal: GoalInfo | null;
};

/** '1000일 · 3주년'처럼 겹친 날은 하나라도 같으면 같은 날로 본다 */
function sameOccasion(a: string, b: string) {
  if (a === b) return true;
  const parts = b.split(SEPARATOR);
  return a.split(SEPARATOR).some((part) => parts.includes(part));
}

/**
 * 기념일의 날짜·이름·반복을 고쳤을 때 연결된 것을 따라 옮긴다. 바뀔 것만 돌려준다.
 * - 같은 이름의 날(1주년)로 옮기고, 이름이 늘 같은 것(생일)은 원래 날에서 가장 가까운 날로
 * - 목표 날짜는 그날 그대로였을 때만 옮긴다 (따로 토요일로 잡아 둔 것은 그대로)
 * - 해냈거나 이미 지난 날의 것은 건드리지 않는다
 */
export function followAnniversary(
  items: BucketItem[],
  before: Pick<Anniversary, 'id' | 'title'>,
  after: Pick<Anniversary, 'kind' | 'title' | 'date' | 'rules'>,
  today: string
): LinkMove[] {
  const linked = openLinked(items, before.id).filter(
    (it) => it.anniversary!.date >= today
  );
  if (linked.length === 0) return [];
  const days = upcomingDates(after, today, MAX_LOOKAHEAD);
  return linked.flatMap((item): LinkMove[] => {
    const link = item.anniversary!;
    const label = link.label === before.title ? after.title : link.label;
    const away = (date: string) => Math.abs(dayjs(date).diff(link.date, 'day'));
    const next =
      days
        .filter((o) => sameOccasion(label, o.label))
        .sort((x, y) => away(x.date) - away(y.date))[0] ??
      days.find((o) => o.date === link.date);
    if (!next || (next.date === link.date && next.label === link.label)) {
      return [];
    }
    const goal = item.goal ?? null;
    const shift = dayjs(next.date).diff(link.date, 'day');
    return [
      {
        id: item.id,
        anniversary: { ...link, date: next.date, label: next.label },
        goal:
          goal && goal.date === link.date
            ? {
                ...goal,
                date: next.date,
                ...(goal.until
                  ? {
                      until: dayjs(goal.until)
                        .add(shift, 'day')
                        .format(DATE_FORMAT),
                    }
                  : {}),
              }
            : goal,
      },
    ];
  });
}
