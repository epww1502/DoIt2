import { parseRules, ruleLabel, upcomingDates } from '@/lib/anniversary/dates';
import {
  fromLunar,
  leapMonthOf,
  lunarMonthDays,
  shiftLunarMonth,
  toLunar,
} from '@/lib/anniversary/lunar';
import { pastOccurrences } from '@/lib/anniversary/past';
import type { Anniversary } from '@/lib/anniversary/types';

describe('음력 바꾸기', () => {
  it('설날·추석이 나라에서 정한 날과 같다', () => {
    expect(fromLunar({ year: 2025, month: 1, day: 1, leap: false })).toBe(
      '2025-01-29'
    );
    expect(fromLunar({ year: 2026, month: 1, day: 1, leap: false })).toBe(
      '2026-02-17'
    );
    expect(fromLunar({ year: 2025, month: 8, day: 15, leap: false })).toBe(
      '2025-10-06'
    );
    expect(fromLunar({ year: 2026, month: 8, day: 15, leap: false })).toBe(
      '2026-09-25'
    );
    expect(toLunar('2024-09-17')).toEqual({
      year: 2024,
      month: 8,
      day: 15,
      leap: false,
    });
  });
  it('윤달이 없는 해에는 평달로', () => {
    // 2025년에는 윤6월이 있고 2026년에는 없다
    expect(fromLunar({ year: 2025, month: 6, day: 1, leap: true })).toBe(
      '2025-07-25'
    );
    expect(fromLunar({ year: 2026, month: 6, day: 1, leap: true })).toBe(
      fromLunar({ year: 2026, month: 6, day: 1, leap: false })
    );
  });
  it('30일이 없는 달이면 29일로', () => {
    // 2026년 음력 2월은 29일까지
    expect(fromLunar({ year: 2026, month: 2, day: 30, leap: false })).toBe(
      fromLunar({ year: 2026, month: 2, day: 29, leap: false })
    );
  });
});

describe('음력 생일', () => {
  const birthday: Pick<Anniversary, 'kind' | 'title' | 'date' | 'rules'> = {
    kind: 'birthday',
    title: '엄마 생일',
    // 음력 1970년 8월 15일
    date: fromLunar({ year: 1970, month: 8, day: 15, leap: false })!,
    rules: [{ type: 'lunar' }],
  };
  it('해마다 양력 날짜가 바뀐다', () => {
    expect(upcomingDates(birthday, '2025-01-01', 2)).toEqual([
      { date: '2025-10-06', label: '엄마 생일' },
      { date: '2026-09-25', label: '엄마 생일' },
    ]);
  });
  it('음력 11·12월생은 양력으로 다음 해 1월에 올 수 있다', () => {
    const winter = {
      ...birthday,
      date: fromLunar({ year: 1990, month: 12, day: 1, leap: false })!,
    };
    const [next] = upcomingDates(winter, '2026-12-27', 1);
    expect(toLunar(next.date)).toMatchObject({ month: 12, day: 1 });
    expect(next.date >= '2026-12-27').toBe(true);
  });
  it('저장된 규칙을 읽고 이름을 붙인다', () => {
    expect(parseRules([{ type: 'lunar' }])).toEqual([{ type: 'lunar' }]);
    expect(ruleLabel({ type: 'lunar' }, birthday.date)).toBe(
      '매년 음력 8월 15일'
    );
  });
});

describe('음력 생일의 지난 날', () => {
  it('지난 생일도 해마다 음력 날에 맞춰 센다', () => {
    const born = fromLunar({ year: 2020, month: 8, day: 15, leap: false })!;
    const past = pastOccurrences(
      {
        kind: 'birthday',
        title: '생일',
        date: born,
        rules: [{ type: 'lunar' }],
      },
      '2026-01-01'
    );
    expect(past.map((o) => o.date)).toEqual([
      '2025-10-06',
      '2024-09-17',
      fromLunar({ year: 2023, month: 8, day: 15, leap: false }),
      fromLunar({ year: 2022, month: 8, day: 15, leap: false }),
      fromLunar({ year: 2021, month: 8, day: 15, leap: false }),
      born,
    ]);
  });
});

describe('음력 달력 넘기기', () => {
  it('윤달이 있는 해는 그 달 뒤에 윤달이 온다 (2025년 윤6월)', () => {
    expect(leapMonthOf(2025)).toBe(6);
    expect(leapMonthOf(2026)).toBeNull();
    const june = { year: 2025, month: 6, leap: false };
    expect(shiftLunarMonth(june, 1)).toEqual({ ...june, leap: true });
    expect(shiftLunarMonth({ ...june, leap: true }, 1)).toEqual({
      year: 2025,
      month: 7,
      leap: false,
    });
    expect(shiftLunarMonth({ year: 2025, month: 7, leap: false }, -1)).toEqual({
      ...june,
      leap: true,
    });
    expect(shiftLunarMonth({ year: 2026, month: 1, leap: false }, -1)).toEqual({
      year: 2025,
      month: 12,
      leap: false,
    });
  });

  it('달마다 29일 또는 30일', () => {
    const days = Array.from({ length: 12 }, (_, i) =>
      lunarMonthDays({ year: 2026, month: i + 1, leap: false })
    );
    expect(days.every((d) => d === 29 || d === 30)).toBe(true);
    expect(lunarMonthDays({ year: 2026, month: 6, leap: true })).toBe(0);
  });
});
