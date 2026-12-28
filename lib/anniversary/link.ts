/**
 * 버킷리스트와 기념일 잇기. '기념일 화면에서 담거나 고른 것'은 어느 기념일의 언제(1주년)에 할 것인지 기억한다.
 * 기념일이 지워지면 연결은 그냥 없는 것으로 본다 (해낸 기록과 휴지통에서 되살린 것을 따로 고치지 않아도 되게).
 */
import dayjs from 'dayjs';

import type {
  AnniversaryLink,
  BucketItem,
  GoalInfo,
  RepeatInfo,
} from '@/lib/bucket/types';
import { DEFAULT_GOAL_REMIND } from '@/lib/bucket/types';
import { DATE_FORMAT } from '@/lib/date';

import {
  nextOfEachRule,
  rulesOn,
  upcomingDates,
  type Occurrence,
} from './dates';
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

/** 목록에 다시 올라오는 때: 그날의 30일 전 */
const COME_BACK_DAYS = 30;

/** 다음 해 그날의 30일 전 (그때까지는 목록에서 쉰다) */
export function restUntilFor(date: string) {
  return dayjs(date).subtract(COME_BACK_DAYS, 'day').format(DATE_FORMAT);
}

/**
 * '매년 하기'를 해냈을 때: 이 연결이 매년 오는 날(생일, 1주년)이면 그다음 번. 아니면 null.
 * 음력 생일은 해마다 날짜가 달라서 1년을 더하지 않고 반복에서 찾는다.
 */
export function nextYearOf(
  anniversary: Pick<Anniversary, 'kind' | 'title' | 'date' | 'rules'>,
  linkDate: string,
  today: string
): Occurrence | null {
  const yearly = rulesOn(anniversary, linkDate).find(
    ({ rule }) => rule.type === 'year' || rule.type === 'lunar'
  );
  if (!yearly) return null;
  // 미리 해냈어도 이번 그날이 아니라 다음 해로
  const after = linkDate > today ? linkDate : today;
  const from = dayjs(after).add(1, 'day').format(DATE_FORMAT);
  const next = upcomingDates(
    { ...anniversary, rules: [yearly.rule] },
    from,
    1
  )[0];
  if (!next) return null;
  // 같은 날 다른 이름도 있으면 같이 ('1000일 · 3주년')
  return upcomingDates(anniversary, next.date, 1)[0] ?? next;
}

export type LinkMove = {
  id: string;
  anniversary: AnniversaryLink;
  goal: GoalInfo | null;
  /** 쉬는 중이면 다시 올라올 날도 같이 옮긴다 */
  repeat?: RepeatInfo;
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
        ...(item.repeat?.restUntil && goal?.date === link.date
          ? {
              repeat: { ...item.repeat, restUntil: restUntilFor(next.date) },
            }
          : {}),
      },
    ];
  });
}

export type AnniversaryChoice = Occurrence & { anniversary: Anniversary };

/** 항목을 넣을 수 있는 다가오는 날들, 가까운 날부터 (1000일과 3주년은 따로). 다 지난 기념일은 없다 */
export function anniversaryChoices(
  anniversaries: Anniversary[],
  today: string
): AnniversaryChoice[] {
  return anniversaries
    .flatMap((anniversary) =>
      nextOfEachRule(anniversary, today).map((day) => ({ ...day, anniversary }))
    )
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** 잡아 둔 목표 날짜가 그날이 아니라서 옮길지 물어봐야 하는지 (그날이 낀 기간이면 그대로 둔다) */
export function needsMove(goal: GoalInfo | null | undefined, date: string) {
  return !!goal && (date < goal.date || date > (goal.until ?? goal.date));
}

/** 이미 있는 항목을 기념일에 넣을 때 바꿀 칸. move: 다른 날로 잡아 둔 목표 날짜도 그날로 옮길지 */
export function linkExisting(
  item: Pick<BucketItem, 'goal'>,
  choice: AnniversaryChoice,
  move: boolean
): { anniversary: AnniversaryLink; goal?: GoalInfo } {
  const { date, label, anniversary } = choice;
  return {
    // 원래 있던 것이라 기념일을 지워도 남는다
    anniversary: { id: anniversary.id, date, label, added: false },
    ...(!item.goal || (move && needsMove(item.goal, date))
      ? { goal: { date, remind: item.goal?.remind ?? DEFAULT_GOAL_REMIND } }
      : {}),
  };
}
