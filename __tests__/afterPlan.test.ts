import {
  afterPlanLabel,
  afterPlans,
  closeAfterPlans,
  quickDays,
  recordDates,
} from '@/lib/bucket/afterPlan';
import type { BucketItem } from '@/lib/bucket/types';

const today = '2027-01-04';
const item = (id: string, date: string, extra: Partial<BucketItem> = {}) =>
  ({
    id,
    title: id,
    kind: 'place',
    done: null,
    goal: { date, remind: [] },
    ...extra,
  }) as BucketItem;
const ids = (items: BucketItem[], closed = {}, day = today) =>
  afterPlans(items, closed, day).map((it) => it.id);

it('정한 날 다음 날부터 사흘만, 최근에 지난 것부터 묻는다', () => {
  const items = [
    item('4일 전', '2026-12-31'),
    item('3일 전', '2027-01-01'),
    item('어제', '2027-01-03'),
    item('오늘', '2027-01-04'),
  ];
  expect(ids(items)).toEqual(['어제', '3일 전']);
});

it('기간이면 마지막 날이 지나야 묻는다', () => {
  const goal = (until: string) => ({ date: '2026-12-20', until, remind: [] });
  expect(
    ids([
      item('끝남', '', { goal: goal('2027-01-03') }),
      item('아직', '', { goal: goal('2027-01-04') }),
    ])
  ).toEqual(['끝남']);
});

it('해냈거나, 시작했거나, 날짜가 없으면 묻지 않는다', () => {
  const day = '2027-01-03';
  expect(
    ids([
      item('done', day, { done: { date: day } as BucketItem['done'] }),
      item('started', day, { started: { date: day } }),
      item('none', day, { goal: null }),
    ])
  ).toEqual([]);
});

it('닫으면 다시 묻지 않고, 날짜를 다시 잡아 또 지나면 묻는다', () => {
  const a = item('a', '2027-01-03');
  const b = item('b', '2027-01-03');
  const closed = closeAfterPlans({ old: '2026-12-01' }, [a, b], today);
  expect(closed).toEqual({ a: '2027-01-03', b: '2027-01-03' });
  expect(ids([a, b], closed)).toEqual([]);
  expect(ids([item('a', '2027-01-09')], closed, '2027-01-10')).toEqual(['a']);
});

it('언제 하기로 했는지 알려 준다', () => {
  expect(afterPlanLabel(item('a', '2027-01-02'))).toBe(
    '1월 2일 토요일에 가기로 했어요'
  );
  const trip = (date: string, until: string) =>
    item('b', date, { kind: 'activity', goal: { date, until, remind: [] } });
  expect(afterPlanLabel(trip('2027-01-02', '2027-01-03'))).toBe(
    '1월 2일~3일에 하기로 했어요'
  );
  expect(afterPlanLabel(trip('2026-12-31', '2027-01-02'))).toBe(
    '12월 31일~1월 2일에 하기로 했어요'
  );
});

it('기록 화면에 정했던 날을 채운다', () => {
  expect(recordDates({ date: '2027-01-02', remind: [] })).toEqual({
    date: '2027-01-02',
  });
  expect(
    recordDates({ date: '2027-01-02', until: '2027-01-03', remind: [] })
  ).toEqual({ date: '2027-01-03', startDate: '2027-01-02' });
});

it.each([
  ['2027-01-04', ['이번 토요일 09', '이번 일요일 10', '다음 토요일 16']],
  ['2027-01-09', ['오늘 09', '이번 일요일 10', '다음 토요일 16']],
  ['2027-01-10', ['오늘 10', '다음 토요일 16', '다음 일요일 17']],
])('%s에 한 번에 고를 수 있는 날', (day, expected) => {
  expect(quickDays(day).map((d) => `${d.label} ${d.date.slice(-2)}`)).toEqual(
    expected
  );
});
