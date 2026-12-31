/**
 * 다녀온 뒤 물어보기: 정한 날이 막 지난 것 하나를 홈에서 "어땠어요?" 하고 묻는다.
 * 폰 알림은 보내지 않는다. 닫거나 며칠이 지나면 더 묻지 않는다.
 * 계산만 해서 테스트할 수 있다.
 */
import dayjs from 'dayjs';

import { DATE_FORMAT } from '@/lib/date';

import { goalEnd } from './calendarEvent';
import { isInProgress, type BucketItem, type GoalInfo } from './types';
import { buildUpcoming } from './upcoming';
import { dayName, weekendOf } from './weekend';

/** 정한 날이 지나고 이만큼만 묻는다 (다음 날부터 사흘) */
export const AFTER_DAYS = 3;

/** 항목 id → 묻지 않기로 한 날 (정했던 마지막 날). 날짜를 다시 잡으면 그날 뒤에 다시 묻는다 */
export type AfterClosed = Record<string, string>;

const daysSince = (day: string, today: string) =>
  dayjs(today).diff(dayjs(day), 'day');

/** 지금 물어볼 수 있는 것들. 최근에 지난 것부터 */
export function afterPlans(
  items: BucketItem[],
  closed: AfterClosed,
  today: string
): BucketItem[] {
  return buildUpcoming(items, today).overdue.filter((it) => {
    const end = goalEnd(it.goal!);
    // 시작한 것은 '진행 중'에 따로 보인다
    if (isInProgress(it) || closed[it.id] === end) return false;
    return daysSince(end, today) <= AFTER_DAYS;
  });
}

/** 닫은 것을 적는다. 어차피 물을 때가 지난 것은 지워서 쌓이지 않게 한다 */
export function closeAfterPlans(
  closed: AfterClosed,
  items: BucketItem[],
  today: string
): AfterClosed {
  const kept = Object.entries(closed).filter(
    ([, end]) => daysSince(end, today) <= AFTER_DAYS
  );
  return {
    ...Object.fromEntries(kept),
    ...Object.fromEntries(
      items.flatMap((it) => (it.goal ? [[it.id, goalEnd(it.goal)]] : []))
    ),
  };
}

/** '1월 2일 토요일에 가기로 했어요', '1월 2일~3일에 하기로 했어요' */
export function afterPlanLabel(item: BucketItem) {
  const goal = item.goal!;
  const start = dayjs(goal.date);
  const end = dayjs(goalEnd(goal));
  const when = end.isSame(start, 'day')
    ? start.format('M월 D일 dddd')
    : `${start.format('M월 D일')}~${end.format(end.isSame(start, 'month') ? 'D일' : 'M월 D일')}`;
  return `${when}에 ${item.kind === 'place' ? '가기로' : '하기로'} 했어요`;
}

/** 기록 화면에 미리 채울 날짜 (기간으로 정했으면 시작한 날도) */
export function recordDates(goal: GoalInfo) {
  const date = goalEnd(goal);
  return date === goal.date ? { date } : { date, startDate: goal.date };
}

export type QuickDay = { date: string; label: string };

/** 한 번에 고르는 날: 오늘부터 가까운 토·일 세 번 */
export function quickDays(today: string): QuickDay[] {
  const { saturday } = weekendOf(today);
  return [0, 1, 7, 8]
    .map((n) => {
      const date = dayjs(saturday).add(n, 'day').format(DATE_FORMAT);
      const label =
        date === today ? '오늘' : `${n < 7 ? '이번' : '다음'} ${dayName(date)}`;
      return { date, label };
    })
    .filter((d) => d.date >= today)
    .slice(0, 3);
}
