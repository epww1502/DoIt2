/**
 * 전체 보기: 여러 공간의 항목을 한 목록으로 모은다.
 * 계산만 해서 테스트할 수 있다.
 */
import dayjs from 'dayjs';

import { goalEnd } from '@/lib/bucket/calendarEvent';
import { isResting, type BucketItem } from '@/lib/bucket/types';

/** 항목과 그 항목이 있는 곳 (null이면 '나만 보기') */
export type PlacedItem = { spaceId: string | null; item: BucketItem };

/** '나만 보기' 목록의 캐시 키 (useBucketStore의 LOCAL_KEY와 같다) */
const LOCAL = 'local';

/**
 * 지금 공간은 items에서, 나머지는 캐시에서 모은다. 지금 공간의 캐시는 예전 사본이라 쓰지 않는다.
 * spaceIds: 내가 들어가 있는 공간들 (나간 공간의 캐시가 남아 있어도 섞이지 않게)
 */
export function mergeSpaces({
  items,
  cache,
  current,
  spaceIds,
}: {
  items: BucketItem[];
  cache: Record<string, BucketItem[]>;
  current: string | null;
  spaceIds: string[];
}): PlacedItem[] {
  return [null, ...spaceIds].flatMap((spaceId) =>
    (spaceId === current ? items : (cache[spaceId ?? LOCAL] ?? [])).map(
      (item) => ({ spaceId, item })
    )
  );
}

/** '12월 26일 (토)에 일정이 2개 있어요' */
export function clashLabel({ day, count }: { day: string; count: number }) {
  return `${dayjs(day).format('M월 D일 (dd)')}에 일정이 ${count}개 있어요`;
}

/** 서로 다른 공간의 일정이 겹치는 날들 (가까운 날부터). count: 그날 일정 수 */
export function clashDays(
  placed: PlacedItem[],
  today: string
): { day: string; count: number }[] {
  const open = placed.filter(
    ({ item }) =>
      item.goal &&
      !item.done &&
      !isResting(item, today) &&
      goalEnd(item.goal) >= today
  );
  // 겹침은 늘 어느 일정이 시작하는 날(이미 시작했으면 오늘)부터 생긴다
  const days = new Set(
    open.map(({ item }) => (item.goal!.date > today ? item.goal!.date : today))
  );
  return [...days].sort().flatMap((day) => {
    const on = open.filter(
      ({ item }) => item.goal!.date <= day && goalEnd(item.goal!) >= day
    );
    return new Set(on.map((p) => p.spaceId)).size > 1
      ? [{ day, count: on.length }]
      : [];
  });
}
