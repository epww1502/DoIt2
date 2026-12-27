/**
 * 처음 켰을 때 묻는 것들 (app/welcome.tsx).
 * '공간'이라는 말을 몰라도 되게, 누구와 쓸지만 묻고 이름·아이콘은 여기 정해 둔 값으로 만든다.
 */
import { type AiDraft, draftToInput } from '@/lib/bucket/aiDraft';
import type { BucketInput } from '@/lib/bucket/types';

export type WhoKey = 'couple' | 'friends' | 'family' | 'solo';

export type WhoOption = {
  key: WhoKey;
  label: string;
  /** 고르는 칸의 그림 (constants/spaceIcon.ts의 선 아이콘으로 보인다) */
  emoji: string;
  detail: string;
  /** 만들어 줄 공간의 이름과 아이콘 (혼자 쓰면 나만 보는 개인 공간) */
  spaceName: string;
  spaceEmoji: string;
};

/** 혼자 쓰는 사람에게 만들어 주는 개인 공간 (서버에 저장되고 나만 본다) */
export const MY_SPACE = { name: '나의 공간', emoji: '🙋' };

export const WHO_OPTIONS: WhoOption[] = [
  {
    key: 'couple',
    label: '연인과',
    emoji: '💕',
    detail: '둘이 가고 싶은 곳을 같이 모아요',
    spaceName: '우리 둘',
    spaceEmoji: '💕',
  },
  {
    key: 'friends',
    label: '친구와',
    emoji: '🧑‍🤝‍🧑',
    detail: '모임에서 하고 싶은 걸 같이 정해요',
    spaceName: '우리 친구들',
    spaceEmoji: '🧑‍🤝‍🧑',
  },
  {
    key: 'family',
    label: '가족과',
    emoji: '👨‍👩‍👧',
    detail: '가족 나들이와 여행을 같이 계획해요',
    spaceName: '우리 가족',
    spaceEmoji: '👨‍👩‍👧',
  },
  {
    key: 'solo',
    label: '혼자',
    emoji: '🙋',
    detail: '나만 볼 수 있고, 서버에 안전하게 저장돼요',
    spaceName: MY_SPACE.name,
    spaceEmoji: MY_SPACE.emoji,
  },
];

const place = (
  title: string,
  category: AiDraft['category'],
  setting: AiDraft['setting']
): AiDraft => ({ title, kind: 'place', category, setting });
const activity = (
  title: string,
  category: AiDraft['category'],
  setting: AiDraft['setting']
): AiDraft => ({ title, kind: 'activity', category, setting });

/** 처음에 눌러서 담을 수 있는 예시 (누구와 쓰는지에 따라) */
export const STARTERS: Record<WhoKey, AiDraft[]> = {
  couple: [
    place('분위기 좋은 맛집 가기', 'food', 'indoor'),
    place('바다 보러 가기', 'trip', 'outdoor'),
    place('전시회 보러 가기', 'culture', 'indoor'),
    place('놀이공원 가기', 'activity', 'outdoor'),
    activity('같이 요리하기', 'cook', 'indoor'),
    activity('커플 사진 찍기', 'memory', 'indoor'),
    place('한강 피크닉', 'trip', 'outdoor'),
    activity('원데이 클래스 듣기', 'hobby', 'indoor'),
  ],
  friends: [
    place('맛집 탐방', 'food', 'indoor'),
    place('당일치기 여행', 'trip', 'outdoor'),
    place('방탈출 하기', 'activity', 'indoor'),
    place('캠핑 가기', 'trip', 'outdoor'),
    place('보드게임 카페 가기', 'activity', 'indoor'),
    activity('우정 사진 찍기', 'memory', 'indoor'),
    activity('홈파티 하기', 'event', 'indoor'),
    place('페스티벌 가기', 'culture', 'outdoor'),
  ],
  family: [
    place('가족 여행 가기', 'trip', 'outdoor'),
    place('놀이공원 가기', 'activity', 'outdoor'),
    place('동물원 가기', 'activity', 'outdoor'),
    activity('가족사진 찍기', 'memory', 'indoor'),
    place('캠핑 가기', 'trip', 'outdoor'),
    activity('같이 요리하기', 'cook', 'indoor'),
    place('맛있는 외식 하기', 'food', 'indoor'),
    place('박물관 가기', 'culture', 'indoor'),
  ],
  solo: [
    place('혼자 여행 가기', 'trip', 'outdoor'),
    place('가고 싶던 맛집 가기', 'food', 'indoor'),
    activity('새 운동 시작하기', 'exercise', 'indoor'),
    place('전시회 보러 가기', 'culture', 'indoor'),
    activity('원데이 클래스 듣기', 'hobby', 'indoor'),
    place('가보고 싶던 카페 가기', 'cafe', 'indoor'),
    activity('등산 가기', 'exercise', 'outdoor'),
    activity('책 한 권 끝까지 읽기', 'hobby', 'indoor'),
  ],
};

