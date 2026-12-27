import {
  markWishAsked,
  pickOldWish,
  wishAge,
  wishAgeLabel,
} from '@/lib/bucket/oldWish';
import type { BucketItem } from '@/lib/bucket/types';

const today = '2026-12-27';
const item = (id: string, day: string, extra: Partial<BucketItem> = {}) =>
  ({
    id,
    title: id,
    createdAt: `${day}T03:00:00Z`,
    done: null,
    ...extra,
  }) as BucketItem;

it('담은 지 30일 지난 것 중 가장 오래된 것을 고른다', () => {
  const items = [
    item('new', '2026-12-20'),
    item('old', '2026-11-20'),
    item('oldest', '2026-10-30'),
  ];
  expect(pickOldWish(items, {}, today)?.id).toBe('oldest');
  expect(pickOldWish([item('a', '2026-11-28')], {}, today)).toBeNull();
  expect(pickOldWish([item('a', '2026-11-27')], {}, today)?.id).toBe('a');
  expect(pickOldWish([], {}, today)).toBeNull();
});

it('잊은 것이 아니면 묻지 않는다', () => {
  const day = '2026-10-30';
  const todo = { id: 't', text: '예약', done: true };
  const items = [
    item('goal', day, { goal: { date: '2027-01-01', remind: [] } }),
    item('started', day, { started: { date: '2026-12-01' } }),
    item('yearly', day, { repeat: { every: 'year' } }),
    item('checked', day, { todos: [todo] }),
    item('done', day, { done: { date: day } as BucketItem['done'] }),
    item('broken', day, { createdAt: '' }),
  ];
  expect(pickOldWish(items, {}, today)).toBeNull();
  // 할 것이 있어도 하나도 안 했으면 묻는다
  const untouched = item('todo', day, { todos: [{ ...todo, done: false }] });
  expect(pickOldWish([untouched], {}, today)?.id).toBe('todo');
});

it('하나에 답하면 일주일 쉬고, 같은 것은 60일 뒤에 다시 묻는다', () => {
  const items = [item('a', '2026-10-01'), item('b', '2026-10-02')];
  const asked = markWishAsked({}, 'a', today);
  expect(pickOldWish(items, asked, '2027-01-02')).toBeNull();
  expect(pickOldWish(items, asked, '2027-01-03')?.id).toBe('b');
  expect(pickOldWish([items[0]], asked, '2027-02-24')).toBeNull();
  expect(pickOldWish([items[0]], asked, '2027-02-25')?.id).toBe('a');
});

it('답한 기록은 60일이 지나면 지운다', () => {
  expect(
    markWishAsked({ old: '2026-10-28', recent: '2026-10-29' }, 'x', today)
  ).toEqual({ recent: '2026-10-29', x: today });
});

it('담은 지 얼마나 됐는지 말한다', () => {
  expect(wishAgeLabel(wishAge(item('a', '2026-11-12'), today))).toBe(
    '담은 지 45일 됐어요'
  );
  expect(wishAgeLabel(400)).toBe('담은 지 1년 넘었어요');
});
