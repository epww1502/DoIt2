import {
  allUpcomingAnniversaries,
  mixUpcoming,
  upcomingAnniversaries,
} from '@/lib/anniversary/upcoming';
import { upcomingPage } from '@/lib/anniversary/upcomingPage';
import type { Anniversary } from '@/lib/anniversary/types';
import { buildUpcoming } from '@/lib/bucket/upcoming';
import type { BucketItem } from '@/lib/bucket/types';

function ann(
  id: string,
  date: string,
  rules: Anniversary['rules'],
  extra: Partial<Anniversary> = {}
): Anniversary {
  return {
    id,
    kind: 'birthday',
    title: id,
    date,
    rules,
    remind: [],
    pinned: false,
    createdAt: '2024-01-01T00:00:00Z',
    ...extra,
  };
}

function goal(id: string, date: string): BucketItem {
  return {
    id,
    kind: 'place',
    title: id,
    category: 'etc',
    setting: 'indoor',
    location: '',
    memo: '',
    createdAt: '2024-01-01T00:00:00Z',
    goal: { date },
  } as BucketItem;
}

const TODAY = '2026-12-27';

describe('upcomingAnniversaries', () => {
  it('60일 안의 다음 한 번만, 가까운 것부터 최대 3개', () => {
    const list = [
      ann('a', '1998-01-05', [{ type: 'year' }]),
      ann('b', '1990-02-20', [{ type: 'year' }]),
      ann('far', '1990-06-01', [{ type: 'year' }]),
      ann('c', '1990-01-01', [{ type: 'year' }]),
      ann('d', '1990-01-10', [{ type: 'year' }]),
    ];
    const out = upcomingAnniversaries(list, [], TODAY);
    expect(out.map((e) => [e.anniversary.id, e.date])).toEqual([
      ['c', '2027-01-01'],
      ['a', '2027-01-05'],
      ['d', '2027-01-10'],
    ]);
  });

  it('매주 모임도 가장 가까운 한 번만', () => {
    const weekly = ann('w', '2026-01-03', [
      { type: 'week', every: 1, days: [6] },
    ]);
    const out = upcomingAnniversaries([weekly], [], TODAY);
    expect(out).toHaveLength(1);
    expect(out[0].date).toBe('2027-01-02');
  });

  it('그날로 정해 둔 항목을 붙인다', () => {
    const a = ann('a', '1998-01-05', [{ type: 'year' }]);
    const party = goal('party', '2027-01-05');
    const out = upcomingAnniversaries(
      [a],
      [party, goal('x', '2027-01-06')],
      TODAY
    );
    expect(out[0].planned.map((i) => i.id)).toEqual(['party']);
  });
});

describe('upcomingAnniversaries 자리 정하기', () => {
  it('정기 모임이 많아도 생일은 빠지지 않는다', () => {
    const meet = (id: string, day: number) =>
      ann(id, '2026-01-01', [{ type: 'week', every: 1, days: [day] }], {
        kind: 'meet',
      });
    const out = upcomingAnniversaries(
      [
        meet('m1', 1),
        meet('m2', 2),
        meet('m3', 3),
        ann('b', '1998-01-05', [{ type: 'year' }]),
      ],
      [],
      TODAY
    );
    // 큰 날은 다 들어가고, 모임은 가장 가까운 하나만 (월요일 모임 12월 28일)
    expect(out.map((e) => e.anniversary.id)).toEqual(['m1', 'b']);
    // 날짜순으로 다시 놓는다
    expect(out.map((e) => e.date)).toEqual([...out.map((e) => e.date)].sort());
  });

  it('기간으로 잡은 항목은 그날의 계획으로 붙이지 않는다', () => {
    const a = ann('a', '1998-01-05', [{ type: 'year' }]);
    const month = {
      ...goal('month', '2027-01-01'),
      goal: { date: '2027-01-01', until: '2027-01-31' },
    } as BucketItem;
    const out = upcomingAnniversaries([a], [month], TODAY);
    expect(out[0].planned).toEqual([]);
  });
});

