/**
 * Suggestions from built-in templates (constants/suggestionTemplates.ts), picked on the phone:
 * no network and no AI cost. Picks follow the season and upcoming dates, what the person asked for
 * ("부모님이랑", "비 오는 날"), and the categories they already save a lot of.
 */
import {
  SUGGESTION_TEMPLATES,
  type TemplateRow,
} from '@/constants/suggestionTemplates';
import type { AiSuggestion } from '@/lib/bucket/aiDraft';
import {
  CATEGORIES_BY_KIND,
  type BucketKind,
  type BucketSetting,
  type CategoryKey,
} from '@/lib/bucket/types';
import { XMAS_FROM, XMAS_TO } from '@/lib/christmas';
import { inDayWindow, koreanDay } from '@/lib/date';

export const OCCASIONS = [
  'cherry',
  'summer',
  'leaves',
  'xmas',
  'yearend',
  'newyear',
  'seollal',
  'chuseok',
  'valentine',
  'whiteday',
  'children',
  'parents',
  'halloween',
  'pepero',
  'firstsnow',
] as const;
export type Occasion = (typeof OCCASIONS)[number];

export const COMPANIONS = ['solo', 'couple', 'family', 'friends'] as const;
export type Companion = (typeof COMPANIONS)[number];

export type Weather = 'any' | 'clear' | 'rain' | 'snow';
export type Duration = 'short' | 'half' | 'day' | 'trip';

export type Template = {
  title: string;
  kind: BucketKind;
  category: CategoryKey;
  setting: BucketSetting;
  /** Months it fits (1–12). Empty: any time of year */
  months: number[];
  occasions: Occasion[];
  /** Who it suits. Empty: anyone */
  companions: Companion[];
  /** 0 free, 1 low, 2 mid, 3 high */
  cost: 0 | 1 | 2 | 3;
  /** 1 easy, 2 moderate, 3 hard */
  effort: 1 | 2 | 3;
  weather: Weather;
  duration: Duration;
  region: string;
  /** A well-known public place to look up on Kakao, or '' */
  place: string;
  todos: string[];
};

const WEATHERS: Weather[] = ['any', 'clear', 'rain', 'snow'];
const DURATIONS: Duration[] = ['short', 'half', 'day', 'trip'];

function monthRange(from: number, to: number): number[] {
  const out: number[] = [];
  for (let m = from; ; m = (m % 12) + 1) {
    out.push(m);
    if (m === to) return out;
  }
}

/** One row into a template. Throws on a tag it does not know (the test runs every row through this) */
export function parseTemplate(row: TemplateRow): Template {
  const [title, categoryKey, tags, todoText] = row;
  const kind: BucketKind | undefined = CATEGORIES_BY_KIND.place.some(
    (c) => c.key === categoryKey && c.key !== 'etc'
  )
    ? 'place'
    : CATEGORIES_BY_KIND.activity.some(
          (c) => c.key === categoryKey && c.key !== 'etc'
        )
      ? 'activity'
      : undefined;
  if (!kind) throw new Error(`${title}: unknown category ${categoryKey}`);

  const t: Partial<Template> & {
    months: number[];
    occasions: Occasion[];
    companions: Companion[];
  } = {
    title,
    kind,
    category: categoryKey as CategoryKey,
    months: [],
    occasions: [],
    companions: [],
    region: '',
    place: '',
    todos: todoText.split('|'),
  };
  for (const token of tags.split(' ')) {
    const range = /^m(\d{1,2})(?:-(\d{1,2}))?$/.exec(token);
    if (token === 'in' || token === 'out') {
      t.setting = token === 'in' ? 'indoor' : 'outdoor';
    } else if (range) {
      const from = Number(range[1]);
      const to = Number(range[2] ?? range[1]);
      if (from < 1 || from > 12 || to < 1 || to > 12) {
        throw new Error(`${title}: bad month ${token}`);
      }
      t.months.push(...monthRange(from, to));
    } else if ((OCCASIONS as readonly string[]).includes(token)) {
      t.occasions.push(token as Occasion);
    } else if ((COMPANIONS as readonly string[]).includes(token)) {
      t.companions.push(token as Companion);
    } else if (/^\$[0-3]$/.test(token)) {
      t.cost = Number(token[1]) as Template['cost'];
    } else if (/^e[1-3]$/.test(token)) {
      t.effort = Number(token[1]) as Template['effort'];
    } else if ((WEATHERS as string[]).includes(token)) {
      t.weather = token as Weather;
    } else if ((DURATIONS as string[]).includes(token)) {
      t.duration = token as Duration;
    } else if (token.startsWith('@') && token.length > 1) {
      t.region = token.slice(1).replace(/_/g, ' ');
    } else if (token.startsWith('#') && token.length > 1) {
      t.place = token.slice(1);
    } else {
      throw new Error(`${title}: unknown tag ${token}`);
    }
  }
  for (const key of [
    'setting',
    'cost',
    'effort',
    'weather',
    'duration',
  ] as const) {
    if (t[key] === undefined) throw new Error(`${title}: missing ${key}`);
  }
  t.months = [...new Set(t.months)];
  return t as Template;
}

