import 'dayjs/locale/ko';
import dayjs from 'dayjs';

import {
  dayCount,
  defaultRules,
  headline,
  headlineChip,
  moveRules,
  nextOfEachRule,
  nthChoices,
  parseRules,
  ruleLabel,
  todayLabel,
  upcomingDates,
  withIeyo,
} from '@/lib/anniversary/dates';
import type { AnniversaryRule } from '@/lib/anniversary/types';

dayjs.locale('ko');

const TODAY = '2026-12-23';
const couple = {
  kind: 'couple' as const,
  title: '사귄 날',
  date: '2024-04-11',
  rules: defaultRules('couple', '2024-04-11'),
};
const once = (date: string, rules: AnniversaryRule[] = []) => ({
  kind: 'custom' as const,
  title: '모임',
  date,
  rules,
});
const dates = (date: string, rule: AnniversaryRule, from: string, n: number) =>
  upcomingDates(once(date, [rule]), from, n).map((o) => o.date);

describe('사귄 날', () => {
  it('시작한 날을 1일로 센다', () => {
    expect(dayCount('2024-04-11', '2024-04-11')).toBe(1);
    expect(headline(couple, TODAY)).toBe('함께한 지 987일');
    expect(headlineChip(couple, TODAY)).toBe('1000일 D-13');
  });

  it('100일마다와 매년을 가까운 순으로 보여준다', () => {
    expect(upcomingDates(couple, TODAY, 3)).toEqual([
      { date: '2027-01-05', label: '1000일' },
      { date: '2027-04-11', label: '3주년' },
      { date: '2027-04-15', label: '1100일' },
    ]);
    expect(nextOfEachRule(couple, TODAY).map((o) => o.label)).toEqual([
      '1000일',
      '3주년',
    ]);
  });

  it('그날이면 오늘 이름이 나온다', () => {
    expect(todayLabel(couple, '2027-01-05')).toBe('1000일');
    expect(todayLabel(couple, '2027-01-06')).toBeNull();
  });

  it('매달은 달수로, 주년과 겹치면 주년만', () => {
    const monthly = {
      ...couple,
      rules: [{ type: 'month', day: 11 }, { type: 'year' }] as const,
    };
    const labels = upcomingDates(
      { ...monthly, rules: [...monthly.rules] },
      '2027-03-01',
      2
    ).map((o) => o.label);
    expect(labels).toEqual(['35개월', '3주년']);
  });
});

describe('반복', () => {
  it('매달 31일은 짧은 달에 마지막 날이고 밀리지 않는다', () => {
    expect(
      dates('2027-01-31', { type: 'month', day: 31 }, '2027-01-31', 5)
    ).toEqual([
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
      '2027-04-30',
      '2027-05-31',
    ]);
  });

  it('2월 29일은 윤년이 아니면 28일', () => {
    expect(dates('2024-02-29', { type: 'year' }, '2026-03-01', 2)).toEqual([
      '2027-02-28',
      '2028-02-29',
    ]);
  });

  it('올해 날이 지났으면 내년', () => {
    expect(dates('2000-03-14', { type: 'year' }, TODAY, 1)).toEqual([
      '2027-03-14',
    ]);
    expect(dates('2000-12-31', { type: 'year' }, TODAY, 1)).toEqual([
      '2026-12-31',
    ]);
  });

  it('매달 셋째 주 토요일은 그 달의 세 번째 토요일', () => {
    const rule = { type: 'month', day: 16, nth: { week: 3, day: 6 } } as const;
    expect(dates('2026-05-16', rule, TODAY, 2)).toEqual([
      '2027-01-16',
      '2027-02-20',
    ]);
  });

  it('마지막 주 금요일, 5월 둘째 주 일요일', () => {
    expect(
      dates(
        '2026-01-30',
        { type: 'month', day: 30, nth: { week: -1, day: 5 } },
        '2027-01-01',
        2
      )
    ).toEqual(['2027-01-29', '2027-02-26']);
    expect(
      dates('2026-05-10', { type: 'year', nth: { week: 2, day: 0 } }, TODAY, 1)
    ).toEqual(['2027-05-09']);
  });

  it('매주 화·목, 2주마다 토요일', () => {
    expect(
      dates('2026-12-01', { type: 'week', every: 1, days: [4, 2] }, TODAY, 3)
    ).toEqual(['2026-12-24', '2026-12-29', '2026-12-31']);
    // 12월 5일(토)부터 2주마다: 19일 다음은 1월 2일
    expect(
      dates('2026-12-05', { type: 'week', every: 2, days: [6] }, TODAY, 2)
    ).toEqual(['2027-01-02', '2027-01-16']);
  });

  it('첫 날 전에는 돌아오지 않는다', () => {
    expect(
      dates('2027-02-10', { type: 'week', every: 1, days: [1, 3] }, TODAY, 2)
    ).toEqual(['2027-02-10', '2027-02-15']);
  });

  it('한 번뿐인 날은 지나면 D+로 센다', () => {
    expect(headlineChip(once('2027-01-25'), TODAY)).toBe('D-33');
    expect(upcomingDates(once('2026-12-20'), TODAY, 1)).toEqual([]);
    expect(headlineChip(once('2026-12-20'), TODAY)).toBe('D+3');
  });
});

