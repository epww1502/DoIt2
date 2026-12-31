import type { BucketItem } from '@/lib/bucket/types';
import {
  hasWeekendPlan,
  matchTitle,
  monthsLabel,
  pickCandidates,
  weekendMatches,
  weekendOf,
  weekendPool,
  weekendReason,
  type WeekendState,
  withParticle,
} from '@/lib/bucket/weekend';
import type { DayWeather } from '@/lib/forecast';

const SAT = '2027-01-02';

function item(id: string, overrides: Partial<BucketItem> = {}): BucketItem {
  return {
    id,
    kind: 'place',
    title: `항목 ${id}`,
    category: 'food',
    setting: 'outdoor',
    location: '',
    place: null,
    memo: '',
    createdAt: '2026-12-20T00:00:00Z',
    done: null,
    ...overrides,
  };
}

const sky = (date: string, clear: boolean, rain: number): DayWeather => ({
  date,
  emoji: '',
  label: clear ? '맑음' : '비',
  clear,
  max: 3,
  min: -2,
  rain,
});

describe('weekendOf', () => {
  it.each([
    ['2026-12-28', SAT, false, 2], // 월
    ['2026-12-30', SAT, false, 2], // 수
    ['2026-12-31', SAT, true, 2], // 목
    ['2027-01-01', SAT, true, 2], // 금
    ['2027-01-02', SAT, true, 2], // 토
    ['2027-01-03', SAT, true, 1], // 일: 어제 시작한 주말이고 오늘만 남았다
    ['2027-01-04', '2027-01-09', false, 2], // 월
  ])('%s', (today, saturday, open, days) => {
    const w = weekendOf(today);
    expect(w.saturday).toBe(saturday);
    expect(w.open).toBe(open);
    expect(w.days).toHaveLength(days);
  });
});

describe('후보', () => {
  it('해냈거나 쉬는 중이거나 다른 날로 정한 것은 뺀다', () => {
    const items = [
      item('ok'),
      item('done', { done: { date: '2026-12-01' } as BucketItem['done'] }),
      item('later', { goal: { date: '2027-02-01', remind: [] } }),
      item('past', { goal: { date: '2026-12-01', remind: [] } }),
      item('rest', {
        repeat: { restUntil: '2027-06-01' } as BucketItem['repeat'],
      }),
    ];
    expect(weekendPool(items, SAT).map((it) => it.id)).toEqual(['ok', 'past']);
  });

  it('하고 싶다고 한 것, 오래된 것 순으로 하나씩 넣고 카테고리를 섞는다', () => {
    const items = [
      item('wanted', { category: 'food' }),
      item('food-old', { category: 'food', createdAt: '2025-01-01T00:00:00Z' }),
      item('cafe-old', { category: 'cafe', createdAt: '2026-01-01T00:00:00Z' }),
      item('trip', { category: 'trip' }),
    ];
    const picked = pickCandidates(items, {
      saturday: SAT,
      wants: (id) => (id === 'wanted' ? 2 : 0),
    });
    expect(picked.map((it) => it.id)).toEqual(['wanted', 'cafe-old', 'trip']);
  });

  it('목록 순서가 달라도 같은 주말이면 같은 것이 나온다', () => {
    const items = Array.from({ length: 12 }, (_, i) => item(`i${i}`));
    const ids = (list: BucketItem[]) =>
      pickCandidates(list, { saturday: SAT }).map((it) => it.id);
    expect(ids([...items].reverse())).toEqual(ids(items));
  });

  it("'다른 것 보기'는 나온 것을 빼고, 모자라면 있는 만큼만 준다", () => {
    const items = ['a', 'b', 'c', 'd'].map((id) => item(id));
    const first = pickCandidates(items, { saturday: SAT }).map((it) => it.id);
    const next = pickCandidates(items, { saturday: SAT, exclude: first });
    expect(next).toHaveLength(1);
    expect(first).not.toContain(next[0].id);
  });

  it('주말에 걸친 일정이나 그날 다녀온 것이 있으면 묻지 않는다', () => {
    const goal = (date: string, until?: string) => [
      item('a', { goal: { date, until, remind: [] } }),
    ];
    expect(hasWeekendPlan(goal('2027-01-03'), SAT)).toBe(true);
    expect(hasWeekendPlan(goal('2026-12-31', '2027-01-02'), SAT)).toBe(true);
    expect(hasWeekendPlan(goal('2027-01-01'), SAT)).toBe(false);
    expect(hasWeekendPlan(goal('2027-01-04'), SAT)).toBe(false);
  });
});