/** 초대받아 들어온 사람에게 보여주는 예시 (누구와 쓰는 곳인지 몰라서 두루 맞는 것으로) */
export const JOINED_STARTERS: AiDraft[] = [
  place('가보고 싶던 맛집 가기', 'food', 'indoor'),
  place('당일치기 여행', 'trip', 'outdoor'),
  place('전시회 보러 가기', 'culture', 'indoor'),
  place('놀이공원 가기', 'activity', 'outdoor'),
  activity('같이 요리하기', 'cook', 'indoor'),
  activity('같이 사진 찍기', 'memory', 'indoor'),
  place('분위기 좋은 카페 가기', 'cafe', 'indoor'),
  place('캠핑 가기', 'trip', 'outdoor'),
];

/** 직접 쓰는 이름의 길이 (항목 이름과 같다) */
export const STARTER_TITLE_MAX = 40;
/** '직접 해보기'에서 넣을 수 있는 할 것 수 (더 넣고 싶으면 담은 뒤 항목에서) */
export const GUIDED_TODO_MAX = 3;

/** '직접 해보기'로 만든 것 (components/bucket/GuidedAdd.tsx) */
export type GuidedItem = AiDraft & { todos: string[] };

/** 시작 화면에서 고르거나 직접 만든 것을 addItems에 넣을 모양으로 */
export function starterToInput(
  starter: AiDraft | GuidedItem,
  newId: () => string
): BucketInput {
  const todos = 'todos' in starter ? starter.todos : [];
  return {
    ...draftToInput({
      title: starter.title,
      kind: starter.kind,
      category: starter.category,
      setting: starter.setting,
    }),
    ...(todos.length > 0
      ? { todos: todos.map((text) => ({ id: newId(), text, done: false })) }
      : {}),
  };
}

/**
 * 복사해 둔 글에서 초대 코드를 찾는다. 못 찾으면 빈 글자.
 * - 초대 글·초대 페이지가 복사해 주는 "초대 코드: ABC123"
 * - 초대 링크의 c=ABC123
 * - 코드만 복사한 경우 (영문·숫자 6자리)
 * 아무 글에서나 6자리를 뽑으면 엉뚱한 코드가 들어가서, 이 세 모양만 본다.
 */
export function inviteCodeFromText(text: string | null | undefined) {
  const raw = (text ?? '').trim();
  if (!raw) return '';
  const labeled = /초대\s*코드\s*[:：]?\s*([A-Za-z0-9]{6})(?![A-Za-z0-9])/.exec(
    raw
  );
  if (labeled) return labeled[1].toUpperCase();
  const linked = /[?&]c=([A-Za-z0-9]{6})(?![A-Za-z0-9])/.exec(raw);
  if (linked) return linked[1].toUpperCase();
  return /^[A-Za-z0-9]{6}$/.test(raw) ? raw.toUpperCase() : '';
}

/**
 * 처음 켠 사람인지: 시작 화면을 본 적 없고, 공간도 담은 것도 없을 때.
 * 업데이트 전부터 쓰던 사람은 본 적 없다고 나오지만, 공간이나 담은 것이 있으니 걸리지 않는다.
 */