let parsed: Template[] | null = null;
/** All templates (parsed once) */
export function getTemplates(): Template[] {
  parsed ??= SUGGESTION_TEMPLATES.map(parseTemplate);
  return parsed;
}

// ── Dates ──

/** Windows for fixed-date occasions (month, day). A window may wrap over the new year */
const FIXED_OCCASIONS: [Occasion, [number, number], [number, number]][] = [
  ['newyear', [12, 24], [1, 7]],
  ['valentine', [2, 1], [2, 14]],
  ['whiteday', [3, 1], [3, 14]],
  ['cherry', [3, 20], [4, 15]],
  ['children', [4, 20], [5, 5]],
  ['parents', [4, 25], [5, 8]],
  ['summer', [7, 1], [8, 25]],
  ['leaves', [10, 5], [11, 15]],
  ['halloween', [10, 10], [10, 31]],
  ['pepero', [10, 28], [11, 11]],
  ['firstsnow', [11, 15], [12, 20]],
  ['xmas', [12, 1], [12, 25]],
  ['yearend', [12, 15], [12, 31]],
];

/**
 * Lunar holidays by solar date (설날, 추석). Add a year when this runs out:
 * without a date the two occasions simply never come up.
 */
const LUNAR: Record<'seollal' | 'chuseok', Record<number, string>> = {
  seollal: {
    2026: '02-17',
    2027: '02-06',
    2028: '01-26',
    2029: '02-13',
    2030: '02-03',
  },
  chuseok: {
    2026: '09-25',
    2027: '09-15',
    2028: '10-03',
    2029: '09-22',
    2030: '09-12',
  },
};
/** Days before a lunar holiday when its ideas start to show, and days after */
const LUNAR_LEAD = 21;
const LUNAR_TAIL = 2;
const DAY = 24 * 60 * 60 * 1000;

/** Occasions that are on now or coming up soon (Korean local date) */
export function activeOccasions(now: Date): Set<Occasion> {
  const day = { month: now.getMonth() + 1, day: now.getDate() };
  const active = new Set<Occasion>();
  for (const [occasion, from, to] of FIXED_OCCASIONS) {
    if (inDayWindow(day, from, to)) active.add(occasion);
  }
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  for (const occasion of ['seollal', 'chuseok'] as const) {
    for (const year of [now.getFullYear(), now.getFullYear() + 1]) {
      const date = LUNAR[occasion][year];
      if (!date) continue;
      const [m, d] = date.split('-').map(Number);
      const diff = (Date.UTC(year, m - 1, d) - today) / DAY;
      if (diff <= LUNAR_LEAD && diff >= -LUNAR_TAIL) active.add(occasion);
    }
  }
  return active;
}

// ── Seasonal collections ──

/** A themed set at the top of the suggestion screen, shown only between its dates */
export type SeasonCollection = {
  key: string;
  /** Section title on the suggestion screen */
  title: string;
  /** One line on the home screen */
  homeTitle: string;
  /** Templates with any of these occasions belong to it */
  occasions: Occasion[];
  /** First and last day (month, day), both included. May wrap over the new year */
  from: [number, number];
  to: [number, number];
};

/**
 * Add a row here to open another season. Order matters: the first one that is on leads,
 * and a template tagged for two of them shows only in the first.
 */
