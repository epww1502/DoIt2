/** 기념일 자랑 카드에 들어갈 말 (app/anniversary/share.tsx) */
import dayjs from 'dayjs';

import { allRecordPhotos } from '@/lib/bucket/reviews';
import type { BucketItem, RecordPhoto } from '@/lib/bucket/types';

import { dayCount, dayLabel, dday, upcomingDates } from './dates';
import { pastRecords } from './past';
import type { Anniversary } from './types';

/** 큰 숫자와 그 위아래 말 */
export type Big = {
  above: string;
  number: string;
  unit: string;
  below: string;
};

/**
 * 카드 가운데의 큰 숫자. 사귄 날·결혼은 지금까지 센 날, 나머지는 다음 날까지 D-day.
 * 지난 한 번뿐인 날이면 D+로
 */
export function bigNumber(
  a: Pick<Anniversary, 'kind' | 'title' | 'date' | 'rules'>,
  today: string
): Big {
  const start = dayjs(a.date).format('YYYY.M.D');
  if ((a.kind === 'couple' || a.kind === 'wedding') && a.date <= today) {
    const next = upcomingDates(a, today, 1)[0];
    return {
      above: a.kind === 'couple' ? '우리 함께한 지' : '우리 결혼한 지',
      number: String(dayCount(a.date, today)),
      unit: '일',
      below: !next
        ? `${start}부터`
        : next.date === today
          ? `${start}부터 · 오늘은 ${next.label}`
          : `${start}부터 · ${next.label} ${dday(next.date, today)}`,
    };
  }
  const next = upcomingDates(a, today, 1)[0];
  if (!next) {
    return {
      above: a.title,
      number: dday(a.date, today),
      unit: '',
      below: dayLabel(a.date, today),
    };
  }
  return {
    above: next.label,
    number: dday(next.date, today),
    unit: '',
    below: dayLabel(next.date, today),
  };
}

/** 표지에 흩어 놓는 사진 수 */
export const COVER_PHOTOS = 5;

/**
 * 표지 사진: 지난 기념일에 찍은 것을 먼저, 모자라면 가장 최근 기록 사진으로 채운다.
 * 같은 사진은 한 번만
 */
export function sharePhotos(
  a: Pick<Anniversary, 'kind' | 'title' | 'date' | 'rules'>,
  items: BucketItem[],
  today: string,
  count = COVER_PHOTOS
): RecordPhoto[] {
  const out: RecordPhoto[] = [];
  const seen = new Set<string>();
  const add = (p: RecordPhoto) => {
    const key = p.path || p.uri;
    if (!key || seen.has(key) || out.length >= count) return;
    seen.add(key);
    out.push(p);
  };
  for (const r of pastRecords(a, items, today)) r.photos.forEach(add);
  const latest = items
    .filter((it) => it.done?.date && it.done.date <= today)
    .sort((x, y) => (x.done!.date < y.done!.date ? 1 : -1));
  for (const it of latest) allRecordPhotos(it).forEach(add);
  return out;
}

/** 여정의 한 칸: 지난 기념일 하나(그날 한 것과 사진) 또는 맨 끝의 오늘·다음 날 */
export type JourneyStop = {
  date: string;
  label: string;
  /** 그날 한 것 (여러 개면 첫 번째) */
  title: string | null;
  photo: RecordPhoto | null;
  /** 맨 끝 칸: 오늘이 그날이면 'today', 아니면 다가오는 날 'next' */
  end?: 'today' | 'next';
};

/** 여정에 보일 지난 칸 수 (가까운 것부터) */
export const JOURNEY_STOPS = 4;

/**
 * 여정 카드: 기록이 있는 지난 기념일을 오래된 것부터, 끝에 오늘(그날이면) 또는 다음 날.
 * 기록이 있는 지난 기념일이 두 번 이상일 때만 의미가 있어서 그보다 적으면 빈 목록
 */
export function journeyStops(
  a: Pick<Anniversary, 'kind' | 'title' | 'date' | 'rules'>,
  items: BucketItem[],
  today: string
): JourneyStop[] {
  const byDate = new Map<string, JourneyStop>();
  for (const r of pastRecords(a, items, today)) {
    if (byDate.has(r.date)) continue;
    byDate.set(r.date, {
      date: r.date,
      label: r.label,
      title: r.item.title,
      photo: r.photos[0] ?? null,
    });
  }
  if (byDate.size < 2) return [];
  const past = [...byDate.values()]
    .sort((x, y) => (x.date < y.date ? -1 : 1))
    .slice(-JOURNEY_STOPS);
  const next = upcomingDates(a, today, 1)[0];
  if (!next) return past;
  return [
    ...past,
    {
      date: next.date,
      label: next.label,
      title: null,
      photo: null,
      end: next.date === today ? 'today' : 'next',
    },
  ];
}