export function needsWelcome(state: {
  welcomed: boolean;
  /** 로그인·공간 확인이 끝났는지 (끝나기 전에는 공간이 없는 것처럼 보인다) */
  settled: boolean;
  spaceCount: number;
  itemCount: number;
}) {
  return (
    !state.welcomed &&
    state.settled &&
    state.spaceCount === 0 &&
    state.itemCount === 0
  );
}

/** 0.3.0에 들어갔지만 거의 쓰이지 않는 기능을 하나씩 알리는 안내 (앱에서만) */
export type FeatureTip = 'widget' | 'share' | 'shortcut' | 'calendar';
export const FEATURE_TIPS: FeatureTip[] = [
  'widget',
  'share',
  'shortcut',
  'calendar',
];
/** 기능 안내 하나를 닫은 뒤 다음 것까지 쉬는 날 */
export const FEATURE_TIP_GAP_DAYS = 3;

export type HomeTip = 'weekend' | 'pick' | 'record' | FeatureTip | null;

/**
 * 다음에 보여줄 기능 안내. 지금 떠 있는 것이 있으면 닫을 때까지 그것,
 * 아니면 마지막으로 띄운 날에서 FEATURE_TIP_GAP_DAYS가 지난 뒤 아직 안 닫은 것 중 처음 것.
 * 캘린더는 날짜를 정한 항목이 있을 때만.
 */
export function nextFeatureTip(state: {
  seen: string[];
  /** 마지막으로 띄운 안내와 그날 (YYYY-MM-DD) */
  last: { tip: FeatureTip; day: string } | null;
  today: string;
  hasGoal: boolean;
}): FeatureTip | null {
  const { seen, last, today, hasGoal } = state;
  if (last && !seen.includes(last.tip)) return last.tip;
  if (last) {
    const gap =
      (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${last.day}T00:00:00Z`)) /
      86_400_000;
    if (gap < FEATURE_TIP_GAP_DAYS) return null;
  }
  return (
    FEATURE_TIPS.find(
      (t) => !seen.includes(t) && (t !== 'calendar' || hasGoal)
    ) ?? null
  );
}

/**
 * 버킷리스트 위에 보여줄 안내 하나 (쓰는 순서대로: 담기 → 뽑기 → 기록).
 * - weekend: 주말 추천 알림을 켜 두었는데 권한을 물어본 적이 없을 때 (공간이 없으면 물을 기회가 없다).
 *   전부터 쓰던 사람에게도 보여준다
 * - pick: 할 것이 3개 넘게 쌓였는데 '오늘 뭐 하지'를 뽑아 본 적이 없을 때
 * - record: 담아 둔 것은 있는데 기록을 한 번도 남기지 않았을 때
 * - 그다음 기능 안내 (위젯, 공유로 담기, 아이콘 꾹 누르기, 캘린더): 앱에서, 담아 둔 것이 있을 때. 전부터 쓰던 사람에게도
 * 한 번에 하나만 보여준다. 닫으면 다시 나오지 않는다.
 */
export function homeTip(state: {
  /** 새 시작 화면을 거친 사람인지 (전부터 쓰던 사람에게는 안내하지 않는다) */
  guided: boolean;
  /** 아직 안 한 것 수 */
  todoCount: number;
  /** 기록을 남긴 것 수 */
  doneCount: number;
  pickTried: boolean;
  pickTipDismissed: boolean;
  recordTipDismissed: boolean;
  /** 주말 추천 알림 권한을 물어볼 수 있는지 (useWeekendAsk) */
  weekendAsk: boolean;
  /** 앞의 안내가 없을 때 보여줄 기능 안내 (nextFeatureTip, 웹이면 null) */
  featureTip?: FeatureTip | null;
}): HomeTip {
  if (state.weekendAsk && state.todoCount >= 1) return 'weekend';
  if (state.guided) {
    if (state.todoCount >= 3 && !state.pickTried && !state.pickTipDismissed) {
      return 'pick';
    }
    if (
      state.todoCount >= 1 &&
      state.doneCount === 0 &&
      !state.recordTipDismissed
    ) {
      return 'record';
    }
  }
  return state.todoCount >= 1 ? (state.featureTip ?? null) : null;
}
