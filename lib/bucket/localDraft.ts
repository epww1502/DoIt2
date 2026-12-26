/**
 * Fill and split without AI: guess the category, setting and region from words in a title,
 * add default todos per category, and split a sentence into items on commas, "그리고", "랑" and new lines.
 * Results use the same shapes as the AI path (lib/bucket/aiDraft.ts) so the screens treat them alike.
 */
import type { AiClass, AiDraft, AiFill } from '@/lib/bucket/aiDraft';
import { getTemplates, type Template } from '@/lib/bucket/templates';
import {
  CATEGORIES_BY_KIND,
  type BucketKind,
  type BucketSetting,
  type CategoryKey,
} from '@/lib/bucket/types';

const MAX_TITLE = 40;
const MAX_DRAFTS = 10;

export const sameText = (s: string) => s.replace(/\s+/g, '').toLowerCase();

const FOOD_WORDS =
  /케이크|쿠키|빵|초콜릿|사탕|피자|파스타|김밥|만두|떡|잼|아이스크림|빙수|버거|라테|송편|떡국|김치|요리|샌드위치|도시락|반찬|국|찌개|전골/;

/** Checked in order: the first rule whose pattern matches decides the category */
const CATEGORY_RULES: [RegExp, CategoryKey][] = [
  [
    /파티|생일|기념일|선물|프러포즈|이벤트|축하|집들이|송년회|마니또|깜짝|소원/,
    'event',
  ],
  [
    /사진|추억|앨범|포토북|타임캡슐|일기|브이로그|네컷|영상 편지|기록 남기/,
    'memory',
  ],
  [
    /요리|베이킹|레시피|끓이|끓여|담그|빚기|빚어|부치기|부쳐|홈카페|집밥|도시락 싸/,
    'cook',
  ],
  [
    /전시|공연|뮤지컬|연극|영화|콘서트|박물관|미술관|갤러리|오페라|발레|페스티벌|국악|직관|팝업/,
    'culture',
  ],
  [
    /러닝|달리기|마라톤|등산|산행|수영|헬스|요가|필라테스|자전거|테니스|골프|클라이밍|볼더링|운동|걷기|만 ?보|홈트|축구|풋살|농구|배드민턴|탁구|둘레길|올레길|스케이트|줄넘기/,
    'exercise',
  ],
  [
    /놀이공원|놀이동산|테마파크|방탈출|서핑|요트|스카이다이빙|번지|패러글라이딩|래프팅|스키|스노보드|썰매|워터파크|볼링|노래방|VR|카트|짚라인|승마|아쿠아리움|동물원|낚시|체험|당구|오락실|트램펄린|레저/i,
    'activity',
  ],
  [
    /배우기|배워|공방|클래스|뜨개|자수|그림|드로잉|악기|피아노|우쿨렐레|기타 치|퍼즐|레고|독서|책 읽|외국어|캘리|식물|화분|키우기|만들기|블로그|코딩|바느질/,
    'hobby',
  ],
  [/카페|디저트|빵집|베이커리|커피|빙수|케이크 맛집/, 'cafe'],
  [
    /맛집|식당|먹기|먹으러|먹자|먹고|먹어|밥|고기|국밥|냉면|횟집|회 먹|술집|포차|포장마차|오마카세|브런치|레스토랑|뷔페|치킨|삼겹살|곱창|막창|라멘|초밥|스시|국수|해장|노포|파인다이닝|한정식|파스타|피자|스테이크|돈까스|버거|쌀국수|카레|짜장|짬뽕|떡볶이|분식|\S+집(?:\s|$)/,
    'food',
  ],
  [
    /여행|투어|바다|해변|해수욕|섬|산책|드라이브|캠핑|차박|호캉스|일출|해돋이|야경|구경|꽃|벚꽃|단풍|명소|마을|공원|계곡|숙소|기차|가 보기|가보기|다녀오기|방문|궁|타워|전망대|피크닉|소풍|나들이|온천|들르기|들러/,
    'trip',
  ],
];

const OUTDOOR =
  /캠핑|차박|등산|산행|바다|해변|해수욕|계곡|공원|산책|드라이브|자전거|러닝|달리기|마라톤|서핑|요트|래프팅|스키|썰매|피크닉|소풍|축제|일출|해돋이|야경|꽃|벚꽃|단풍|놀이공원|동물원|낚시|골프|테니스|섬|걷기|둘레길|올레|야외|밖에서|별 보|불꽃/;
const INDOOR =
  /실내|전시|공연|영화|뮤지컬|박물관|미술관|카페|방탈출|볼링|노래방|공방|클래스|요리|베이킹|집에서|찜질방|호캉스|온천|아쿠아리움|도서관|노포|오마카세/;

const DEFAULT_SETTING: Record<CategoryKey, BucketSetting> = {
  food: 'indoor',
  cafe: 'indoor',
  trip: 'outdoor',
  activity: 'outdoor',
  culture: 'indoor',
  cook: 'indoor',
  exercise: 'outdoor',
  hobby: 'indoor',
  memory: 'indoor',
  event: 'indoor',
  etc: 'indoor',
};

