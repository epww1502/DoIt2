import dayjs from 'dayjs';

import { defaultRules } from '@/lib/anniversary/dates';
import type { Anniversary } from '@/lib/anniversary/types';
import { planReminders } from '@/lib/reminderPlan';

const now = dayjs('2026-12-23T12:00:00').valueOf();
const ann = (extra: Partial<Anniversary>): Anniversary => ({
  id: 'a',
  kind: 'couple',
  title: '사귄 날',
  date: '2024-04-11',
  rules: defaultRules('couple', '2024-04-11'),
  remind: ['week', 'day', 'morning'],
  pinned: true,
  createdAt: '',
  ...extra,
});
const plan = (...anniversaries: Anniversary[]) =>
  planReminders(
    [{ spaceId: 's', title: '우리 둘', items: [], anniversaries }],
    {
      weekend: false,
      now,
    }
  );

describe('기념일 알림', () => {
  it('7일 전, 전날, 당일에 그날 이름으로 알린다', () => {
    const first = plan(ann({})).slice(0, 3);
    expect(first.map((e) => dayjs(e.at).format('MM-DD HH'))).toEqual([
      '12-29 10',
      '01-04 20',
      '01-05 09',
    ]);
    expect(first.map((e) => e.body)).toEqual([
      '1000일까지 일주일 남았어요',
      '내일은 1000일이에요',
      '오늘은 1000일이에요! 🎉',
    ]);
    expect(first[0]).toMatchObject({ kind: 'anniversary', itemId: null });
  });

  it('매주 모임도 세 번치만 걸고 id가 겹치지 않는다', () => {
    const entries = plan(
      ann({
        kind: 'meet',
        title: '독서 모임',
        rules: [{ type: 'week', every: 1, days: [2, 4] }],
        remind: ['morning'],
      })
    );
    expect(entries).toHaveLength(3);
    expect(new Set(entries.map((e) => e.id)).size).toBe(3);
  });

  it('알림을 다 끄거나 지난 날이면 걸지 않는다', () => {
    expect(plan(ann({ remind: [] }))).toEqual([]);
    expect(plan(ann({ rules: [], date: '2026-12-01' }))).toEqual([]);
  });
});
