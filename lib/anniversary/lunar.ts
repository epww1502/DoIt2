/**
 * 음력 생일: 양력 ↔ 음력 바꾸기 (korean-lunar-calendar, 한국천문연구원 자료 기준 1000~2050년).
 * 그해에 없는 날은 가까운 날로 옮긴다: 윤달이 없으면 평달, 30일이 없는 달이면 29일.
 */
import KoreanLunarCalendar from 'korean-lunar-calendar';

export type LunarDate = {
  year: number;
  month: number;
  day: number;
  /** 윤달 */
  leap: boolean;
};

const pad = (n: number) => String(n).padStart(2, '0');

/** 양력 'YYYY-MM-DD' → 음력. 범위 밖이면 null */
export function toLunar(solar: string): LunarDate | null {
  const [y, m, d] = solar.split('-').map(Number);
  const cal = new KoreanLunarCalendar();
  if (!cal.setSolarDate(y, m, d)) return null;
  const l = cal.getLunarCalendar();
  return { year: l.year, month: l.month, day: l.day, leap: !!l.intercalation };
}

/** 그 음력 날이 정확히 있으면 양력 'YYYY-MM-DD', 없으면 null */
export function exactLunar({
  year,
  month,
  day,
  leap,
}: LunarDate): string | null {
  const cal = new KoreanLunarCalendar();
  if (!cal.setLunarDate(year, month, day, leap)) return null;
  const s = cal.getSolarCalendar();
  return `${s.year}-${pad(s.month)}-${pad(s.day)}`;
}

/** 음력 → 양력. 그해에 없는 날이면 평달로, 그래도 없으면 29일로 옮긴다. 범위 밖이면 null */
export function fromLunar(lunar: LunarDate): string | null {
  return (
    exactLunar(lunar) ??
    (lunar.leap ? exactLunar({ ...lunar, leap: false }) : null) ??
    (lunar.day === 30 ? exactLunar({ ...lunar, day: 29, leap: false }) : null)
  );
}

/** '음력 11월 17일', 윤달이면 '음력 윤6월 1일' */
export function lunarLabel(l: LunarDate, withYear = false) {
  return `음력 ${withYear ? `${l.year}년 ` : ''}${l.leap ? '윤' : ''}${l.month}월 ${l.day}일`;
}

/** 그해의 윤달 (몇 월 뒤에 오는지). 없으면 null */
export function leapMonthOf(year: number): number | null {
  for (let m = 1; m <= 12; m++) {
    if (exactLunar({ year, month: m, day: 1, leap: true })) return m;
  }
  return null;
}

/** 그 음력 달의 날 수 (29 또는 30). 그 달이 없으면 0 */
export function lunarMonthDays(l: Omit<LunarDate, 'day'>): number {
  if (exactLunar({ ...l, day: 30 })) return 30;
  return exactLunar({ ...l, day: 1 }) ? 29 : 0;
}

/** 다음(dir 1)·이전(dir -1) 음력 달. 윤달도 한 달로 친다 */
export function shiftLunarMonth(
  l: Omit<LunarDate, 'day'>,
  dir: -1 | 1
): Omit<LunarDate, 'day'> {
  if (dir === 1) {
    if (!l.leap && leapMonthOf(l.year) === l.month) return { ...l, leap: true };
    return l.month === 12
      ? { year: l.year + 1, month: 1, leap: false }
      : { year: l.year, month: l.month + 1, leap: false };
  }
  if (l.leap) return { ...l, leap: false };
  const prev =
    l.month === 1
      ? { year: l.year - 1, month: 12 }
      : { year: l.year, month: l.month - 1 };
  return { ...prev, leap: leapMonthOf(prev.year) === prev.month };
}
