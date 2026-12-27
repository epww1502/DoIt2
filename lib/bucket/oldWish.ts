/**
 * 잊은 것 꺼내기: 담아 두고 오래 손대지 않은 것 하나를 홈에서 다시 물어본다.
 * 답은 이 휴대폰에만 남는다 (같은 공간 사람에게는 따로 묻는다).
 */
import dayjs from 'dayjs';

import { DATE_FORMAT } from '@/lib/date';

import { isInProgress, isResting, itemTodos, type BucketItem } from './types';

/** 담은 지 이만큼 지나야 묻는다 */
export const OLD_WISH_DAYS = 30;
/** 하나에 답한 뒤 다음 것을 묻기까지 쉬는 날 */
export const OLD_WISH_GAP_DAYS = 7;
/** 답한 것을 다시 묻기까지 쉬는 날 */
export const OLD_WISH_AGAIN_DAYS = 60;

/** 항목 id → 답한 날 (YYYY-MM-DD) */
export type OldWishAsked = Record<string, string>;

const daysBetween = (from: string, to: string) =>
  dayjs(to).startOf('day').diff(dayjs(from).startOf('day'), 'day');

/** 담은 지 며칠째인지 */
export function wishAge(item: Pick<BucketItem, 'createdAt'>, today: string) {
  return daysBetween(item.createdAt, today);
}

/** '담은 지 45일 됐어요', '담은 지 1년 넘었어요' */
export function wishAgeLabel(days: number) {
  return days >= 365
    ? `담은 지 ${Math.floor(days / 365)}년 넘었어요`
    : `담은 지 ${days}일 됐어요`;
}

/**
 * 다시 물어볼 것 하나 (가장 오래된 것부터). 없거나 쉬는 동안이면 null.
 * 날짜를 정했거나, 시작했거나, 할 것을 하나라도 체크했거나, 매년 하기인 것은 잊은 것이 아니다.
 */
export function pickOldWish(
  items: BucketItem[],
  asked: OldWishAsked,
  today: string
): BucketItem | null {
  if (
    Object.values(asked).some(
      (day) => daysBetween(day, today) < OLD_WISH_GAP_DAYS
    )
  ) {
    return null;
  }
  const waiting = items.filter((it) => {
    if (it.done || it.goal || it.repeat) return false;
    if (isInProgress(it) || isResting(it, today)) return false;
    if (itemTodos(it).some((t) => t.done)) return false;
    // 담은 때를 읽지 못하면(NaN) 묻지 않는다
    if (!(wishAge(it, today) >= OLD_WISH_DAYS)) return false;
    const last = asked[it.id];
    return !last || daysBetween(last, today) >= OLD_WISH_AGAIN_DAYS;
  });
  return waiting.reduce<BucketItem | null>(
    (oldest, it) =>
      !oldest || Date.parse(it.createdAt) < Date.parse(oldest.createdAt)
        ? it
        : oldest,
    null
  );
}

/** 답한 것을 적는다. 다시 물어도 될 만큼 지난 것은 지워서 쌓이지 않게 한다 */
export function markWishAsked(
  asked: OldWishAsked,
  id: string,
  day = dayjs().format(DATE_FORMAT)
): OldWishAsked {
  const kept = Object.entries(asked).filter(
    ([, d]) => daysBetween(d, day) < OLD_WISH_AGAIN_DAYS
  );
  return { ...Object.fromEntries(kept), [id]: day };
}
