import {
  anniversaryChoices,
  followAnniversary,
  isPlannedFor,
  linkExisting,
  needsMove,
  removableWith,
} from '@/lib/anniversary/link';
import { pastRecords } from '@/lib/anniversary/past';
import type { Anniversary } from '@/lib/anniversary/types';
import { mixUpcoming, upcomingAnniversaries } from '@/lib/anniversary/upcoming';
import type { AnniversaryLink, BucketItem } from '@/lib/bucket/types';
import { buildUpcoming } from '@/lib/bucket/upcoming';

const TODAY = '2026-12-27';

const couple: Anniversary = {
  id: 'us',
  kind: 'couple',
  title: '사귄 날',
  date: '2026-01-12',
  rules: [{ type: 'days', n: 100 }, { type: 'year' }],
  remind: [],
  pinned: true,
  createdAt: '2026-01-12T00:00:00Z',
};

const link = (extra: Partial<AnniversaryLink> = {}): AnniversaryLink => ({
  id: 'us',
  date: '2027-01-12',
  label: '1주년',
  added: true,
  ...extra,
});

const item = (id: string, extra: Partial<BucketItem> = {}): BucketItem =>
  ({
    id,
    kind: 'place',
    title: id,
    category: 'etc',
    setting: 'indoor',
    location: '',
    memo: '',
    createdAt: '2026-01-01T00:00:00Z',
    done: null,
    goal: { date: '2027-01-12', remind: ['day'] },
    anniversary: link(),
    ...extra,
  }) as BucketItem;

const done = (date: string) =>
  ({ date, rating: 5, review: '', photoUri: null }) as BucketItem['done'];

describe('followAnniversary', () => {
  it('날짜를 고치면 같은 이름의 날로 목표 날짜까지 옮긴다', () => {
    const after = { ...couple, date: '2026-01-20' };
    expect(followAnniversary([item('a')], couple, after, TODAY)).toEqual([
      {
        id: 'a',
        anniversary: link({ date: '2027-01-20' }),
        goal: { date: '2027-01-20', remind: ['day'] },
      },
    ]);
  });

  it('다른 날로 잡아 둔 것은 연결만 옮기고 목표 날짜는 그대로', () => {
    const goal = { date: '2027-01-16', remind: [] };
    const [move] = followAnniversary(
      [item('a', { goal })],
      couple,
      { ...couple, date: '2026-01-20' },
      TODAY
    );
    expect(move.anniversary.date).toBe('2027-01-20');
    expect(move.goal).toEqual(goal);
  });

  it('기간으로 잡은 것은 끝나는 날도 같이 옮긴다', () => {
    const goal = { date: '2027-01-12', until: '2027-01-14', remind: [] };
    const [move] = followAnniversary(
      [item('a', { goal })],
      couple,
      { ...couple, date: '2026-01-20' },
      TODAY
    );
    expect(move.goal).toMatchObject({
      date: '2027-01-20',
      until: '2027-01-22',
    });
  });

  it('바뀐 날이 없거나, 해냈거나, 지난 날의 것은 건드리지 않는다', () => {
    const after = { ...couple, date: '2026-01-20' };
    expect(followAnniversary([item('a')], couple, couple, TODAY)).toEqual([]);
    expect(
      followAnniversary(
        [
          item('done', { done: done('2026-12-20') }),
          item('old', { anniversary: link({ date: '2026-04-21' }) }),
          item('other', { anniversary: link({ id: 'else' }) }),
        ],
        couple,
        after,
        TODAY
      )
    ).toEqual([]);
  });

  it('이름이 늘 같은 생일은 가까운 날로, 새 이름으로 바뀐다', () => {
    const birthday = {
      ...couple,
      id: 'b',
      kind: 'birthday' as const,
      title: '지우 생일',
      date: '1998-01-12',
      rules: [{ type: 'year' as const }],
    };
    const [move] = followAnniversary(
      [item('a', { anniversary: link({ id: 'b', label: '지우 생일' }) })],
      birthday,
      { ...birthday, title: '우리 지우 생일', date: '1998-01-15' },
      TODAY
    );
    expect(move.anniversary).toMatchObject({
      date: '2027-01-15',
      label: '우리 지우 생일',
    });
  });

  it('그날이 없어졌으면 그대로 둔다', () => {
    const after = { ...couple, rules: [{ type: 'days' as const, n: 100 }] };
    expect(followAnniversary([item('a')], couple, after, TODAY)).toEqual([]);
  });
});

