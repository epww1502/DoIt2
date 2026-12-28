/**
 * 해마다 오는 특별한 날 (설날·어버이날·발렌타인데이처럼).
 * 저장하지 않고 그때그때 계산한다. 설날·추석은 음력이라 해마다 양력 날짜가 다르다
 * (korean-lunar-calendar, 한국천문연구원 자료 기준 2050년까지).
 * 다가오는 일정과 날짜 고르는 달력에 보이고, 일주일 전에 한 번 알린다. 설정의 specialDays로 모두 끈다.
 */
import dayjs from 'dayjs';
import KoreanLunarCalendar from 'korean-lunar-calendar';

import type { AiSuggestion } from '@/lib/bucket/aiDraft';
import {
  CATEGORIES_BY_KIND,
  type BucketKind,
  type BucketSetting,
  type CategoryKey,
} from '@/lib/bucket/types';
import { DATE_FORMAT } from '@/lib/date';

type Idea = [
  title: string,
  category: CategoryKey,
  setting: BucketSetting,
  todos: string[],
];

type SpecialDay = {
  key: string;
  title: string;
  month: number;
  /** 해마다 다르면 FIRST_YEAR부터의 날짜 표 */
  day: number | readonly number[];
  /** month·day가 음력 */
  lunar?: boolean;
  /** 일주일 전 알림을 걸지 않는다 (가볍게 먹고 즐기는 날까지 알리면 너무 잦다) */
  quiet?: boolean;
  ideas: Idea[];
};

/** 아래 표가 시작하는 해 (2050년까지) */
const FIRST_YEAR = 2026;
/**
 * 초복(7월 며칠): 하지부터 세 번째 경일. 동지(12월 며칠): 해가 황경 270도에 오는 날.
 * 천문 계산으로 만들었고, 한국천문연구원 달력자료가 나온 해(2028년까지)와 같다
 */
// prettier-ignore
const CHOBOK = [15, 20, 14, 19, 14, 19, 13, 18, 13, 18, 12, 17, 12, 17, 11, 16, 11, 16, 20, 15, 20, 15, 19, 14, 19];
// prettier-ignore
const DONGJI = [22, 22, 21, 21, 22, 22, 21, 21, 22, 22, 21, 21, 22, 22, 21, 21, 22, 22, 21, 21, 22, 22, 21, 21, 22];

