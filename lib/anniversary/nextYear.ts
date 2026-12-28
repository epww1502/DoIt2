/**
 * '매년 하기'로 해 둔 것을 기념일에 해냈을 때, 다음 해 그날에도 넣을지 묻는 창.
 * 기록 화면은 저장하면 닫혀서, 창은 루트 레이아웃(NextYearHost)이 띄운다.
 */
import dayjs from 'dayjs';
import { create } from 'zustand';

import type { GoalRemind } from '@/lib/bucket/types';

import type { Occurrence } from './dates';
import type { AnniversaryKind } from './types';

export type NextYearAsk = {
  /** 다음 해 것으로 새로 담긴 항목 */
  itemId: string;
  anniversaryId: string;
  kind: AnniversaryKind;
  next: Occurrence;
  /** 이번에 쓰던 알림 시점을 그대로 */
  remind: GoalRemind[];
  /** 이번 것이 기념일 때문에 새로 담은 것이었는지 (기념일을 지울 때 같이 지울지 묻는다) */
  added: boolean;
};

export const useNextYearStore = create<{ ask: NextYearAsk | null }>(() => ({
  ask: null,
}));

/** 기록 화면이 닫히는 움직임이 끝난 뒤에 띄운다 (아이폰은 그 사이에 창을 못 띄운다) */
const AFTER_LEAVE_MS = 500;

export function askNextYear(ask: NextYearAsk) {
  setTimeout(() => useNextYearStore.setState({ ask }), AFTER_LEAVE_MS);
}

export const closeNextYear = () => useNextYearStore.setState({ ask: null });

const NOUN: Partial<Record<AnniversaryKind, string>> = {
  birthday: '생일',
  wedding: '결혼기념일',
};

/** '내년 생일'. 늦게 기록해서 다음 번이 올해면 '올해' */
export function nextYearName(
  kind: AnniversaryKind,
  date: string,
  today: string
) {
  const years = dayjs(date).year() - dayjs(today).year();
  const when = years === 0 ? '올해' : years === 1 ? '내년' : '다음';
  return `${when} ${NOUN[kind] ?? '기념일'}`;
}