export const SEASON_COLLECTIONS: SeasonCollection[] = [
  {
    key: 'xmas',
    title: '크리스마스 추천 모음',
    homeTitle: '크리스마스에 뭐 할까요?',
    occasions: ['xmas'],
    from: XMAS_FROM,
    to: XMAS_TO,
  },
  {
    key: 'newyear',
    title: '새해 추천 모음',
    homeTitle: '새해 첫날 뭐 할까요?',
    occasions: ['newyear'],
    from: [12, 29],
    to: [1, 3],
  },
  {
    key: 'yearend',
    title: '연말·새해 추천 모음',
    homeTitle: '연말에 뭐 할까요?',
    occasions: ['yearend', 'newyear'],
    from: [12, 15],
    to: [12, 31],
  },
];

export type SeasonPicks = {
  collection: SeasonCollection;
  items: AiSuggestion[];
};

/** Collections on today with what is not saved yet. One with nothing left is dropped */
export function seasonPicks(
  existing: string[],
  now: Date = new Date(),
  collections: SeasonCollection[] = SEASON_COLLECTIONS
): SeasonPicks[] {
  const today = koreanDay(now);
  const used = new Set(existing.map(sameText));
  const out: SeasonPicks[] = [];
  for (const collection of collections) {
    if (!inDayWindow(today, collection.from, collection.to)) continue;
    const items = getTemplates().filter(
      (t) =>
        !used.has(sameText(t.title)) &&
        t.occasions.some((o) => collection.occasions.includes(o))
    );
    for (const t of items) used.add(sameText(t.title));
    if (items.length > 0) {
      out.push({ collection, items: items.map(toSuggestion) });
    }
  }
  return out;
}

// ── What the person asked for ──

/** What one request asks for. Each field is undefined / empty when the request does not say */
export type Wish = {
  setting?: BucketSetting;
  cost?: 'low' | 'high';
  companions: Set<Companion>;
  effort?: 'easy' | 'hard';
  durations: Set<Duration>;
  categories: Set<CategoryKey>;
  occasions: Set<Occasion>;
  months: Set<number>;
  weather?: 'rain' | 'snow';
  regions: string[];
  /** Other words (2+ chars) to look for in titles */
  words: string[];
  /** How many keyword rules matched */
  signals: number;
};

type Rule = [RegExp, (w: Wish) => void];

