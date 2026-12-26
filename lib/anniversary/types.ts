/** 기념일: 사귄 날·생일처럼 날짜를 세거나 해마다·달마다·주마다 챙기는 날 */
import type { GoalRemind } from '@/lib/bucket/types';

export const ANNIVERSARY_KINDS = [
  'couple',
  'wedding',
  'birthday',
  'trip',
  'meet',
  'custom',
] as const;
export type AnniversaryKind = (typeof ANNIVERSARY_KINDS)[number];

/** 달의 몇째 주 무슨 요일. week: 1~4, 마지막 주는 -1 (다섯째는 없는 달이 많아 쓰지 않는다). day: 0(일)~6(토) */
export type NthWeekday = { week: number; day: number };

/** 언제 돌아오는지. 여러 개를 같이 쓸 수 있다 (사귄 날: 100일마다 + 매년) */
export type AnniversaryRule =
  /** n일마다. 시작한 날이 1일째 (100일 = 시작한 날 + 99일) */
  | { type: 'days'; n: number }
  /** 해마다 시작한 날의 월·일에. nth가 있으면 그 달의 몇째 주 요일에 */
  | { type: 'year'; nth?: NthWeekday }
  /** 달마다 day일 (31: 짧은 달에는 마지막 날). nth가 있으면 몇째 주 요일에 */
  | { type: 'month'; day: number; nth?: NthWeekday }
  /** every주마다 days 요일에. 시작한 날이 든 주부터 센다 */
  | { type: 'week'; every: number; days: number[] }
  /** 해마다 시작한 날의 음력 월·일에 (생일). date는 그날을 양력으로 바꾼 실제 날 */
  | { type: 'lunar' };

export type Anniversary = {
  id: string;
  kind: AnniversaryKind;
  title: string;
  /** 시작한 날(사귄 날·결혼·생일)이나 그 날(여행), 첫 모임 날. YYYY-MM-DD */
  date: string;
  /** 비어 있으면 한 번뿐인 날 */
  rules: AnniversaryRule[];
  /** 알림 시점. 시각은 목표 날짜 알림과 같다 */
  remind: GoalRemind[];
  /** 목록 맨 위에 보이기 (공간마다 하나) */
  pinned: boolean;
  createdAt: string;
  /** 해마다 오는 날 (설날·어버이날). 앱이 만든 것이라 고치거나 지울 수 없다 */
  yearly?: boolean;
};

export type AnniversaryInput = Omit<Anniversary, 'id' | 'createdAt'>;

export const MAX_ANNIVERSARY_TITLE = 20;

type KindMeta = {
  label: string;
  /** 고르는 카드 아래 작은 글씨 */
  hint: string;
  dateLabel: string;
  /** 이름을 비워 두면 쓰는 이름. 없으면 이름을 꼭 적어야 한다 */
  defaultTitle?: string;
  placeholder: string;
};

export const ANNIVERSARY_META: Record<AnniversaryKind, KindMeta> = {
  couple: {
    label: '사귄 날',
    hint: '100일마다 · 매년',
    dateLabel: '사귀기 시작한 날',
    defaultTitle: '사귄 날',
    placeholder: '사귄 날',
  },
  wedding: {
    label: '결혼',
    hint: '매년',
    dateLabel: '결혼한 날',
    defaultTitle: '결혼기념일',
    placeholder: '결혼기념일',
  },
  birthday: {
    label: '생일',
    hint: '매년',
    dateLabel: '태어난 날',
    placeholder: '예: 지우 생일',
  },
  trip: {
    label: '여행',
    hint: 'D-day',
    dateLabel: '떠나는 날',
    placeholder: '예: 제주도 여행',
  },
  meet: {
    label: '정기 모임',
    hint: '매달 · 매주',
    dateLabel: '첫 모임 날',
    placeholder: '예: 독서 모임',
  },
  custom: {
    label: '직접 쓰기',
    hint: '마음대로',
    dateLabel: '날짜',
    placeholder: '예: 새 집으로 이사한 날',
  },
};

export const REMIND_LABEL: Record<GoalRemind, string> = {
  week: '7일 전',
  day: '전날',
  morning: '당일',
};
export const REMIND_ORDER: GoalRemind[] = ['week', 'day', 'morning'];
