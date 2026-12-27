/**
 * 기념일 날짜 계산. 늘 시작한 날에서 바로 구한다
 * (앞의 날에 한 달씩 더해 가면 1월 31일 → 2월 28일 → 3월 28일처럼 밀린다).
 */
import dayjs, { type Dayjs } from 'dayjs';

import { DATE_FORMAT } from '@/lib/date';

import { fromLunar, lunarLabel, toLunar } from './lunar';

import {
  ANNIVERSARY_META,
  type Anniversary,
  type AnniversaryKind,
  type AnniversaryRule,
  type NthWeekday,
} from './types';

/** 다가오는 하루. label: '1000일', '3주년', '지우 생일' */
export type Occurrence = { date: string; label: string };

type DateInfo = Pick<Anniversary, 'kind' | 'title' | 'date' | 'rules'>;

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const WEEK_NAMES: Record<number, string> = {
  1: '첫째 주',
  2: '둘째 주',
  3: '셋째 주',
  4: '넷째 주',
  [-1]: '마지막 주',
};

/** 두 날 사이의 날 수 (서머타임이 있는 곳에서도 정수가 되게 반올림한다) */
export function daysBetween(from: string, to: string) {
  return Math.round(dayjs(to).diff(dayjs(from), 'day', true));
}

/** 'D-13', 'D-DAY', 지났으면 'D+3' */
export function dday(date: string, today: string) {
  const left = daysBetween(today, date);
  if (left === 0) return 'D-DAY';
  return left > 0 ? `D-${left}` : `D+${-left}`;
}

/** 시작한 날을 1일로 센 날 수 */
export function dayCount(start: string, today: string) {
  return daysBetween(start, today) + 1;
}

/** 그 달의 day일. 그 달에 없는 날이면 마지막 날 */
function dayInMonth(month: Dayjs, day: number) {
  return month.date(Math.min(day, month.daysInMonth()));
}

function nthInMonth(month: Dayjs, { week, day }: NthWeekday) {
  if (week < 0) {
    const last = month.date(month.daysInMonth());
    return last.subtract((last.day() - day + 7) % 7, 'day');
  }
  const first = month.date(1);
  return first.add(((day - first.day() + 7) % 7) + (week - 1) * 7, 'day');
}

/** 이 날이 그 달의 몇째 주 요일인지. 넷째이면서 마지막이면 둘 다, 다섯째는 마지막 주로 */
export function nthChoices(date: string): NthWeekday[] {
  const d = dayjs(date);
  const week = Math.ceil(d.date() / 7);
  const isLast = d.date() + 7 > d.daysInMonth();
  return [
    ...(week <= 4 ? [{ week, day: d.day() }] : []),
    ...(isLast ? [{ week: -1, day: d.day() }] : []),
  ];
}

/** 규칙 하나로 from부터 count개. 시작한 날 전은 없다 */
function ruleDates(
  start: string,
  rule: AnniversaryRule,
  from: string,
  count: number
): { date: string; index: number }[] {
  const out: { date: string; index: number }[] = [];
  const begin = from > start ? from : start;
  const add = (day: Dayjs, index: number) => {
    const date = day.format(DATE_FORMAT);
    if (date >= begin && out.length < count) out.push({ date, index });
  };
  const s = dayjs(start);
  const b = dayjs(begin);

  if (rule.type === 'days') {
    let k = Math.max(1, Math.ceil(dayCount(start, begin) / rule.n));
    for (; out.length < count; k++) {
      add(s.add(k * rule.n - 1, 'day'), k * rule.n);
    }
    return out;
  }
  if (rule.type === 'lunar') {
    const born = toLunar(start);
    if (!born) return out;
    // 음력 한 해는 양력으로 다음 해 1~2월까지 걸치니 한 해 앞부터 본다
    for (let y = Math.max(born.year, b.year() - 1); out.length < count; y++) {
      const solar = fromLunar({ ...born, year: y });
      // 바꿀 수 있는 해(2050년)를 넘으면 멈춘다
      if (!solar) break;
      add(dayjs(solar), y - born.year);
    }
    return out;
  }
  if (rule.type === 'week') {
    if (rule.days.length === 0) return out;
    const every = Math.max(1, rule.every);
    const weekOne = s.subtract(s.day(), 'day');
    const passed = Math.floor(
      daysBetween(weekOne.format(DATE_FORMAT), begin) / 7
    );
    const days = [...rule.days].sort((x, y) => x - y);
    for (let w = passed - (passed % every); out.length < count; w += every) {
      for (const day of days) add(weekOne.add(w * 7 + day, 'day'), w);
    }
    return out;
  }
  const step = rule.type === 'year' ? 12 : 1;
  const firstMonth = s.date(1);
  const months = (b.year() - s.year()) * 12 + (b.month() - s.month());
  for (
    let m = Math.max(0, months - (months % step));
    out.length < count;
    m += step
  ) {
    const month = firstMonth.add(m, 'month');
    const day = rule.type === 'month' ? rule.day : s.date();
    add(
      rule.nth ? nthInMonth(month, rule.nth) : dayInMonth(month, day),
      m / step
    );
  }
  return out;
}