const RULES: Rule[] = [
  [
    /실내|비\s?오는|비\s?올|비\s?와|장마|추운|추울|더운|더울|집에서|집콕|안에서/,
    (w) => (w.setting = 'indoor'),
  ],
  [/야외|밖에서|바깥|자연|탁 트인/, (w) => (w.setting = 'outdoor')],
  [/비\s?오는|비\s?올|비\s?와|장마/, (w) => (w.weather = 'rain')],
  [
    /눈\s?오는|눈\s?올|눈\s?와|설경|눈꽃|눈 쌓인/,
    (w) => {
      w.weather = 'snow';
      w.occasions.add('firstsnow');
    },
  ],
  [
    /저렴|싸게|싼 |싼데|돈 안|돈 적게|무료|공짜|가성비|알뜰|부담 없/,
    (w) => (w.cost = 'low'),
  ],
  [/비싸도|고급|럭셔리|특별한|플렉스|큰맘/, (w) => (w.cost = 'high')],
  [/혼자|나 혼자|혼밥|혼행|홀로|1인/, (w) => w.companions.add('solo')],
  [
    /커플|데이트|연인|애인|남친|여친|남자친구|여자친구|둘이|둘이서|와이프|남편|아내|신혼/,
    (w) => w.companions.add('couple'),
  ],
  [
    /부모님|가족|엄마|아빠|어머니|아버지|아이|애들|아기|조카|효도|할머니|할아버지/,
    (w) => w.companions.add('family'),
  ],
  [/친구|동기|모임|단체|여럿이|동료/, (w) => w.companions.add('friends')],
  [
    /편하게|쉬운|안 힘든|힘들지 않|많이 안 걷|덜 걷|가볍게|힐링|느긋|여유롭|조용/,
    (w) => (w.effort = 'easy'),
  ],
  [
    /땀|힘든|빡센|도전|활동적|운동|체력|익스트림|짜릿/,
    (w) => (w.effort = 'hard'),
  ],
  [
    /짧게|잠깐|퇴근\s?후|저녁에|한두\s?시간|가까운|동네/,
    (w) => w.durations.add('short'),
  ],
  [/반나절|오후에|오전에/, (w) => w.durations.add('half')],
  [/당일|하루/, (w) => w.durations.add('day')],
  [/1박|2박|여행|숙소|멀리|주말여행/, (w) => w.durations.add('trip')],
  [/맛집|먹|음식|밥|식당|술/, (w) => w.categories.add('food')],
  [/카페|디저트|빵|커피/, (w) => w.categories.add('cafe')],
  [/여행|드라이브|구경|산책|바다|명소/, (w) => w.categories.add('trip')],
  [/놀이|액티비티|체험|레저|짜릿/, (w) => w.categories.add('activity')],
  [
    /전시|공연|영화|박물관|미술관|문화|뮤지컬|콘서트/,
    (w) => w.categories.add('culture'),
  ],
  [/요리|베이킹|만들어 먹|집밥/, (w) => w.categories.add('cook')],
  [
    /운동|러닝|등산|달리기|수영|자전거|걷기/,
    (w) => w.categories.add('exercise'),
  ],
  [/취미|만들기|공방|배우|클래스|손으로/, (w) => w.categories.add('hobby')],
  [/사진|추억|기록|기념사진/, (w) => w.categories.add('memory')],
  [/파티|기념일|선물|이벤트|생일|깜짝/, (w) => w.categories.add('event')],
  [/봄/, (w) => [3, 4, 5].forEach((m) => w.months.add(m))],
  [/여름/, (w) => [6, 7, 8].forEach((m) => w.months.add(m))],
  [/가을/, (w) => [9, 10, 11].forEach((m) => w.months.add(m))],
  [/겨울/, (w) => [12, 1, 2].forEach((m) => w.months.add(m))],
  [/벚꽃/, (w) => w.occasions.add('cherry')],
  [/휴가|방학|피서/, (w) => w.occasions.add('summer')],
  [/단풍/, (w) => w.occasions.add('leaves')],
  [/크리스마스|성탄/, (w) => w.occasions.add('xmas')],
  [/연말|송년/, (w) => w.occasions.add('yearend')],
  [/새해|해돋이|신년/, (w) => w.occasions.add('newyear')],
  [/설날|설 연휴|명절/, (w) => w.occasions.add('seollal')],
  [/추석|명절/, (w) => w.occasions.add('chuseok')],
  [/밸런타인|발렌타인/, (w) => w.occasions.add('valentine')],
  [/화이트데이/, (w) => w.occasions.add('whiteday')],
  [/어린이날/, (w) => w.occasions.add('children')],
  [/어버이날/, (w) => w.occasions.add('parents')],
  [/핼러윈|할로윈/, (w) => w.occasions.add('halloween')],
  [/빼빼로/, (w) => w.occasions.add('pepero')],
];

const REGION_WORDS =
  /서울|부산|대구|인천|광주|대전|울산|세종|제주|강원|경기|충북|충남|전북|전남|경북|경남|강릉|속초|양양|춘천|평창|가평|수원|파주|경주|안동|울릉|전주|군산|여수|순천|담양|보성|통영|거제|남해|단양|영동|종로|을지로|여의도|한강|송파|해운대|광안리/g;

/** Words that carry no meaning for matching titles */
const STOPWORDS = new Set([
  '추천',
  '추천해',
  '추천해줘',
  '해줘',
  '하고',
  '싶어',
  '싶은',
  '좋은',
  '좋겠어',
  '갈만한',
  '할만한',
  '어디',
  '뭐',
  '같은',
  '거',
  '것',
  '곳',
  '데',
  '좀',
  '더',
  '이번',
  '주말',
  '주말에',
  '같이',
  '우리',
]);