describe('mixUpcoming', () => {
  it('날짜 자리에 끼우고, 붙은 항목은 따로 세지 않는다', () => {
    const items = [
      goal('soon', '2026-12-29'),
      goal('party', '2027-01-05'),
      goal('later', '2027-01-07'),
    ];
    const entries = upcomingAnniversaries(
      [ann('a', '1998-01-05', [{ type: 'year' }])],
      items,
      TODAY
    );
    const mixed = mixUpcoming(buildUpcoming(items, TODAY), entries, TODAY);
    const rows = mixed.groups.flatMap((g) =>
      g.rows.map((r) =>
        r.type === 'item'
          ? r.item.id
          : r.type === 'anniversary'
            ? `♥${r.entry.anniversary.id}`
            : r.type === 'special'
              ? r.special.key
              : r.items.length
      )
    );
    expect(rows).toEqual(['soon', '♥a', 'later']);
    expect(mixed.total).toBe(3);
  });
});

describe('다가오는 일정 화면에서 이어 보기', () => {
  const yearly = ann('b', '1998-01-05', [{ type: 'year' }]);
  const rowsOf = (page: ReturnType<typeof upcomingPage>) =>
    page.groups.flatMap((g) => g.rows);
  const pageOf = (
    count: number,
    items: BucketItem[] = [],
    list = [yearly],
    specials = true
  ) =>
    upcomingPage({
      upcoming: buildUpcoming(items, TODAY),
      anniversaries: list,
      items,
      today: TODAY,
      specials,
      count,
    });

  it('기간 안에 오는 날이 모두 나온다', () => {
    const out = allUpcomingAnniversaries(
      [yearly, ann('d', '2026-12-01', [{ type: 'days', n: 300 }])],
      [],
      TODAY,
      '2028-12-31'
    );
    expect(out.map((e) => e.date)).toEqual([
      '2027-01-05',
      '2027-09-26',
      '2028-01-05',
      '2028-07-22',
    ]);
  });

  it('매주 오는 날은 다음 한 번만', () => {
    const weekly = [{ type: 'week' as const, every: 1, days: [6] }];
    const list = [
      ann('w', '2026-01-03', weekly, { kind: 'meet' }),
      ann('p', '2026-01-03', weekly, { kind: 'meet', pinned: true }),
    ];
    expect(
      allUpcomingAnniversaries(list, [], TODAY, '2030-12-31')
    ).toHaveLength(2);
  });

  it('날짜가 아니라 줄 수만큼 이어진다', () => {
    for (const count of [20, 40, 100]) {
      const page = pageOf(count);
      expect(rowsOf(page)).toHaveLength(count);
      expect(page.more).toBe(true);
    }
  });

  it('더 불러와도 앞의 줄은 그대로다 (먼 일정이 먼저 끼지 않는다)', () => {
    const far = goal('far', '2031-06-01');
    const few = rowsOf(pageOf(20, [far]));
    const many = rowsOf(pageOf(200, [far]));
    expect(many.slice(0, 20)).toEqual(few);
    expect(few.some((r) => r.type === 'item')).toBe(false);
    expect(many.some((r) => r.type === 'item')).toBe(true);
  });

  it('담은 일정만 있으면 멀어도 바로 보이고 끝이 있다', () => {
    const page = pageOf(20, [goal('far', '2060-06-01')], [], false);
    expect(rowsOf(page)).toHaveLength(1);
    expect(page.more).toBe(false);
  });

  it('묶음의 개수는 아직 안 보이는 줄도 센다', () => {
    const items = ['01', '02', '03', '04'].map((d) => goal(d, `2027-03-${d}`));
    const [group] = pageOf(3, items, [], false).groups;
    expect(group.rows).toHaveLength(3);
    expect(group.size).toBe(4);
  });
});