describe('까닭', () => {
  const ctx = { today: '2026-12-31', wantCount: 0, memberCount: 2 };

  it('직접 넣은 것, 모두 원한 것, 날씨, 오래된 것 순으로 하나만', () => {
    const old = item('a', { createdAt: '2026-10-25T00:00:00Z' });
    const weather = [sky(SAT, true, 0), sky('2027-01-03', false, 80)];
    const text = (extra: object, it = old) =>
      weekendReason(it, { ...ctx, ...extra })?.text;
    expect(text({ addedBy: '민지가', wantCount: 2, weather })).toBe(
      '민지가 넣었어요'
    );
    expect(text({ wantCount: 2, weather })).toBe('둘 다 하고 싶어 했어요');
    expect(text({ weather })).toBe('토요일 맑아요');
    expect(text({})).toBe('담은 지 두 달 됐어요');
    expect(text({}, item('new'))).toBeUndefined();
  });

  it('실내는 주말 내내 비가 올 때만 날씨를 말한다', () => {
    const inside = item('in', { setting: 'indoor' });
    const wet = [sky(SAT, false, 80), sky('2027-01-03', false, 70)];
    expect(weekendReason(inside, { ...ctx, weather: wet })?.text).toBe(
      '비가 와도 괜찮아요'
    );
    expect(
      weekendReason(inside, { ...ctx, weather: [sky(SAT, true, 0)] })
    ).toBeNull();
  });

  it('담은 지 얼마나 됐는지', () => {
    expect(monthsLabel(30)).toBe('담은 지 한 달 됐어요');
    expect(monthsLabel(364)).toBe('담은 지 열한 달 됐어요');
    expect(monthsLabel(800)).toBe('담은 지 2년 넘었어요');
  });
});

describe('겹친 것', () => {
  const state: WeekendState = {
    round: 2,
    resting: false,
    candidates: [
      { itemId: 'old', round: 1, addedBy: null },
      { itemId: 'a', round: 2, addedBy: null },
      { itemId: 'b', round: 2, addedBy: null },
      { itemId: 'c', round: 2, addedBy: null },
    ],
    pickers: ['1', '2', '3'],
    picks: [
      { itemId: 'a', userId: '1' },
      { itemId: 'a', userId: '2' },
      { itemId: 'b', userId: '1' },
      { itemId: 'b', userId: '2' },
      { itemId: 'b', userId: '3' },
      { itemId: 'c', userId: '3' },
    ],
  };

  it('둘 이상이 고른 것만, 많이 고른 순으로', () => {
    expect(weekendMatches(state).map((m) => m.itemId)).toEqual(['b', 'a']);
  });

  it('제목', () => {
    expect(matchTitle(2, 2)).toBe('둘 다 골랐어요!');
    expect(matchTitle(4, 4)).toBe('모두 골랐어요!');
    expect(matchTitle(3, 5)).toBe('3명이 골랐어요!');
  });

  it('이름 뒤 조사', () => {
    expect(withParticle('민지', '이', '가')).toBe('민지가');
    expect(withParticle('하준', '이', '가')).toBe('하준이');
    expect(withParticle('Tom', '이', '가')).toBe('Tom가');
  });
});