function labelOf(a: DateInfo, rule: AnniversaryRule, index: number) {
  if (rule.type === 'days') return `${index}일`;
  // 사귀기 시작한 바로 그날
  if (a.kind === 'couple' && index === 0) return '1일';
  if (index > 0 && rule.type === 'year') {
    if (a.kind === 'couple') return `${index}주년`;
    if (a.kind === 'wedding') return `결혼 ${index}주년`;
  }
  if (index > 0 && rule.type === 'month' && a.kind === 'couple') {
    return `${index}개월`;
  }
  return a.title;
}

/** 규칙마다 다가오는 count개씩, 가까운 날부터. 같은 날이면 하나로 합친다 */
function collect(a: DateInfo, from: string, count: number): Occurrence[] {
  if (a.rules.length === 0) {
    return a.date >= from ? [{ date: a.date, label: a.title }] : [];
  }
  const byDate = new Map<string, string[]>();
  // 달수는 다른 이름(3주년)이 없는 날에만 붙인다
  const rank = { year: 0, lunar: 0, days: 1, week: 2, month: 3 };
  for (const rule of [...a.rules].sort((x, y) => rank[x.type] - rank[y.type])) {
    for (const { date, index } of ruleDates(a.date, rule, from, count)) {
      const labels = byDate.get(date) ?? [];
      const label = labelOf(a, rule, index);
      if (labels.length > 0 && rule.type === 'month') continue;
      if (!labels.includes(label)) byDate.set(date, [...labels, label]);
    }
  }
  return [...byDate]
    .map(([date, labels]) => ({ date, label: labels.join(' · ') }))
    .sort((x, y) => (x.date < y.date ? -1 : 1));
}

/** 오늘(from)부터 다가오는 날 count개. 지난 한 번뿐인 날이면 빈 목록 */
export function upcomingDates(a: DateInfo, from: string, count: number) {
  return collect(a, from, count).slice(0, count);
}

/** 규칙마다 가장 가까운 하루씩 (모아보기: 1000일과 3주년을 따로 보여준다) */
export function nextOfEachRule(a: DateInfo, today: string) {
  return collect(a, today, 1);
}

/** 그날에 맞는 규칙과 몇 번째인지 (100일째면 days 규칙의 100) */
export function rulesOn(a: DateInfo, day: string) {
  return a.rules.flatMap((rule) =>
    ruleDates(a.date, rule, day, 1)
      .filter((hit) => hit.date === day)
      .map(({ index }) => ({ rule, index }))
  );
}

/** 오늘이 그날이면 그 이름, 아니면 null */
export function todayLabel(a: DateInfo, today: string) {
  const next = upcomingDates(a, today, 1)[0];
  return next?.date === today ? next.label : null;
}

const nthLabel = ({ week, day }: NthWeekday) =>
  `${WEEK_NAMES[week] ?? '마지막 주'} ${WEEKDAYS[day]}요일`;

/** '매년 3월 14일', '매달 셋째 주 토요일', '2주마다 토요일' */
export function ruleLabel(rule: AnniversaryRule, date: string) {
  const d = dayjs(date);
  switch (rule.type) {
    case 'days':
      return `${rule.n}일마다`;
    case 'lunar': {
      const born = toLunar(date);
      return born ? `매년 ${lunarLabel(born)}` : '매년 음력';
    }
    case 'year':
      return rule.nth
        ? `매년 ${d.format('M월')} ${nthLabel(rule.nth)}`
        : `매년 ${d.format('M월 D일')}`;
    case 'month':
      if (rule.nth) return `매달 ${nthLabel(rule.nth)}`;
      return rule.day >= 31 ? '매달 마지막 날' : `매달 ${rule.day}일`;
    case 'week': {
      const days = [...rule.days].sort((x, y) => x - y);
      const every = rule.every > 1 ? `${rule.every}주마다` : '매주';
      if (days.length === 7 && rule.every <= 1) return '매일';
      return days.length === 1
        ? `${every} ${WEEKDAYS[days[0]]}요일`
        : `${every} ${days.map((x) => WEEKDAYS[x]).join('·')}`;
    }
  }
}

