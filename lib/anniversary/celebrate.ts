/**
 * 그날 축하 화면: 어떤 날에 띄울지와 무슨 말을 할지. 계산만 해서 테스트할 수 있다.
 * 큰 날(100일 단위, N주년, 생일)에만, 하루에 한 기념일만 띄운다.
 */
import dayjs from 'dayjs';

import type { BucketItem } from '@/lib/bucket/types';

import { dayCount, rulesOn, todayLabel } from './dates';
import type { Anniversary } from './types';

/** 이 폰에서 오늘 축하 화면을 이미 띄웠는지 적어 두는 열쇠 (하루에 하나) */
export const celebrateKey = (today: string) => `anniv-celebrate:${today}`;

/** 오늘이 축하할 만한 큰 날인지. 정기 모임·달수·한 번뿐인 날은 뺀다 */
export function isBigDay(a: Anniversary, today: string) {
  if (a.kind === 'meet') return false;
  return rulesOn(a, today).some(
    ({ rule, index }) =>
      ((rule.type === 'year' || rule.type === 'lunar') && index >= 1) ||
      (rule.type === 'days' && index % 100 === 0)
  );
}

/** 오늘 띄울 하나. 맨 위에 둔 것 먼저 */
export function pickCelebration<T extends { item: Anniversary }>(
  placed: T[],
  today: string
): T | null {
  return (
    placed
      .filter((p) => isBigDay(p.item, today))
      .sort((x, y) => Number(y.item.pinned) - Number(x.item.pinned))[0] ?? null
  );
}

/** 오늘까지 해낸 것 (from이 있으면 그날부터) */
function doneCount(items: BucketItem[], today: string, from?: string) {
  return items.filter(
    (it) => it.done && it.done.date <= today && (!from || it.done.date >= from)
  ).length;
}

export type CelebrationText = {
  /** 크게: '2주년', '1000일', '지우 생일' */
  label: string;
  /** 그 밑 한 줄: '함께한 지 731일' */
  line: string;
  /** 마지막 문장. 해낸 것이 있으면 그 수를 굵게 쓸 수 있게 나눠 둔다 */
  note: { before: string; bold?: string; after?: string };
};

/** 종류마다 맞는 말. together: 함께 쓰는 공간인지 ('나만 보기'는 '같이'를 빼고) */
export function celebrationText(
  a: Anniversary,
  items: BucketItem[],
  today: string,
  together: boolean
): CelebrationText {
  const label = todayLabel(a, today) ?? a.title;
  const days = dayCount(a.date, today);
  const with_ = together ? '같이 ' : '';

  if (a.kind === 'birthday') {
    const yearAgo = dayjs(today).subtract(1, 'year').format('YYYY-MM-DD');
    const n = doneCount(items, today, yearAgo);
    return {
      label,
      line: '생일 축하해요!',
      note: n
        ? {
            before: `지난 1년 동안 ${with_}`,
            bold: `${n}개`,
            after: '를 해냈어요',
          }
        : { before: '오늘 하루, 특별하게 보내요' },
    };
  }

  const n = doneCount(items, today, a.date);
  const line =
    a.kind === 'couple'
      ? `함께한 지 ${days}일`
      : a.kind === 'wedding'
        ? `결혼한 지 ${days}일`
        : `${dayjs(a.date).format('YYYY년 M월 D일')}부터 ${days}일째`;
  return {
    label,
    line,
    note: n
      ? {
          before: `그동안 ${with_}버킷리스트 `,
          bold: `${n}개`,
          after: '를 해냈어요',
        }
      : {
          before: together
            ? '오늘 뭐 할지 같이 정해 봐요'
            : '오늘 뭐 할지 정해 봐요',
        },
  };
}