it('같이 지울 것은 그 기념일 때문에 담았고 아직 안 한 것만', () => {
  const items = [
    item('new'),
    item('picked', { anniversary: link({ added: false }) }),
    item('done', { done: done('2027-01-12') }),
    item('other', { anniversary: link({ id: 'else' }) }),
    item('none', { anniversary: null }),
  ];
  expect(removableWith(items, 'us').map((it) => it.id)).toEqual(['new']);
});

it('연결된 것은 그 기념일에만, 지워진 기념일과의 연결은 날짜로 본다', () => {
  const alive = new Set(['us', 'else']);
  expect(isPlannedFor(item('a'), 'us', '2027-01-12', alive)).toBe(true);
  expect(isPlannedFor(item('a'), 'else', '2027-01-12', alive)).toBe(false);
  expect(isPlannedFor(item('a'), 'else', '2027-01-12', new Set(['else']))).toBe(
    true
  );
});

it('가까운 주말로 잡은 것은 기념일 밑과 제 날짜 자리에 모두 보인다', () => {
  const items = [
    item('same'),
    item('weekend', { goal: { date: '2027-01-16', remind: [] } }),
  ];
  const entries = upcomingAnniversaries([couple], items, TODAY);
  expect(entries[0].planned.map((it) => it.id)).toEqual(['same', 'weekend']);
  const { groups, total } = mixUpcoming(
    buildUpcoming(items, TODAY),
    entries,
    TODAY
  );
  const rows = groups.flatMap((g) =>
    g.rows.map((r) => (r.type === 'item' ? r.item.id : r.type))
  );
  expect(rows).toEqual(['anniversary', 'weekend']);
  expect(total).toBe(2);
});

it('다른 날에 했어도 연결된 기록은 지난 기념일에 한 것으로 나온다', () => {
  const record = item('dinner', { done: done('2027-01-16') });
  const [past] = pastRecords(couple, [record], '2027-02-01');
  expect(past).toMatchObject({ date: '2027-01-12', label: '1주년' });
  // 기념일이 아직 안 왔으면 '지난 기념일'이 아니다
  expect(
    pastRecords(
      couple,
      [item('early', { done: done('2027-01-09') })],
      '2027-01-10'
    )
  ).toEqual([]);
});

describe('putting an existing item on an anniversary', () => {
  const trip: Anniversary = {
    ...couple,
    id: 'trip',
    kind: 'trip',
    title: '제주',
    date: '2026-12-01',
    rules: [],
  };

  test('lists the next day of each rule, nearest first, without past ones', () => {
    const days = anniversaryChoices([trip, couple], TODAY);
    expect(days.map((d) => d.label)).toEqual(['1주년', '400일']);
    expect(days.every((d) => d.date >= TODAY)).toBe(true);
  });

  const [first] = anniversaryChoices([couple], TODAY);

  test('sets the goal when there is none, and is not removed with the day', () => {
    expect(linkExisting({ goal: null }, first, true)).toEqual({
      anniversary: link({ added: false }),
      goal: { date: '2027-01-12', remind: expect.any(Array) },
    });
  });

  test('moves another date only when asked, keeping its reminders', () => {
    const goal = { date: '2027-01-09', remind: [] };
    expect(linkExisting({ goal }, first, true).goal).toEqual({
      date: '2027-01-12',
      remind: [],
    });
    expect(linkExisting({ goal }, first, false).goal).toBeUndefined();
  });

  test('keeps a date range that already covers the day', () => {
    const goal = { date: '2027-01-11', until: '2027-01-13', remind: [] };
    expect(needsMove(goal, first.date)).toBe(false);
    expect(linkExisting({ goal }, first, true).goal).toBeUndefined();
  });
});
