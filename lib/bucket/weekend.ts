/**
 * 이번 주말 같이 고르기: 언제 묻는지, 무엇을 후보로 내놓는지, 겹친 것이 무엇인지.
 * 계산만 해서 테스트할 수 있다. 서버와 주고받는 일은 hooks/useWeekend.ts
 */
import dayjs from 'dayjs';

import { DATE_FORMAT } from '@/lib/date';
import type { DayWeather } from '@/lib/forecast';

import { goalEnd } from './calendarEvent';
import { wishAge } from './oldWish';
import { getCategory, isResting, settingTag, type BucketItem } from './types';

/** 한 번에 내놓는 후보 수 */
export const WEEKEND_COUNT = 3;
/** 고를 것이 이만큼은 있어야 묻는다 */
export const WEEKEND_MIN = 2;
/** 비·눈 올 확률이 이보다 낮아야 '맑아요'라고 한다 (%) */
const CLEAR_RAIN = 30;
/** 이만큼 지나면 담은 지 오래됐다고 알려 준다 */
const OLD_DAYS = 30;

export type Weekend = {
  /** 그 주말의 토요일과 일요일 (YYYY-MM-DD) */
  saturday: string;
  sunday: string;
  /** 지금 묻는 때인지 (목요일~일요일) */
  open: boolean;
  /** 아직 고를 수 있는 날 (일요일이면 일요일만) */
  days: string[];
};

/** 오늘(YYYY-MM-DD)이 들어 있는, 또는 다가오는 주말 */
export function weekendOf(today: string): Weekend {
  const day = dayjs(today);
  const dow = day.day();
  // 일요일은 새 주가 아니라 어제 시작한 주말이다
  const saturday = day.add(dow === 0 ? -1 : 6 - dow, 'day');
  const sat = saturday.format(DATE_FORMAT);
  const sun = saturday.add(1, 'day').format(DATE_FORMAT);
  return {
    saturday: sat,
    sunday: sun,
    open: dow === 0 || dow >= 4,
    days: [sat, sun].filter((d) => d >= today),
  };
}

const nextDay = (day: string) => dayjs(day).add(1, 'day').format(DATE_FORMAT);

/** 그 주말에 하기로 한 것인지 (이미 다녀온 것도) */
export function plannedOn(item: BucketItem, saturday: string) {
  const sunday = nextDay(saturday);
  if (item.done) {
    return item.done.date >= saturday && item.done.date <= sunday;
  }
  return (
    !!item.goal && item.goal.date <= sunday && goalEnd(item.goal) >= saturday
  );
}

/** 그 주말에 이미 하기로 한 것이 있으면 묻지 않는다 */
export const hasWeekendPlan = (items: BucketItem[], saturday: string) =>
  items.some((it) => plannedOn(it, saturday));

/** 후보가 될 수 있는 것: 아직 안 했고, 쉬는 중이 아니고, 다른 날로 정해 두지 않은 것 */
export function weekendPool(items: BucketItem[], saturday: string) {
  return items.filter(
    (it) =>
      !it.done &&
      !isResting(it, saturday) &&
      !(it.goal && goalEnd(it.goal) >= saturday)
  );
}

/** 글자로 정해지는 숫자 (같은 주말에는 같은 순서로 섞이게) */
function hash(text: string) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
}

/**
 * 후보 고르기: 하고 싶다고 한 사람이 많은 것, 담은 지 오래된 것, 아무거나 하나씩 돌아가며.
 * 되도록 카테고리가 겹치지 않게 한다. 같은 주말이면 누가 골라도 같은 것이 나온다
 */
export function pickCandidates(
  items: BucketItem[],
  {
    saturday,
    wants = () => 0,
    exclude = [],
    count = WEEKEND_COUNT,
  }: {
    saturday: string;
    /** 하고 싶다고 한 사람 수 */
    wants?: (itemId: string) => number;
    /** 이미 나온 것 */
    exclude?: string[];
    count?: number;
  }
): BucketItem[] {
  const seen = new Set(exclude);
  const rest = weekendPool(items, saturday)
    .filter((it) => !seen.has(it.id))
    .sort(
      (a, b) =>
        hash(`${saturday}:${a.id}`) - hash(`${saturday}:${b.id}`) ||
        a.id.localeCompare(b.id)
    );
  const orders: ((a: BucketItem, b: BucketItem) => number)[] = [
    (a, b) => wants(b.id) - wants(a.id),
    (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt),
    () => 0,
  ];
  const picked: BucketItem[] = [];
  while (picked.length < count && rest.length > 0) {
    const used = new Set(picked.map((it) => it.category));
    const fresh = rest.filter((it) => !used.has(it.category));
    // sort는 같은 값의 순서를 지키므로, 비기면 위에서 섞은 순서대로 나온다
    const [next] = (fresh.length > 0 ? fresh : [...rest]).sort(
      orders[picked.length % orders.length]
    );
    picked.push(next);
    rest.splice(rest.indexOf(next), 1);
  }
  return picked;
}

