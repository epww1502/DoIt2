/**
 * 가까운 곳 같이 보기: 담아 둔 곳 가운데 걸어갈 만한 것을 찾고, 가까운 순서로 잇는다.
 * 거리는 좌표 사이 직선거리로 어림한다 (길 찾기 서버를 부르지 않는다). 그래서 시간은 늘 '쯤'으로 말한다.
 */
import { distanceKm } from './distance';
import { isResting, type BucketItem } from './types';

/** 이 안에 있는 것만 '근처' */
export const NEARBY_KM = 1;
/** 한 번에 늘어놓는 수 (가까운 것부터) */
export const MAX_NEARBY = 10;

/** 길은 직선보다 돌아가니 1.3배로, 걷는 빠르기는 한 시간에 4.5km로 본다 */
const DETOUR = 1.3;
const WALK_KMH = 4.5;

export function walkMinutes(km: number) {
  return Math.max(1, Math.round(((km * DETOUR) / WALK_KMH) * 60));
}

type Placed = Pick<BucketItem, 'place'>;

/** 두 곳 사이 걷는 시간(분). 장소가 없으면 0 */
export function walkBetween(a: Placed, b: Placed) {
  return a.place && b.place ? walkMinutes(distanceKm(a.place, b.place)) : 0;
}

/** 이 항목에서 걸어갈 만한 아직 안 한 것들, 가까운 것부터 */
export function nearbyItems(
  item: BucketItem,
  items: BucketItem[],
  today: string
): BucketItem[] {
  const from = item.place;
  if (!from) return [];
  return items
    .flatMap((it) => {
      if (it.id === item.id || !it.place || it.done || isResting(it, today)) {
        return [];
      }
      const km = distanceKm(from, it.place);
      return km <= NEARBY_KM ? [{ it, km }] : [];
    })
    .sort((a, b) => a.km - b.km)
    .slice(0, MAX_NEARBY)
    .map(({ it }) => it);
}

/** start부터 늘 그다음으로 가까운 곳을 이어 간다 */
export function walkOrder<T extends Placed>(start: T, others: T[]): T[] {
  const left = [...others];
  const out = [start];
  while (left.length > 0) {
    const last = out[out.length - 1];
    let best = 0;
    for (let i = 1; i < left.length; i++) {
      if (gap(last, left[i]) < gap(last, left[best])) best = i;
    }
    out.push(...left.splice(best, 1));
  }
  return out;
}

const gap = (a: Placed, b: Placed) =>
  a.place && b.place ? distanceKm(a.place, b.place) : Infinity;

/** 이 순서로 걸을 때 모두 몇 분 */
export function totalWalk(order: Placed[]) {
  return order
    .slice(1)
    .reduce((sum, it, i) => sum + walkBetween(order[i], it), 0);
}

/** 어디서 시작해야 가장 덜 걷는지 */
function shortestOrder(items: BucketItem[]) {
  return items
    .map((start) =>
      walkOrder(
        start,
        items.filter((it) => it !== start)
      )
    )
    .reduce((a, b) => (totalWalk(b) < totalWalk(a) ? b : a));
}

/**
 * 같은 날로 잡은 것 가운데 서로 가까운 것끼리 묶는다 (2개 이상만). 도는 순서로 돌려준다.
 * '하루에 묶기'로 정한 순서가 다 있으면 그 순서대로, 아니면 가장 덜 걷는 순서로.
 */
export function dayCourses(items: BucketItem[]): BucketItem[][] {
  const left = items.filter((it) => it.place && it.goal && !it.goal.until);
  const out: BucketItem[][] = [];
  while (left.length > 0) {
    const group = [left.shift()!];
    // 묶음 가운데 하나라도 가까우면 이어 붙인다
    for (let i = 0; i < group.length; i++) {
      for (let j = left.length - 1; j >= 0; j--) {
        if (
          left[j].goal!.date === group[i].goal!.date &&
          gap(group[i], left[j]) <= NEARBY_KM
        ) {
          group.push(...left.splice(j, 1));
        }
      }
    }
    if (group.length < 2) continue;
    const orders = group.map((it) => it.goal!.order);
    const chosen =
      orders.every((n) => typeof n === 'number') &&
      new Set(orders).size === group.length;
    out.push(
      chosen
        ? [...group].sort((a, b) => a.goal!.order! - b.goal!.order!)
        : shortestOrder(group)
    );
  }
  return out;
}

const COUNT_WORDS = ['', '한', '두', '세', '네'];

/** '세 곳', 다섯부터는 '5곳' */
export function placesText(count: number) {
  return COUNT_WORDS[count] ? `${COUNT_WORDS[count]} 곳` : `${count}곳`;
}
