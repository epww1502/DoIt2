import { mixUpcoming } from '@/lib/anniversary/upcoming';
import {
  dayCourses,
  nearbyItems,
  placesText,
  totalWalk,
  walkMinutes,
  walkOrder,
} from '@/lib/bucket/nearby';
import type { BucketItem, GoalInfo } from '@/lib/bucket/types';
import { buildUpcoming } from '@/lib/bucket/upcoming';

const TODAY = '2026-12-28';

/** north: 출발점에서 북쪽으로 몇 m */
const item = (
  id: string,
  north: number | null,
  extra: Partial<BucketItem> = {}
): BucketItem =>
  ({
    id,
    kind: 'place',
    title: id,
    category: 'food',
    setting: 'indoor',
    location: '',
    memo: '',
    createdAt: '',
    done: null,
    place:
      north === null
        ? null
        : { latitude: 37.5 + north / 111195, longitude: 127 },
    ...extra,
  }) as BucketItem;

const goal = (date: string, order?: number): { goal: GoalInfo } => ({
  goal: { date, remind: [], ...(order === undefined ? {} : { order }) },
});
const ids = (items: BucketItem[]) => items.map((it) => it.id);

describe('근처에 담아 둔 곳', () => {
  it('1km 안의 아직 안 한 곳만 가까운 것부터', () => {
    const start = item('start', 0);
    const near = nearbyItems(
      start,
      [
        start,
        item('far', 1100),
        item('b', 900),
        item('a', -200),
        item('none', null),
        item('done', 10, { done: { date: TODAY } as BucketItem['done'] }),
        item('resting', 10, {
          repeat: { every: 'year', restUntil: '2027-11-01' },
        }),
      ],
      TODAY
    );
    expect(ids(near)).toEqual(['a', 'b']);
  });

  it('장소가 없으면 근처도 없다', () => {
    expect(nearbyItems(item('x', null), [item('a', 0)], TODAY)).toEqual([]);
  });

  it('늘 그다음으로 가까운 곳을 잇는다', () => {
    const order = walkOrder(item('s', 0), [
      item('c', 700),
      item('a', 200),
      item('b', 450),
    ]);
    expect(ids(order)).toEqual(['s', 'a', 'b', 'c']);
    expect(totalWalk(order)).toBeGreaterThan(8);
    expect(totalWalk(order)).toBeLessThan(16);
  });

  it('바로 옆이어도 1분은 걷는다', () => {
    expect(walkMinutes(0)).toBe(1);
    expect(walkMinutes(1)).toBe(17);
  });

  it('다섯 곳부터는 숫자로', () => {
    expect([2, 3, 4, 5].map(placesText)).toEqual([
      '두 곳',
      '세 곳',
      '네 곳',
      '5곳',
    ]);
  });
});

describe('다가오는 일정에서 같은 날 가까운 곳 묶기', () => {
  it('정해 둔 순서가 있으면 그대로, 없으면 덜 걷는 순서로', () => {
    const planned = [
      item('b', 400, goal('2027-01-09', 0)),
      item('a', 0, goal('2027-01-09', 1)),
    ];
    expect(dayCourses(planned).map(ids)).toEqual([['b', 'a']]);
    const loose = [
      item('mid', 400, goal('2027-01-09')),
      item('end', 800, goal('2027-01-09')),
      item('top', 0, goal('2027-01-09')),
    ];
    expect(ids(dayCourses(loose)[0])[1]).toBe('mid');
  });

  it('다른 날, 먼 곳, 기간으로 잡은 것은 묶지 않는다', () => {
    expect(
      dayCourses([
        item('a', 0, goal('2027-01-09')),
        item('b', 100, goal('2027-01-10')),
        item('c', 5000, goal('2027-01-09')),
        item('d', 50, {
          goal: { date: '2027-01-09', until: '2027-01-11', remind: [] },
        }),
      ])
    ).toEqual([]);
  });

  it('묶어도 개수는 그대로이고, 다른 공간 것끼리는 묶지 않는다', () => {
    const list = [
      item('a', 0, goal('2027-01-09')),
      item('b', 100, goal('2027-01-09')),
      item('c', 200, goal('2027-01-09')),
    ];
    const up = buildUpcoming(list, TODAY);
    const { groups, total } = mixUpcoming(up, [], TODAY, [], (it) =>
      it.id === 'c' ? 'other' : 'mine'
    );
    expect(total).toBe(3);
    const rows = groups.flatMap((g) => g.rows);
    expect(rows.map((r) => r.type).sort()).toEqual(['course', 'item']);
    const course = rows.find((r) => r.type === 'course');
    expect(course?.type === 'course' && ids(course.items).sort()).toEqual([
      'a',
      'b',
    ]);
  });
});
