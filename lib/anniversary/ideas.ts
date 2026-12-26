/**
 * 기념일에 하기 좋은 것 ('1주년에 뭐 할까요?'): 기념일 종류에 맞춰 고른 것 + 그날 계절·행사에 맞는 추천.
 * 고르면 그날을 목표 날짜로 담는다 (app/anniversary/plan.tsx).
 */
import type { AiSuggestion } from '@/lib/bucket/aiDraft';
import { pickTemplates } from '@/lib/bucket/templates';
import type { BucketSetting, CategoryKey } from '@/lib/bucket/types';

import type { AnniversaryKind } from './types';

type Idea = [
  title: string,
  category: CategoryKey,
  setting: BucketSetting,
  todos: string[],
];

const LETTER: Idea = [
  '서로에게 손편지 쓰기',
  'event',
  'indoor',
  ['편지지 고르기', '몰래 쓰기', '그날 주고받기'],
];
const CAKE: Idea = [
  '기념일 케이크 직접 만들기',
  'cook',
  'indoor',
  ['도안 정하기', '재료 사기', '초 꽂고 사진 찍기'],
];
const PHOTO: Idea = [
  '기념 사진 찍기',
  'memory',
  'indoor',
  ['사진관 예약하기', '옷 맞춰 입기'],
];
const DINNER: Idea = [
  '분위기 좋은 곳에서 저녁 먹기',
  'food',
  'indoor',
  ['가고 싶은 곳 고르기', '예약하기'],
];

/** 종류마다 그날에 어울리는 것 (계절과 상관없이) */
const IDEAS: Record<AnniversaryKind, Idea[]> = {
  couple: [
    [
      '처음 만난 곳 다시 가 보기',
      'memory',
      'outdoor',
      ['그때 사진 찾아보기', '같은 자리에서 사진 찍기'],
    ],
    [
      '첫 데이트 코스 그대로 다시 하기',
      'memory',
      'outdoor',
      ['그날 간 곳 떠올리기', '같은 메뉴 먹기'],
    ],
    LETTER,
    CAKE,
    PHOTO,
    DINNER,
    [
      '우리만의 타임캡슐 묻기',
      'memory',
      'indoor',
      ['편지와 물건 넣기', '열어 볼 날 정하기'],
    ],
    ['커플링 맞추기', 'event', 'indoor', ['디자인 고르기', '각인 문구 정하기']],
  ],
  wedding: [
    [
      '결혼식장 다시 가 보기',
      'memory',
      'outdoor',
      ['그날 사진 챙기기', '같은 자리에서 사진 찍기'],
    ],
    [
      '웨딩 앨범 같이 넘겨 보기',
      'memory',
      'indoor',
      ['앨범 꺼내 두기', '좋아하는 장면 고르기'],
    ],
    [
      '신혼여행지 다시 가기',
      'trip',
      'outdoor',
      ['날짜 맞추기', '그때 간 곳 다시 가기'],
    ],
    [
      '웨딩 사진 다시 찍기',
      'memory',
      'indoor',
      ['사진관 예약하기', '그때 옷 꺼내 보기'],
    ],
    LETTER,
    CAKE,
    DINNER,
  ],
  birthday: [
    [
      '자정에 깜짝 생일 축하하기',
      'event',
      'indoor',
      ['케이크와 초 숨겨 두기', '12시 맞춰 불 끄기'],
    ],
    [
      '생일 케이크 직접 만들기',
      'cook',
      'indoor',
      ['도안 정하기', '재료 사기', '초 꽂기'],
    ],
    [
      '생일 미역국 끓여 주기',
      'cook',
      'indoor',
      ['재료 사기', '아침에 몰래 끓이기'],
    ],
    ['롤링페이퍼 만들기', 'event', 'indoor', ['종이 준비하기', '한 줄씩 받기']],
    [
      '생일 선물 같이 고르러 가기',
      'event',
      'outdoor',
      ['갖고 싶은 것 물어보기', '갈 곳 정하기'],
    ],
    ['생일 기념 사진 찍기', 'memory', 'indoor', ['사진관 예약하기']],
    DINNER,
  ],
  trip: [
    [
      '여행 브이로그 찍기',
      'memory',
      'outdoor',
      ['찍을 장면 정하기', '돌아와서 편집하기'],
    ],
    [
      '여행 사진으로 앨범 만들기',
      'memory',
      'indoor',
      ['사진 고르기', '앨범 주문하기'],
    ],
    [
      '여행지 맛집 미리 찾아 두기',
      'food',
      'outdoor',
      ['가고 싶은 곳 모으기', '예약할 곳 예약하기'],
    ],
    [
      '여행 엽서 서로에게 보내기',
      'memory',
      'outdoor',
      ['엽서 고르기', '우체국 찾기'],
    ],
  ],
  meet: [
    [
      '모임 기념 단체 사진 찍기',
      'memory',
      'indoor',
      ['사진관이나 장소 정하기', '옷 색 맞추기'],
    ],
    [
      '모임 1주년 파티 열기',
      'event',
      'indoor',
      ['장소 정하기', '케이크 준비하기'],
    ],
    [
      '다 같이 원데이 클래스 듣기',
      'hobby',
      'indoor',
      ['클래스 고르기', '인원 맞춰 예약하기'],
    ],
    [
      '다 같이 맛집 원정 가기',
      'food',
      'outdoor',
      ['갈 곳 투표하기', '예약하기'],
    ],
  ],
  custom: [LETTER, CAKE, PHOTO, DINNER],
};

