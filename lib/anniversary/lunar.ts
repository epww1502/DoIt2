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