/** Default checklist per category, used when no template matches the title */
export const DEFAULT_TODOS: Record<CategoryKey, string[]> = {
  food: [
    '영업시간·휴무일 확인하기',
    '예약이나 웨이팅 확인하기',
    '함께 갈 날짜 정하기',
  ],
  cafe: ['영업시간 확인하기', '근처에 같이 들를 곳 정하기'],
  trip: [
    '날짜 정하기',
    '교통편 알아보기',
    '숙소나 동선 정하기',
    '챙길 것 목록 만들기',
  ],
  activity: ['운영 시간·요금 확인하기', '예약하기', '편한 옷·준비물 챙기기'],
  culture: ['일정 확인하기', '예매하기', '끝나고 갈 곳 정하기'],
  cook: ['레시피 정하기', '재료 장보기', '만들 날 정하기'],
  exercise: ['목표 정하기', '장소와 시간 정하기', '필요한 장비 챙기기'],
  hobby: ['배울 곳이나 재료 알아보기', '준비물 사기', '시작할 날 정하기'],
  memory: ['날짜 정하기', '준비물 챙기기', '결과물 남길 곳 정하기'],
  event: ['날짜 정하기', '준비할 것 목록 만들기', '함께할 사람에게 알리기'],
  etc: ['언제 할지 정하기', '필요한 것 알아보기'],
};

/** Places named in a title, and the region text to fill in for them */
const REGIONS: [RegExp, string][] = [
  [/성수/, '서울 성수동'],
  [/을지로/, '서울 을지로'],
  [/홍대|연남|망원/, '서울 마포구'],
  [/이태원|한남/, '서울 용산구'],
  [/익선동|북촌|서촌|종로|인사동|광화문/, '서울 종로구'],
  [/잠실|석촌|송파/, '서울 송파구'],
  [/강남|신사|압구정|청담/, '서울 강남구'],
  [/여의도/, '서울 여의도'],
  [/한강/, '서울 한강'],
  [/해운대/, '부산 해운대구'],
  [/광안리/, '부산 수영구'],
  [/제주|우도|서귀포|한라산/, '제주도'],
  [/서울/, '서울'],
  [/부산/, '부산'],
  [/대구/, '대구'],
  [/인천|강화/, '인천'],
  [/광주/, '광주'],
  [/대전/, '대전'],
  [/울산/, '울산'],
  [/세종/, '세종'],
  [/강릉|정동진/, '강원 강릉'],
  [/속초|설악/, '강원 속초'],
  [/양양/, '강원 양양'],
  [/춘천|남이섬/, '강원 춘천'],
  [/평창|대관령/, '강원 평창'],
  [/정선/, '강원 정선'],
  [/가평/, '경기 가평'],
  [/수원/, '경기 수원'],
  [/파주/, '경기 파주'],
  [/경주/, '경북 경주'],
  [/안동/, '경북 안동'],
  [/포항/, '경북 포항'],
  [/울릉/, '경북 울릉'],
  [/전주/, '전북 전주'],
  [/군산/, '전북 군산'],
  [/여수/, '전남 여수'],
  [/순천/, '전남 순천'],
  [/담양/, '전남 담양'],
  [/목포/, '전남 목포'],
  [/통영/, '경남 통영'],
  [/거제/, '경남 거제'],
  [/남해/, '경남 남해'],
  [/진해|창원/, '경남 창원'],
  [/단양/, '충북 단양'],
];

/** Kind for a category ('etc' belongs to both, so null) */
function kindOf(category: CategoryKey): BucketKind | null {
  if (category === 'etc') return null;
  return CATEGORIES_BY_KIND.place.some((c) => c.key === category)
    ? 'place'
    : 'activity';
}

/** The category whose words appear in the title, or null */
export function categoryFromText(text: string): CategoryKey | null {
  if (
    FOOD_WORDS.test(text) &&
    /만들|굽기|구워|구워 먹|쪄 먹|싸서|직접/.test(text)
  ) {
    return 'cook';
  }
  for (const [pattern, category] of CATEGORY_RULES) {
    if (pattern.test(text)) return category;
  }
  return null;
}

/** Kind, category and setting from words in the title. null when no word gives the category away */
export function classifyTitle(title: string): AiClass | null {
  const category = categoryFromText(title);
  if (!category) return null;
  const kind = kindOf(category) ?? 'activity';
  const setting: BucketSetting = INDOOR.test(title)
    ? 'indoor'
    : OUTDOOR.test(title)
      ? 'outdoor'
      : DEFAULT_SETTING[category];
  return { kind, category, setting };
}

export function regionFromText(text: string): string {
  return REGIONS.find(([pattern]) => pattern.test(text))?.[1] ?? '';
}

/** A template that is clearly the same idea as the title (one name contains the other) */
export function templateForTitle(title: string): Template | null {
  const want = sameText(title);
  if (want.length < 3) return null;
  return (
    getTemplates().find((t) => {
      const name = sameText(t.title);
      return (
        name === want ||
        (want.length >= 5 && name.includes(want)) ||
        (name.length >= 5 && want.includes(name))
      );
    }) ?? null
  );
}