/** '1월 25일 (월)', 올해도 내년도 아니면 연도까지 */
export function dayLabel(date: string, today: string) {
  const d = dayjs(date);
  const near = Math.abs(daysBetween(today, date)) < 365;
  return d.format(near ? 'M월 D일 (dd)' : 'YYYY년 M월 D일 (dd)');
}

/** 받침에 맞춰 '이에요'나 '예요'를 붙인다 */
export function withIeyo(word: string) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  const open = code >= 0 && code < 11172 && code % 28 === 0;
  return `${word}${open ? '예요' : '이에요'}`;
}

/** 한 줄 카드 글: 날을 세는 것은 '함께한 지 987일', 나머지는 이름 */
export function headline(a: DateInfo, today: string) {
  if (a.date <= today) {
    if (a.kind === 'couple') return `함께한 지 ${dayCount(a.date, today)}일`;
    if (a.kind === 'wedding') return `결혼한 지 ${dayCount(a.date, today)}일`;
  }
  return a.title;
}

/** 한 줄 카드 오른쪽: '1000일 D-13', 'D-33', 지난 한 번뿐인 날은 'D+3' */
export function headlineChip(a: DateInfo, today: string) {
  const next = upcomingDates(a, today, 1)[0];
  if (!next) return dday(a.date, today);
  const left = dday(next.date, today);
  return next.label === a.title ? left : `${next.label} ${left}`;
}

/** 종류를 골랐을 때 채워 둘 반복 */
export function defaultRules(
  kind: AnniversaryKind,
  date: string
): AnniversaryRule[] {
  switch (kind) {
    case 'couple':
      return [{ type: 'days', n: 100 }, { type: 'year' }];
    case 'wedding':
    case 'birthday':
      return [{ type: 'year' }];
    case 'meet':
      return [{ type: 'month', day: dayjs(date).date() }];
    default:
      return [];
  }
}

/** 날짜를 바꾸면 반복도 새 날짜를 따라가게 ('매달 16일' → '매달 20일') */
export function moveRules(
  rules: AnniversaryRule[],
  from: string,
  to: string
): AnniversaryRule[] {
  const choices = nthChoices(to);
  const follow = (nth: NthWeekday) =>
    choices.find((c) => c.week < 0 === nth.week < 0) ?? choices[0];
  return rules.map((rule) => {
    if (rule.type === 'year' && rule.nth) {
      return { ...rule, nth: follow(rule.nth) };
    }
    if (rule.type === 'month') {
      const wasLast = rule.day >= 31 && dayjs(from).date() !== 31;
      return {
        ...rule,
        day: wasLast ? 31 : dayjs(to).date(),
        ...(rule.nth ? { nth: follow(rule.nth) } : {}),
      };
    }
    if (rule.type === 'week' && rule.days.length === 1) {
      return { ...rule, days: [dayjs(to).day()] };
    }
    return rule;
  });
}

const isInt = (v: unknown, min: number, max: number): v is number =>
  Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

function parseNth(v: unknown): NthWeekday | undefined {
  const nth = v as Partial<NthWeekday> | null | undefined;
  if (!nth || !isInt(nth.day, 0, 6)) return undefined;
  return nth.week === -1 || isInt(nth.week, 1, 4)
    ? { week: nth.week as number, day: nth.day }
    : undefined;
}

/** 서버에서 온 반복. 이 앱이 모르는 것(더 새 버전이 넣은 것)은 뺀다 */
export function parseRules(value: unknown): AnniversaryRule[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((raw): AnniversaryRule[] => {
    const r = (raw ?? {}) as Record<string, unknown>;
    const nth = parseNth(r.nth);
    // 몇째 주인지 읽지 못하면 엉뚱한 날에 알리지 않게 통째로 뺀다
    if (r.nth && !nth) return [];
    const extra = nth ? { nth } : {};
    if (r.type === 'days' && isInt(r.n, 1, 10000)) {
      return [{ type: 'days', n: r.n }];
    }
    if (r.type === 'year') return [{ type: 'year', ...extra }];
    if (r.type === 'lunar') return [{ type: 'lunar' }];
    if (r.type === 'month' && isInt(r.day, 1, 31)) {
      return [{ type: 'month', day: r.day, ...extra }];
    }
    if (r.type === 'week' && isInt(r.every, 1, 52) && Array.isArray(r.days)) {
      const days = r.days.filter((d): d is number => isInt(d, 0, 6));
      return days.length > 0 ? [{ type: 'week', every: r.every, days }] : [];
    }
    return [];
  });
}

export function titleOf(kind: AnniversaryKind, title: string) {
  return title.trim() || ANNIVERSARY_META[kind].defaultTitle || '';
}