/** 해마다 오는 날(yearly.ts)마다 어울리는 것. '기념일 케이크'처럼 엉뚱한 것이 나오지 않게 */
const YEARLY_IDEAS: Record<string, Idea[]> = {
  'yearly:seollal': [
    ['가족과 만두 빚기', 'cook', 'indoor', ['속 재료 사기', '같이 빚기']],
    ['윷놀이 한판 하기', 'hobby', 'indoor', ['윷 챙기기', '벌칙 정하기']],
    [
      '한복 입고 사진 찍기',
      'memory',
      'outdoor',
      ['한복 빌리기', '장소 정하기'],
    ],
  ],
  'yearly:valentine': [
    ['초콜릿 직접 만들기', 'cook', 'indoor', ['재료 사기', '포장하기']],
    LETTER,
    DINNER,
  ],
  'yearly:whiteday': [
    [
      '사탕 꾸러미 만들어 주기',
      'event',
      'indoor',
      ['좋아하는 사탕 고르기', '포장하기'],
    ],
    LETTER,
    DINNER,
  ],
  'yearly:children': [
    [
      '놀이공원 가기',
      'activity',
      'outdoor',
      ['표 예매하기', '타고 싶은 것 정하기'],
    ],
    [
      '돗자리 펴고 소풍 가기',
      'activity',
      'outdoor',
      ['도시락 싸기', '장소 정하기'],
    ],
    [
      '어릴 때 하던 놀이 다시 하기',
      'hobby',
      'indoor',
      ['놀이 고르기', '준비물 챙기기'],
    ],
  ],
  'yearly:parents': [
    [
      '부모님께 손편지 쓰기',
      'event',
      'indoor',
      ['편지지 고르기', '카네이션 준비하기'],
    ],
    [
      '부모님과 식사하기',
      'food',
      'indoor',
      ['좋아하시는 곳 고르기', '예약하기'],
    ],
    [
      '부모님과 사진 찍기',
      'memory',
      'indoor',
      ['사진관 예약하기', '옷 맞춰 입기'],
    ],
  ],
  'yearly:chuseok': [
    ['송편 빚기', 'cook', 'indoor', ['재료 사기', '같이 빚기']],
    [
      '보름달 보며 소원 빌기',
      'memory',
      'outdoor',
      ['달 뜨는 시각 보기', '볼 곳 정하기'],
    ],
    ['가족사진 찍기', 'memory', 'indoor', ['옷 맞춰 입기', '삼각대 챙기기']],
  ],
  'yearly:pepero': [
    ['빼빼로 직접 만들기', 'cook', 'indoor', ['재료 사기', '포장하기']],
    LETTER,
    DINNER,
  ],
  'yearly:christmas': [
    [
      '트리 같이 꾸미기',
      'event',
      'indoor',
      ['장식 고르기', '불 켜고 사진 찍기'],
    ],
    [
      '크리스마스 케이크 만들기',
      'cook',
      'indoor',
      ['도안 정하기', '재료 사기'],
    ],
    ['선물 교환하기', 'event', 'indoor', ['금액 정하기', '몰래 포장하기']],
  ],
};

/** 계절·행사 추천을 고를 때 넣는 말 (templates.ts가 알아듣는 말) */
const REQUEST: Record<AnniversaryKind, string> = {
  couple: '특별한 데이트',
  wedding: '특별한 데이트',
  birthday: '특별한 날 파티',
  trip: '여행',
  meet: '친구들이랑 같이',
  custom: '특별한 날',
};

const sameText = (s: string) => s.replace(/\s+/g, '').toLowerCase();

function toSuggestion([title, category, setting, todos]: Idea): AiSuggestion {
  const kind =
    category === 'food' ||
    category === 'cafe' ||
    category === 'trip' ||
    category === 'activity' ||
    category === 'culture'
      ? 'place'
      : 'activity';
  return {
    title,
    kind,
    category,
    setting,
    placeQuery: '',
    location: '',
    todos,
  };
}

function shuffle<T>(list: T[], random: () => number) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export type IdeaOptions = {
  kind: AnniversaryKind;
  /** 기념일 id. 해마다 오는 날이면 그날에 맞춘 것을 쓴다 */
  id?: string;
  /** 그날 (YYYY-MM-DD). 그날의 계절·행사로 추천을 고른다 */
  day: string;
  /** 이미 담은 것의 이름: 다시 권하지 않는다 */
  existing: string[];
  together: boolean;
  count?: number;
  random?: () => number;
};

/**
 * 그날 하기 좋은 것 count개. 종류에 맞춘 것을 먼저(3개까지), 나머지는 그날 계절·행사 추천.
 * 이미 담은 것은 빼고, 같은 이름은 한 번만
 */
export function anniversaryIdeas({
  kind,
  id,
  day,
  existing,
  together,
  count = 5,
  random = Math.random,
}: IdeaOptions): AiSuggestion[] {
  const taken = new Set(existing.map(sameText));
  const out: AiSuggestion[] = [];
  const add = (s: AiSuggestion) => {
    if (out.length >= count || taken.has(sameText(s.title))) return;
    taken.add(sameText(s.title));
    out.push(s);
  };
  const own = Math.min(3, count);
  const ideas = (id && YEARLY_IDEAS[id]) || IDEAS[kind];
  for (const idea of shuffle(ideas, random).slice(0, own)) {
    add(toSuggestion(idea));
  }
  const [y, m, d] = day.split('-').map(Number);
  const seasonal = pickTemplates({
    existing: [...taken],
    requests: [REQUEST[kind]],
    together,
    now: new Date(y, m - 1, d, 12),
    count: count + 2,
    random,
  }).items;
  for (const s of seasonal) add(s);
  // 계절 추천이 모자라면 종류에 맞춘 것으로 채운다
  for (const idea of shuffle(ideas, random)) add(toSuggestion(idea));
  return out;
}