const MONTHS = [
  '한',
  '두',
  '세',
  '네',
  '다섯',
  '여섯',
  '일곱',
  '여덟',
  '아홉',
  '열',
  '열한',
];

/** '담은 지 두 달 됐어요' */
export function monthsLabel(days: number) {
  if (days >= 365) return `담은 지 ${Math.floor(days / 365)}년 넘었어요`;
  const months = Math.min(Math.floor(days / 30), MONTHS.length);
  return `담은 지 ${MONTHS[Math.max(months, 1) - 1]} 달 됐어요`;
}

export type WeekendReason = {
  kind: 'mine' | 'want' | 'weather' | 'old';
  text: string;
};

const isWet = (w: DayWeather) => (w.rain ?? 0) >= 60;

/** 왜 후보인지 한마디. 특별히 할 말이 없으면 null */
export function weekendReason(
  item: BucketItem,
  ctx: {
    today: string;
    /** 하고 싶다고 한 사람 수와 공간 인원 */
    wantCount: number;
    memberCount: number;
    /** 직접 넣은 사람 이름 (나는 '내가') */
    addedBy?: string | null;
    /** 그 장소의 주말 날씨 */
    weather?: DayWeather[] | null;
  }
): WeekendReason | null {
  if (ctx.addedBy) return { kind: 'mine', text: `${ctx.addedBy} 넣었어요` };
  if (ctx.memberCount >= 2 && ctx.wantCount >= ctx.memberCount) {
    return {
      kind: 'want',
      text:
        ctx.memberCount === 2
          ? '둘 다 하고 싶어 했어요'
          : '모두 하고 싶어 했어요',
    };
  }
  const weather = ctx.weather ?? [];
  if (item.setting === 'outdoor') {
    const clear = weather.filter(
      (w) => w.clear && (w.rain === null || w.rain < CLEAR_RAIN)
    );
    if (clear.length > 0) {
      return {
        kind: 'weather',
        text:
          clear.length > 1
            ? '주말 내내 맑아요'
            : `${dayName(clear[0].date)} 맑아요`,
      };
    }
  } else if (weather.length > 0 && weather.every(isWet)) {
    return { kind: 'weather', text: '비가 와도 괜찮아요' };
  }
  if (ctx.memberCount >= 2 && ctx.wantCount >= 2) {
    return { kind: 'want', text: `${ctx.wantCount}명이 하고 싶어 했어요` };
  }
  const age = wishAge(item, ctx.today);
  return age >= OLD_DAYS ? { kind: 'old', text: monthsLabel(age) } : null;
}

/** '토요일' */
export const dayName = (day: string) => dayjs(day).format('dddd');

/** '여행 · 야외 · 가평' */
export function weekendMeta(item: BucketItem) {
  return [
    getCategory(item.category).label,
    settingTag(item.setting),
    item.location,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** 받침에 맞춰 이름 뒤에 붙인다. 한글로 끝나지 않으면 받침이 없는 것으로 본다 */
export function withParticle(name: string, batchim: string, none: string) {
  const code = name.charCodeAt(name.length - 1) - 0xac00;
  const has = code >= 0 && code <= 11171 && code % 28 > 0;
  return `${name}${has ? batchim : none}`;
}

/** 서버가 주는 그 주말의 상태 (weekend_state) */
export type WeekendState = {
  /** 겹친 게 없어서 다시 고르면 하나씩 늘어난다 */
  round: number;
  resting: boolean;
  /** 지난 차례 것까지 모두 */
  candidates: { itemId: string; round: number; addedBy: string | null }[];
  /** 이번 차례에 고른 사람 */
  pickers: string[];
  /** 누가 무엇을 골랐는지. 내가 고르기 전에는 비어 있다 */
  picks: { itemId: string; userId: string }[];
};

/** 이번 차례 후보 */
export const currentCandidates = (state: WeekendState) =>
  state.candidates.filter((c) => c.round === state.round);

export type WeekendMatch = { itemId: string; userIds: string[] };

/** 둘 이상이 고른 것, 많이 고른 순 (같으면 후보 순서) */
export function weekendMatches(state: WeekendState): WeekendMatch[] {
  return currentCandidates(state)
    .map((c) => ({
      itemId: c.itemId,
      userIds: state.picks
        .filter((p) => p.itemId === c.itemId)
        .map((p) => p.userId),
    }))
    .filter((m) => m.userIds.length >= 2)
    .sort((a, b) => b.userIds.length - a.userIds.length);
}

/** 겹친 것이 몇 명인지: '둘 다', '모두', '3명이' */
export function matchTitle(count: number, memberCount: number) {
  if (count >= memberCount) {
    return memberCount === 2 ? '둘 다 골랐어요!' : '모두 골랐어요!';
  }
  return `${count}명이 골랐어요!`;
}
