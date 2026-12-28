import { mixUpcoming, upcomingAnniversaries } from '@/lib/anniversary/upcoming';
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