export function readRequest(text: string): Wish {
  const wish: Wish = {
    companions: new Set(),
    durations: new Set(),
    categories: new Set(),
    occasions: new Set(),
    months: new Set(),
    regions: [],
    words: [],
    signals: 0,
  };
  for (const [pattern, apply] of RULES) {
    if (pattern.test(text)) {
      apply(wish);
      wish.signals++;
    }
  }
  wish.regions = [...new Set(text.match(REGION_WORDS) ?? [])];
  wish.signals += wish.regions.length;
  wish.words = text
    .split(/[\s,.!?~]+/)
    .map((w) =>
      w.replace(
        /(으로|에서|이랑|랑|하고|에게|한테|을|를|이|가|은|는|에|도|만|의|로)$/,
        ''
      )
    )
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w));
  return wish;
}

/** How well a template fits one request (positive: fits, negative: goes against it) */
export function wishScore(t: Template, wish: Wish): number {
  let score = 0;
  if (wish.setting) score += t.setting === wish.setting ? 3 : -4;
  if (wish.weather === 'rain')
    score += t.setting === 'indoor' || t.weather === 'rain' ? 2 : -2;
  if (wish.weather === 'snow')
    score += t.weather === 'snow' || t.occasions.includes('firstsnow') ? 3 : -1;
  if (wish.cost === 'low') score += t.cost <= 1 ? 3 : t.cost === 3 ? -4 : -1;
  if (wish.cost === 'high') score += t.cost >= 2 ? 2 : -1;
  for (const who of wish.companions) {
    score +=
      t.companions.length === 0 ? 1 : t.companions.includes(who) ? 3 : -4;
  }
  if (wish.effort === 'easy')
    score += t.effort === 1 ? 2 : t.effort === 3 ? -4 : 0;
  if (wish.effort === 'hard')
    score += t.effort === 3 ? 3 : t.effort === 1 ? -2 : 0;
  if (wish.durations.size > 0) {
    if (wish.durations.has(t.duration)) score += 2;
    else if (wish.durations.has('short') && t.duration === 'trip') score -= 4;
    else score -= 1;
  }
  if (wish.categories.size > 0)
    score += wish.categories.has(t.category) ? 4 : -1;
  for (const occasion of wish.occasions) {
    if (t.occasions.includes(occasion)) score += 6;
  }
  if (wish.months.size > 0) {
    if (t.months.length === 0) score += 1;
    else score += t.months.some((m) => wish.months.has(m)) ? 3 : -4;
  }
  for (const region of wish.regions) {
    if (t.region.includes(region) || t.title.includes(region)) score += 6;
    else if (t.region) score -= 3;
  }
  for (const word of wish.words) {
    if (t.title.includes(word)) score += 3;
  }
  return score;
}

// ── Picking ──

const sameText = (s: string) => s.replace(/\s+/g, '').toLowerCase();

/** Suggestions shown lately (this app run), pushed down so a refresh or a new visit shows new ones */
const RECENT_LIMIT = 60;
let recent: string[] = [];
export function rememberShown(titles: string[]) {
  recent = [...titles, ...recent.filter((t) => !titles.includes(t))].slice(
    0,
    RECENT_LIMIT
  );
}
/** For tests */
export function resetShown() {
  recent = [];
}

export type PickOptions = {
  /** Titles already saved: never suggested again */
  existing: string[];
  /** Titles already shown on this screen: left out while there are others */
  shown?: string[];
  /** Requests in the order they were said (later ones refine earlier ones) */
  requests?: string[];
  /** Shared list (couple, family, friends) rather than a list of one's own */
  together: boolean;
  /** Categories of the saved items, to lean towards what the person likes */
  savedCategories?: CategoryKey[];
  now?: Date;
  count?: number;
  random?: () => number;
};

export type PickResult = {
  items: AiSuggestion[];
  /**
   * false when there were requests and the templates could not follow them
   * (no word was understood, or nothing fit). The screen then offers AI.
   */
  understood: boolean;
};

/**
 * Refreshes of template picks on one visit after which '✨ AI로 맞춤 추천받기' shows up
 * (asking again and again means the templates are not doing it). A request the templates
 * could not follow shows it at once.
 */
export const AI_REVEAL_AFTER = 3;

/** Up to this many picks from one category in one set */
const MAX_PER_CATEGORY = 2;