const GO_TO = /가기$|가 ?보기$|다녀오기$|방문하기$|가서/;

/** Title without the trailing verb, to look up on Kakao ("롯데월드 가기" → "롯데월드") */
function placeQueryOf(title: string): string {
  return title
    .replace(
      /\s*(에\s)?(가\s?보기|가기|다녀오기|방문하기|먹으러 가기|먹기|보기|가서.*)$/,
      ''
    )
    .trim()
    .slice(0, 50);
}

function newTodos(candidates: string[], existing: string[], room: number) {
  const seen = new Set(existing.map(sameText));
  const out: string[] = [];
  for (const text of candidates) {
    if (out.length >= room) break;
    if (seen.has(sameText(text))) continue;
    seen.add(sameText(text));
    out.push(text);
  }
  return out;
}

export type LocalFill = AiFill & {
  /** false when nothing in the title gave the category away (the AI could do better) */
  matched: boolean;
};

/**
 * '자동으로 채우기' without AI. A matching template gives everything; otherwise words in the title
 * give the category and region, and the category gives a default checklist.
 */
export function fillLocally(
  title: string,
  existingTodos: string[],
  room: number
): LocalFill {
  const template = templateForTitle(title);
  if (template) {
    return {
      cls: {
        kind: template.kind,
        category: template.category,
        setting: template.setting,
      },
      placeQuery: template.place,
      location: regionFromText(title) || template.region,
      todos: newTodos(template.todos, existingTodos, room),
      matched: true,
    };
  }
  // A place to go that no word explains ("롯데월드 가기"): look it up on Kakao, let the AI classify it
  const cls =
    classifyTitle(title) ??
    (GO_TO.test(title)
      ? ({ kind: 'place', category: 'etc', setting: 'indoor' } as const)
      : null);
  return {
    cls,
    placeQuery: cls?.kind === 'place' ? placeQueryOf(title) : '',
    location: regionFromText(title),
    todos: newTodos(DEFAULT_TODOS[cls?.category ?? 'etc'], existingTodos, room),
    matched: cls !== null && cls.category !== 'etc',
  };
}

/** Spoken endings turned into list-style titles ("가자" → "가기") */
function tidyTitle(raw: string): string {
  return raw
    .replace(
      /^(다음\s?달에?|이번\s?주말에?|주말에|언젠가|나중에|올해|내년에?|우리|같이|꼭)\s+/,
      ''
    )
    .replace(/\s*(?:하고\s?싶어|하고\s?싶다|하고\s?싶음)$/, '하기')
    .replace(/\s*(?:고\s?싶어|고\s?싶다|고\s?싶음)$/, '기')
    .replace(/하자$/, '하기')
    .replace(/가자$/, '가기')
    .replace(/먹자$/, '먹기')
    .replace(/보자$/, '보기')
    .replace(/타자$/, '타기')
    .replace(/르자$/, '르기')
    .replace(/[.!?~ㅋㅎ]+$/, '')
    .trim()
    .slice(0, MAX_TITLE);
}

/**
 * '말하듯 써서 여러 개 담기' without AI: split on commas, "그리고", "랑" and new lines,
 * then classify each piece. A short piece that names no activity ("엄마랑 여행") joins the next one.
 */
export function splitLocally(text: string, existing: string[] = []) {
  const merged: string[] = [];
  for (const group of text.split(/\s*(?:[,，、;\n]+|\s그리고\s|\s및\s)\s*/)) {
    // No lookbehind: "회랑 요트" → "회" / "요트" through a marker instead
    const parts = group
      .replace(/(\S)랑\s+/g, '$1\u0000')
      .split('\u0000')
      .map((p) => p.trim())
      .filter(Boolean);
    for (let i = 0; i < parts.length; i++) {
      const next = parts[i + 1];
      // "엄마랑 여행": a short piece that names no activity is who, not what
      if (next && parts[i].length <= 4 && !categoryFromText(parts[i])) {
        parts[i + 1] = `${parts[i]}랑 ${next}`;
        continue;
      }
      merged.push(parts[i]);
    }
  }

  const seen = new Set(existing.map(sameText));
  const drafts: AiDraft[] = [];
  for (const piece of merged) {
    const title = tidyTitle(piece);
    if (!title || seen.has(sameText(title))) continue;
    seen.add(sameText(title));
    const template = templateForTitle(title);
    const cls: AiClass = template
      ? {
          kind: template.kind,
          category: template.category,
          setting: template.setting,
        }
      : (classifyTitle(title) ?? {
          kind: /가기|가서|방문|여행|먹/.test(title) ? 'place' : 'activity',
          category: 'etc',
          setting: 'indoor',
        });
    drafts.push({ ...cls, title });
    if (drafts.length >= MAX_DRAFTS) break;
  }
  return {
    drafts,
    /** true when the split looks unreliable (nothing found, or pieces we could not classify) */
    weak:
      drafts.length === 0 ||
      drafts.some((d) => d.category === 'etc') ||
      (drafts.length === 1 && text.trim().length > 30),
  };
}