describe('날짜로 고를 것', () => {
  it('다섯째 주는 마지막 주로만, 넷째이면서 마지막이면 둘 다', () => {
    expect(nthChoices('2027-01-16')).toEqual([{ week: 3, day: 6 }]);
    expect(nthChoices('2027-01-30')).toEqual([{ week: -1, day: 6 }]);
    expect(nthChoices('2027-02-27')).toEqual([
      { week: 4, day: 6 },
      { week: -1, day: 6 },
    ]);
  });

  it('날짜를 바꾸면 반복도 따라간다', () => {
    const move = (rule: AnniversaryRule) =>
      moveRules([rule], '2027-01-16', '2027-01-20')[0];
    expect(move({ type: 'month', day: 16 })).toEqual({
      type: 'month',
      day: 20,
    });
    // '매달 마지막 날'로 골라 둔 것은 그대로
    expect(move({ type: 'month', day: 31 })).toEqual({
      type: 'month',
      day: 31,
    });
    expect(move({ type: 'week', every: 2, days: [6] })).toEqual({
      type: 'week',
      every: 2,
      days: [3],
    });
    expect(
      ruleLabel(
        move({ type: 'month', day: 16, nth: { week: 3, day: 6 } }),
        '2027-01-20'
      )
    ).toBe('매달 셋째 주 수요일');
  });
});

describe('글', () => {
  it('반복을 말로 쓴다', () => {
    const d = '2026-05-10';
    expect(ruleLabel({ type: 'year' }, d)).toBe('매년 5월 10일');
    expect(ruleLabel({ type: 'year', nth: { week: 2, day: 0 } }, d)).toBe(
      '매년 5월 둘째 주 일요일'
    );
    expect(ruleLabel({ type: 'month', day: 31 }, d)).toBe('매달 마지막 날');
    expect(ruleLabel({ type: 'week', every: 1, days: [4, 2] }, d)).toBe(
      '매주 화·목'
    );
    expect(ruleLabel({ type: 'week', every: 2, days: [6] }, d)).toBe(
      '2주마다 토요일'
    );
  });

  it('받침에 맞춰 끝을 붙인다', () => {
    expect(withIeyo('1000일')).toBe('1000일이에요');
    expect(withIeyo('민수')).toBe('민수예요');
    expect(withIeyo('D-day')).toBe('D-day이에요');
  });
});

it('모르는 반복은 뺀다', () => {
  expect(
    parseRules([
      { type: 'year' },
      { type: 'solarTerm' },
      { type: 'month', day: 40 },
      { type: 'month', day: 3, nth: { week: 9, day: 1 } },
      { type: 'week', every: 1, days: [] },
      null,
    ])
  ).toEqual([{ type: 'year' }]);
  expect(parseRules({})).toEqual([]);
});
