import dayjs from 'dayjs';

import { nextYearOf, restUntilFor } from '@/lib/anniversary/link';
import { nextYearName } from '@/lib/anniversary/nextYear';
import type { Anniversary } from '@/lib/anniversary/types';
import type { BucketItem } from '@/lib/bucket/types';
import { planReminders } from '@/lib/reminderPlan';

const NOW = dayjs('2026-12-23T12:00:00').valueOf();

const ann = (extra: Partial<Anniversary> = {}): Anniversary => ({
  id: 'us',
  kind: 'couple',
  title: '사귄 날',
  date: '2026-01-12',
  rules: [{ type: 'year' }],
  remind: ['week', 'day', 'morning'],
  pinned: true,
  createdAt: '',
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
    createdAt: '',
    done: null,
    goal: { date: '2027-01-12', remind: ['day', 'morning'] },
    ...extra,
  }) as BucketItem;

const plan = (anniversaries: Anniversary[], items: BucketItem[]) =>
  planReminders([{ spaceId: 's', title: '우리 둘', items, anniversaries }], {
    weekend: false,
    now: NOW,
  }).filter((e) => e.at < dayjs('2027-02-01').valueOf());

describe('기념일 알림에 그날 할 것 합치기', () => {
  it('같은 날 같은 때의 목표 알림은 기념일 알림 하나로 합친다', () => {
    const entries = plan([ann()], [item('파스타집'), item('온실 카페')]);
    expect(entries.map((e) => e.body)).toEqual([
      '1주년까지 일주일 남았어요',
      "내일은 1주년이에요\n'파스타집' 외 1개를 하기로 했어요",
      "오늘은 1주년이에요! 🎉\n'파스타집' 외 1개를 하기로 했어요",
      "'파스타집' 다녀왔어요? 기억날 때 기록을 남겨 봐요 📸",
      "'온실 카페' 다녀왔어요? 기억날 때 기록을 남겨 봐요 📸",
    ]);
    expect(entries[2]).toMatchObject({ itemId: null, anniversaryId: 'us' });
  });

  it('하나뿐이면 누를 때 그 항목이 열린다', () => {
    const morning = plan([ann()], [item('파스타집')]).find(
      (e) => e.id === 'ann:us:2027-01-12:morning'
    );
    expect(morning).toMatchObject({
      itemId: '파스타집',
      body: "오늘은 1주년이에요! 🎉\n'파스타집'도 하기로 했어요",
    });
    expect(morning).not.toHaveProperty('anniversaryId');
  });

  it('기념일 알림을 끈 때와 날짜가 다른 것은 따로 알린다', () => {
    const ids = plan(
      [ann({ remind: ['morning'] })],
      [
        item('a'),
        item('b', { goal: { date: '2027-01-13', remind: ['morning'] } }),
      ]
    ).map((e) => e.id);
    expect(ids).toContain('goal:a:day');
    expect(ids).not.toContain('goal:a:morning');
    expect(ids).toContain('goal:b:morning');
  });

  it('같은 날 기념일이 둘이어도 할 것 하나는 한 번만 알린다', () => {
    const entries = plan(
      [
        ann(),
        ann({
          id: 'mom',
          kind: 'birthday',
          title: '엄마 생일',
          date: '1960-01-12',
        }),
      ],
      [
        item('a'),
        item('b', {
          anniversary: {
            id: 'mom',
            date: '2027-01-12',
            label: '엄마 생일',
            added: true,
          },
        }),
      ]
    );
    const count = (id: string) =>
      entries.filter((e) => e.at === dayjs('2027-01-12T09:00:00').valueOf())
        .length && entries.filter((e) => e.body.includes(`'${id}'도`)).length;
    // 전날과 당일에 한 번씩
    expect(count('a')).toBe(2);
    expect(count('b')).toBe(2);
    expect(entries.some((e) => /^goal:.*:(day|morning)$/.test(e.id))).toBe(
      false
    );
  });

  it('다른 공간의 할 것은 합치지 않는다', () => {
    const ids = planReminders(
      [
        { spaceId: 's', title: '우리', items: [], anniversaries: [ann()] },
        { spaceId: 't', title: '친구', items: [item('a')] },
      ],
      { weekend: false, now: NOW }
    ).map((e) => e.id);
    expect(ids).toContain('goal:a:morning');
  });
});

describe('다음 해 기념일', () => {
  it('해마다 오는 날이면 다음 번과 그때의 이름을 준다', () => {
    expect(nextYearOf(ann(), '2027-01-12', '2027-01-12')).toEqual({
      date: '2028-01-12',
      label: '2주년',
    });
  });

  it('며칠 먼저 해냈어도 이번이 아니라 다음 해로', () => {
    expect(nextYearOf(ann(), '2027-01-12', '2027-01-09')?.date).toBe(
      '2028-01-12'
    );
  });

  it('음력 생일은 다음 해의 음력 날짜로', () => {
    const lunar = ann({
      kind: 'birthday',
      title: '아빠 생신',
      date: '1960-05-05',
      rules: [{ type: 'lunar' }],
    });
    const first = nextYearOf(lunar, '1960-05-05', '2026-12-28')!;
    const second = nextYearOf(lunar, first.date, first.date)!;
    expect(second.date > first.date).toBe(true);
    expect(second.date.slice(5)).not.toBe(first.date.slice(5));
  });

  it('500일처럼 해마다 오지 않는 날이면 묻지 않는다', () => {
    const days = ann({ rules: [{ type: 'days', n: 100 }, { type: 'year' }] });
    expect(nextYearOf(days, '2026-04-21', '2026-04-21')).toBeNull();
  });

  it('그날의 30일 전에 다시 올라온다', () => {
    expect(restUntilFor('2028-09-12')).toBe('2028-08-13');
  });

  it('늦게 기록해서 다음 번이 올해면 올해라고 한다', () => {
    expect(nextYearName('birthday', '2028-09-12', '2027-09-12')).toBe(
      '내년 생일'
    );
    expect(nextYearName('couple', '2027-09-12', '2027-01-03')).toBe(
      '올해 기념일'
    );
  });
});