export const SPECIAL_DAYS: SpecialDay[] = [
  {
    key: 'newyear',
    title: '새해 첫날',
    month: 1,
    day: 1,
    // 앱을 열면 새해 안내(SEASON_NOTICES)가 따로 뜬다
    quiet: true,
    ideas: [
      ['떡국 끓여 먹기', 'cook', 'indoor', ['떡국떡 사기', '고명 준비하기']],
      [
        '첫 해돋이 보러 가기',
        'trip',
        'outdoor',
        ['장소 정하기', '해 뜨는 시각 보기'],
      ],
      [
        '올해 하고 싶은 것 10개 적기',
        'memory',
        'indoor',
        ['각자 적기', '같이 고르기'],
      ],
      [
        '새해 편지 써서 연말에 열기',
        'memory',
        'indoor',
        ['편지 쓰기', '열어 볼 날 정하기'],
      ],
    ],
  },
  {
    key: 'seollal',
    title: '설날',
    month: 1,
    day: 1,
    lunar: true,
    ideas: [
      ['떡국 끓여 먹기', 'cook', 'indoor', ['떡국떡 사기', '고명 준비하기']],
      ['가족과 만두 빚기', 'cook', 'indoor', ['속 재료 사기', '같이 빚기']],
      ['윷놀이 한판 하기', 'hobby', 'indoor', ['윷 챙기기', '벌칙 정하기']],
      [
        '한복 입고 사진 찍기',
        'memory',
        'outdoor',
        ['한복 빌리기', '장소 정하기'],
      ],
    ],
  },
  {
    key: 'daeboreum',
    title: '정월대보름',
    month: 1,
    day: 15,
    lunar: true,
    ideas: [
      ['오곡밥과 나물 해 먹기', 'cook', 'indoor', ['잡곡 사기', '나물 고르기']],
      [
        '부럼 깨며 소원 말하기',
        'event',
        'indoor',
        ['땅콩·호두 사기', '소원 하나씩 정하기'],
      ],
      [
        '보름달 보러 산책하기',
        'memory',
        'outdoor',
        ['달 뜨는 시각 보기', '잘 보이는 곳 정하기'],
      ],
      [
        '달집태우기 축제 가기',
        'activity',
        'outdoor',
        ['열리는 곳 찾기', '따뜻하게 입기'],
      ],
    ],
  },
  {
    key: 'valentine',
    title: '발렌타인데이',
    month: 2,
    day: 14,
    ideas: [
      ['초콜릿 직접 만들기', 'cook', 'indoor', ['재료 사기', '포장하기']],
      [
        '고마운 사람에게 초콜릿 나누기',
        'event',
        'indoor',
        ['줄 사람 적기', '짧은 쪽지 쓰기'],
      ],
      [
        '초콜릿 디저트 맛집 가기',
        'cafe',
        'indoor',
        ['가고 싶은 곳 고르기', '예약하기'],
      ],
      ['손편지 써서 주기', 'event', 'indoor', ['편지지 고르기', '몰래 쓰기']],
    ],
  },
  {
    key: 'samgyeopsal',
    title: '삼겹살데이',
    month: 3,
    day: 3,
    quiet: true,
    ideas: [
      [
        '집에서 삼겹살 파티 하기',
        'cook',
        'indoor',
        ['고기와 쌈 채소 사기', '불판 꺼내기'],
      ],
      [
        '삼겹살 맛집 가기',
        'food',
        'indoor',
        ['가고 싶은 곳 고르기', '예약하기'],
      ],
      [
        '야외에서 고기 구워 먹기',
        'activity',
        'outdoor',
        ['구워도 되는 곳 찾기', '고기와 숯 준비하기'],
      ],
      [
        '나만의 쌈 조합 대결하기',
        'event',
        'indoor',
        ['쌈 재료 고르기', '서로 점수 매기기'],
      ],
    ],
  },
  {
    key: 'whiteday',
    title: '화이트데이',
    month: 3,
    day: 14,
    ideas: [
      [
        '사탕 꾸러미 만들어 주기',
        'event',
        'indoor',
        ['좋아하는 사탕 고르기', '포장하기'],
      ],
      ['마카롱이나 쿠키 굽기', 'cook', 'indoor', ['재료 사기', '같이 굽기']],
      [
        '분위기 좋은 곳에서 저녁 먹기',
        'food',
        'indoor',
        ['가고 싶은 곳 고르기', '예약하기'],
      ],
      [
        '꽃 한 다발 선물하기',
        'event',
        'indoor',
        ['좋아하는 꽃 알아보기', '꽃집 찾기'],
      ],
    ],
  },
  {
    key: 'children',
    title: '어린이날',
    month: 5,
    day: 5,
    ideas: [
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
      [
        '어릴 때 사진 똑같이 찍기',
        'memory',
        'indoor',
        ['사진 찾기', '옷 비슷하게 맞추기'],
      ],
    ],
  },
  {
    key: 'parents',
    title: '어버이날',
    month: 5,
    day: 8,
    ideas: [
      [
        '부모님께 카네이션과 손편지 드리기',
        'event',
        'indoor',
        ['카네이션 준비하기', '편지 쓰기'],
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
      [
        '부모님께 직접 밥 차려 드리기',
        'cook',
        'indoor',
        ['좋아하시는 음식 물어보기', '장 보기'],
      ],
    ],
  },
  {
    key: 'couples',
    title: '부부의 날',
    month: 5,
    day: 21,
    ideas: [
      [
        '둘이서 분위기 있는 저녁 먹기',
        'food',
        'indoor',
        ['가고 싶은 곳 고르기', '예약하기'],
      ],
      [
        '서로에게 고마운 점 편지로 쓰기',
        'event',
        'indoor',
        ['편지지 고르기', '고마운 점 세 가지 적기'],
      ],
      [
        '처음 만난 곳 다시 가 보기',
        'trip',
        'outdoor',
        ['장소 떠올리기', '그때 사진 찾기'],
      ],
      [
        '옛날 사진 보며 이야기하기',
        'memory',
        'indoor',
        ['사진 골라 두기', '간식 준비하기'],
      ],
    ],
  },
  {
    key: 'chobok',
    title: '초복',
    month: 7,
    day: CHOBOK,
    ideas: [
      ['삼계탕 끓여 먹기', 'cook', 'indoor', ['닭과 재료 사기', '찹쌀 불리기']],
      [
        '삼계탕 맛집 가기',
        'food',
        'indoor',
        ['가고 싶은 곳 고르기', '붐비는 시간 피하기'],
      ],
      [
        '수박화채 만들어 먹기',
        'cook',
        'indoor',
        ['수박 사기', '과일과 음료 고르기'],
      ],
      [
        '계곡에 발 담그러 가기',
        'trip',
        'outdoor',
        ['장소 정하기', '여벌 옷과 수건 챙기기'],
      ],
    ],
  },
  {
    key: 'gugu',
    title: '구구데이',
    month: 9,
    day: 9,
    quiet: true,
    ideas: [
      [
        '치킨 시켜 놓고 영화 보기',
        'culture',
        'indoor',
        ['치킨 고르기', '영화 고르기'],
      ],
      [
        '집에서 닭강정 만들기',
        'cook',
        'indoor',
        ['닭고기 사기', '양념 만들기'],
      ],
      [
        '치킨 맛 비교해 보기',
        'food',
        'indoor',
        ['두세 가지 고르기', '맛 점수 적기'],
      ],
      [
        '공원에서 치킨 소풍 하기',
        'activity',
        'outdoor',
        ['자리 정하기', '돗자리 챙기기'],
      ],
    ],
  },
  {
    key: 'chuseok',
    title: '추석',
    month: 8,
    day: 15,
    lunar: true,
    ideas: [
      ['송편 빚기', 'cook', 'indoor', ['재료 사기', '같이 빚기']],
      [
        '보름달 보며 소원 빌기',
        'memory',
        'outdoor',
        ['달 뜨는 시각 보기', '볼 곳 정하기'],
      ],
      ['가족사진 찍기', 'memory', 'indoor', ['옷 맞춰 입기', '삼각대 챙기기']],
      ['전 부쳐서 나눠 먹기', 'cook', 'indoor', ['재료 사기', '같이 부치기']],
    ],
  },
  {
    key: 'wine',
    title: '와인데이',
    month: 10,
    day: 14,
    quiet: true,
    ideas: [
      [
        '와인이나 포도주스로 분위기 내기',
        'event',
        'indoor',
        ['마실 것 고르기', '어울리는 안주 준비하기'],
      ],
      [
        '치즈 플레이트 만들기',
        'cook',
        'indoor',
        ['치즈와 과일 사기', '예쁘게 담기'],
      ],
      [
        '와이너리 구경 가기',
        'trip',
        'outdoor',
        ['견학되는 곳 찾기', '운전할 사람 정하기'],
      ],
      [
        '촛불 켜고 음악 들으며 이야기하기',
        'memory',
        'indoor',
        ['듣고 싶은 노래 모으기', '초 준비하기'],
      ],
    ],
  },
  {
    key: 'halloween',
    title: '할로윈',
    month: 10,
    day: 31,
    ideas: [
      [
        '호박 등불 만들기',
        'hobby',
        'indoor',
        ['호박 사기', '얼굴 모양 그려 보기'],
      ],
      [
        '분장하고 사진 찍기',
        'memory',
        'indoor',
        ['무엇으로 분장할지 정하기', '소품 준비하기'],
      ],
      [
        '무서운 영화 몰아 보기',
        'culture',
        'indoor',
        ['영화 고르기', '간식 준비하기'],
      ],
      ['할로윈 간식 만들기', 'cook', 'indoor', ['모양 정하기', '재료 사기']],
    ],
  },
  {
    key: 'pepero',
    title: '빼빼로데이',
    month: 11,
    day: 11,
    ideas: [
      ['빼빼로 직접 만들기', 'cook', 'indoor', ['재료 사기', '포장하기']],
      [
        '친구들과 빼빼로 나누기',
        'event',
        'indoor',
        ['줄 사람 적기', '짧은 쪽지 쓰기'],
      ],
      [
        '가래떡 구워 먹기',
        'cook',
        'indoor',
        ['가래떡 사기', '꿀이나 조청 준비하기'],
      ],
    ],
  },
  {
    key: 'dongji',
    title: '동지',
    month: 12,
    day: DONGJI,
    ideas: [
      ['팥죽 끓여 먹기', 'cook', 'indoor', ['팥 불리기', '새알심 재료 사기']],
      ['새알심 같이 빚기', 'cook', 'indoor', ['찹쌀가루 사기', '같이 빚기']],
      [
        '팥죽 맛집 가기',
        'food',
        'indoor',
        ['가고 싶은 곳 고르기', '여는 시간 보기'],
      ],
      [
        '긴긴밤 올해 이야기 나누기',
        'memory',
        'indoor',
        ['좋았던 일 세 가지 적기', '따뜻한 차 준비하기'],
      ],
    ],
  },
  {
    key: 'christmas',
    title: '크리스마스',
    month: 12,
    day: 25,
    ideas: [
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
      [
        '크리스마스 마켓 가기',
        'activity',
        'outdoor',
        ['열리는 곳 찾기', '따뜻하게 입기'],
      ],
    ],
  },
];

/** 특별한 날 하루. date: YYYY-MM-DD */
export type SpecialDate = { key: string; title: string; date: string };

const pad = (n: number) => String(n).padStart(2, '0');

/** 그해의 날짜. 음력이나 표가 있는 해(2050년)를 넘으면 null */
function dateIn(special: SpecialDay, year: number): string | null {
  const { month } = special;
  const day =
    typeof special.day === 'number'
      ? special.day
      : special.day[year - FIRST_YEAR];
  if (!day) return null;
  if (!special.lunar) return `${year}-${pad(month)}-${pad(day)}`;
  const cal = new KoreanLunarCalendar();
  if (!cal.setLunarDate(year, month, day, false)) return null;
  const s = cal.getSolarCalendar();
  return `${s.year}-${pad(s.month)}-${pad(s.day)}`;
}

/** from부터 to까지(둘 다 들어간다) 특별한 날, 가까운 날부터 */
export function specialDatesBetween(from: string, to: string): SpecialDate[] {
  const out: SpecialDate[] = [];
  for (let y = Number(from.slice(0, 4)); y <= Number(to.slice(0, 4)); y++) {
    for (const day of SPECIAL_DAYS) {
      const date = dateIn(day, y);
      if (date && date >= from && date <= to) {
        out.push({ key: day.key, title: day.title, date });
      }
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** 며칠 안에 오는 것만 다가오는 일정에 보인다 */
const UPCOMING_DAYS = 60;

export function upcomingSpecialDates(today: string, days = UPCOMING_DAYS) {
  return specialDatesBetween(
    today,
    dayjs(today).add(days, 'day').format(DATE_FORMAT)
  );
}

/** 오늘부터 다음에 오는 그날 (알림을 눌러 들어왔을 때). 모르는 이름이면 null */
export function nextSpecialDate(
  key: string,
  today: string
): SpecialDate | null {
  const year = dayjs(today).add(1, 'year').format(DATE_FORMAT);
  return (
    // 음력 날은 다음 해에 며칠 늦게 올 수 있어 한 달 더 본다
    specialDatesBetween(
      today,
      dayjs(year).add(1, 'month').format(DATE_FORMAT)
    ).find((d) => d.key === key) ?? null
  );
}

/** 일주일 전 알림을 걸 날들 */
export function remindableSpecialDates(from: string, to: string) {
  const quiet = new Set(SPECIAL_DAYS.filter((d) => d.quiet).map((d) => d.key));
  return specialDatesBetween(from, to).filter((d) => !quiet.has(d.key));
}

/** 카테고리로 정해지는 종류 (탐방·도전) */
function kindOf(category: CategoryKey): BucketKind {
  return CATEGORIES_BY_KIND.place.some((c) => c.key === category)
    ? 'place'
    : 'activity';
}

/** 그날 하기 좋은 것. 이미 담은 것은 뺀다 */
export function specialDayIdeas(
  key: string,
  existing: string[]
): AiSuggestion[] {
  const same = (s: string) => s.replace(/\s+/g, '').toLowerCase();
  const taken = new Set(existing.map(same));
  const ideas = SPECIAL_DAYS.find((d) => d.key === key)?.ideas ?? [];
  return ideas
    .filter(([title]) => !taken.has(same(title)))
    .map(([title, category, setting, todos]) => ({
      title,
      kind: kindOf(category),
      category,
      setting,
      placeQuery: '',
      location: '',
      todos,
    }));
}

/** 알림 id('day:seollal:2027-02-07')에서 특별한 날 이름 */
export function specialDayOfEntry(entry: { id: string; kind: string }) {
  return entry.kind === 'day' ? entry.id.split(':')[1] : null;
}