/** Template picks for the suggestion screen. Returns `count` items whenever any template is left */
export function pickTemplates(options: PickOptions): PickResult {
  const {
    existing,
    shown = [],
    requests = [],
    together,
    savedCategories = [],
    now = new Date(),
    count = 5,
    random = Math.random,
  } = options;
  const month = now.getMonth() + 1;
  const nextMonth = (month % 12) + 1;
  const occasions = activeOccasions(now);
  const wishes = requests.map(readRequest);
  const shares = new Map<CategoryKey, number>();
  for (const c of savedCategories) shares.set(c, (shares.get(c) ?? 0) + 1);
  const saved = new Set(existing.map(sameText));
  const shownHere = new Set(shown.map(sameText));
  const shownLately = new Set(recent.map(sameText));

  // 날짜가 있는 행사(크리스마스, 첫눈, 밸런타인 등)는 그 기간이 지나면 빼 둔다. 직접 찾으면 그때는 보여 준다
  const asked = new Set(wishes.flatMap((w) => [...w.occasions]));
  const inSeason = (t: Template) =>
    t.occasions.length === 0 ||
    t.occasions.some((o) => occasions.has(o) || asked.has(o));
  const scored = getTemplates()
    .filter((t) => inSeason(t) && !saved.has(sameText(t.title)))
    .map((t) => {
      let score = 0;
      // Season: this month fits best, next month counts as coming up
      if (t.months.length === 0) score += 1;
      else if (t.months.includes(month)) score += 3;
      else if (t.months.includes(nextMonth)) score += 1.5;
      else score -= 6;
      // Dates: an occasion on now lifts it; an occasion-only idea waits for its date
      if (t.occasions.some((o) => occasions.has(o))) score += 5;
      else if (t.occasions.length > 0 && t.months.length === 0) score -= 6;
      // Needs snow on the ground: only when asked for (it may not have snowed yet)
      if (t.weather === 'snow' && !wishes.some((w) => w.weather === 'snow')) {
        score -= 2;
      }
      // Who the list is for
      const soloOnly = t.companions.length === 1 && t.companions[0] === 'solo';
      if (together && soloOnly) score -= 2;
      if (!together && t.companions.includes('solo')) score += 1;
      // What the person saves a lot of
      if (savedCategories.length > 0) {
        score += ((shares.get(t.category) ?? 0) / savedCategories.length) * 3;
      }
      // Requests: the latest counts fully, earlier ones half (they still hold)
      let asked = 0;
      wishes.forEach((wish, i) => {
        asked += wishScore(t, wish) * (i === wishes.length - 1 ? 1 : 0.5);
      });
      score += asked * 1.5;
      if (shownLately.has(sameText(t.title))) score -= 8;
      score += random() * 4;
      return { t, score, asked };
    })
    .sort((a, b) => b.score - a.score);

  // Leave out what this screen already showed, unless that leaves too few
  const fresh = scored.filter(({ t }) => !shownHere.has(sameText(t.title)));
  const pool = fresh.length >= count ? fresh : scored;

  const picked: typeof scored = [];
  const perCategory = new Map<CategoryKey, number>();
  for (const entry of pool) {
    if (picked.length >= count) break;
    const n = perCategory.get(entry.t.category) ?? 0;
    if (n >= MAX_PER_CATEGORY) continue;
    perCategory.set(entry.t.category, n + 1);
    picked.push(entry);
  }
  for (const entry of pool) {
    if (picked.length >= count) break;
    if (!picked.includes(entry)) picked.push(entry);
  }
  // Every template is already saved: suggest some anyway rather than nothing
  if (picked.length === 0) {
    picked.push(
      ...getTemplates()
        .filter(inSeason)
        .sort(() => random() - 0.5)
        .slice(0, count)
        .map((t) => ({ t, score: 0, asked: 0 }))
    );
  }

  const last = wishes[wishes.length - 1];
  const understood =
    !last ||
    ((last.signals > 0 ||
      picked.some(({ t }) => last.words.some((w) => t.title.includes(w)))) &&
      picked.some(({ asked }) => asked > 0));

  const items = picked.map(({ t }) => toSuggestion(t));
  rememberShown(items.map((s) => s.title));
  return { items, understood };
}

export function toSuggestion(t: Template): AiSuggestion {
  return {
    title: t.title,
    kind: t.kind,
    category: t.category,
    setting: t.setting,
    placeQuery: t.place,
    location: t.region,
    todos: t.todos,
  };
}
