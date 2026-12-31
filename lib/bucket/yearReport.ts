/**
 * '한 해 돌아보기' 리포트: 장마다 판정 한 줄과 그림 하나.
 * 숫자는 buildYearRecap이 모은 해낸 기록과, 공간에서 사람마다 남긴 흔적(담기·하고 싶어요·댓글·반응)으로 센다.
 * 화면과 떼어 둔 순수 함수라 테스트할 수 있다.
 */
import { allRecordPhotos } from './reviews';
import { getCategory, type BucketItem, type RecordPhoto } from './types';
import type { YearRecap } from './yearRecap';

/** 공간 사람 (지금 멤버만. 나간 사람은 판정에 넣지 않는다) */
export type ReportPerson = {
  userId: string;
  name: string;
  isMe: boolean;
  avatarPath: string | null;
};

/** 공간에서 사람마다 남긴 흔적 (그해에 남긴 것만). 못 받았으면 null */
export type YearSocial = {
  /** 하고 싶어요 */
  wants: { user_id: string; item_id: string }[];
  /** 댓글과 반응 (항목·댓글에 남긴 이모지) */
  chats: { user_id: string }[];
};

export type StageKey = 'add' | 'cheer' | 'record' | 'mood';
export type RoleKey = StageKey | 'together';

/** 판정할 만큼 쌓였는지: 한 단계에서 모두 합쳐 이만큼은 있어야 누가 이끄는지 본다 */
export const MIN_STAGE_TOTAL = 3;
/** 공평한 몫(1/사람 수)의 이 배를 넘게 맡으면 그 단계를 이끈다 (둘이면 60%, 셋이면 40%) */
export const LEAD_FACTOR = 1.2;
/** 별점 궁합: 둘 다 별점을 준 기록이 이만큼은 있어야 */
export const MIN_MATCH_ITEMS = 3;
/** 가장 바빴던 달: 해낸 게 이만큼은 있어야 (하나둘이면 '바빴다'가 어색하다) */
export const MIN_MONTH_TOTAL = 3;
/** 단골 동네: 같은 동네를 이만큼은 가야 */
export const MIN_AREA_COUNT = 2;
/** 표지를 사진으로 깔려면 */
export const MIN_COVER_PHOTOS = 3;

export const STAGE_META: Record<StageKey, { label: string; what: string }> = {
  add: { label: '담기', what: '한 해 동안 담은 것' },
  cheer: { label: '맞장구', what: '다른 사람이 담은 것에 하고 싶어요' },
  record: { label: '기록', what: '별점·소감·사진을 남긴 것' },
  mood: { label: '분위기', what: '댓글과 반응' },
};

export const ROLE_META: Record<RoleKey, { name: string; line: string }> = {
  add: { name: '기획자', line: '가고 싶은 곳을 먼저 찾아와요' },
  cheer: { name: '맞장구 담당', line: '담기만 하면 하고 싶어요를 눌러요' },
  record: { name: '기록 담당', line: '다녀오면 꼭 남겨요' },
  mood: { name: '분위기 메이커', line: '댓글로 분위기를 띄워요' },
  together: { name: '든든한 동행', line: '어디든 같이 가요' },
};

/** 둘의 역할 조합 → 판정 (순서 없이: 'add+cheer'처럼 정렬해서 찾는다) */
const PAIR_TITLES: Record<string, { title: string; line: string }> = {
  'add+cheer': {
    title: '환상의 짝꿍',
    line: '하나가 담으면, 다른 하나가 바로 맞장구쳐요',
  },
  'add+record': {
    title: '꿈꾸고 남기는 사이',
    line: '하나는 찾아오고, 하나는 남겨요',
  },
  'add+mood': { title: '찾고 띄우는 사이', line: '하나는 찾고, 하나는 띄워요' },
  'cheer+record': {
    title: '일단 가는 사이',
    line: '고민은 짧게, 기록은 길게',
  },
  'cheer+mood': { title: '리액션 부자', line: '뭐든 반응이 빵빵해요' },
  'mood+record': {
    title: '수다스러운 기록가',
    line: '다녀와서 할 말이 많아요',
  },
  'add+add': {
    title: '붕어빵 사이',
    line: '둘 다 기획자라 담은 게 산더미예요',
  },
  'cheer+cheer': { title: '붕어빵 사이', line: '둘 다 하고 싶은 게 많아요' },
  'record+record': { title: '붕어빵 사이', line: '둘 다 기록을 꼼꼼히 남겨요' },
  'mood+mood': { title: '붕어빵 사이', line: '둘 다 수다쟁이예요' },
};
const EVEN = { title: '완벽한 반반', line: '뭐든 같이 해요' };
const LEAD_AND_FOLLOW = {
  title: '믿고 가는 사이',
  line: '하나가 이끌면, 다른 하나가 함께 가요',
};

export type ReportStage = {
  key: StageKey;
  /** 사람마다 센 수 (people 순서) */
  counts: number[];
  total: number;
  /** 이끄는 사람의 자리 (people 기준). 없으면 null */
  leader: number | null;
};

export type ReportRoles = {
  title: string;
  line: string;
  people: { person: ReportPerson; role: RoleKey; photo: ReportPhoto | null }[];
  /** 판정할 만큼 쌓인 단계만 */
  stages: ReportStage[];
};

export type ReportPhoto = {
  item: BucketItem;
  photo: RecordPhoto;
  /** 올린 사람 (모르면 null) */
  by: string | null;
};

export type ReportMonth = {
  /** 가장 많이 한 달들 (같으면 여럿) */
  months: number[];
  count: number;
  line: string;
  /** 1~12월에 해낸 수 */
  counts: number[];
  /** 그 달 사진 (최대 3장) */
  photos: ReportPhoto[];
  /** 달마다 한 장 (막대 위에) */
  monthPhotos: (ReportPhoto | null)[];
};

export type ReportBest = {
  item: BucketItem;
  heading: string;
  photo: ReportPhoto | null;
  /** 사람마다 남긴 소감 (최대 3개, 글이 있는 것만) */
  quotes: { person: ReportPerson; text: string }[];
  rating: number;
};

export type ReportArea = {
  name: string;
  count: number;
  line: string;
  bubbles: { name: string; count: number; photo: ReportPhoto | null }[];
};

export type ReportMatch = {
  percent: number;
  line: string;
  /** 셋 이상이면 가장 잘 맞는 둘 */
  pair: [ReportPerson, ReportPerson];
  same: number;
  near: number;
  far: number;
  /** 가장 다르게 본 곳 (다 같으면 null) */
  apart: {
    item: BucketItem;
    ratings: [number, number];
    photo: ReportPhoto | null;
  } | null;
};

export type ReportCardKey =
  'cover' | 'roles' | 'month' | 'best' | 'area' | 'match' | 'share';

export type YearReport = {
  year: number;
  total: number;
  days: number;
  places: number;
  /** 함께 쓰는 공간에서 다른 사람 (2명 공간의 상대). 없으면 null */
  partner: ReportPerson | null;
  /** 공간 사람 수 (나만 보기면 1) */
  headcount: number;
  coverPhotos: ReportPhoto[];
  roles: ReportRoles | null;
  month: ReportMonth | null;
  best: ReportBest | null;
  area: ReportArea | null;
  match: ReportMatch | null;
  share: {
    title: string;
    line: string;
    /** 네 칸 (사진이 모자라면 사진 없는 기록) */
    tiles: { item: BucketItem; photo: ReportPhoto | null }[];
  };
  cards: ReportCardKey[];
};

const inYear = (iso: string | null | undefined, year: number) =>
  Boolean(iso) && iso!.startsWith(`${year}-`);

const photoKey = (p: RecordPhoto) => p.path ?? p.uri ?? '';

/** 사진 나눠 주기: 한 사진을 두 장에 쓰지 않는다 */
class PhotoPool {
  private used = new Set<string>();
  constructor(private all: ReportPhoto[]) {}
  get size() {
    return this.all.length;
  }
  /** 조건에 맞는 안 쓴 사진 하나를 쓴다 */
  take(filter: (p: ReportPhoto) => boolean = () => true): ReportPhoto | null {
    const found = this.all.find(
      (p) => !this.used.has(photoKey(p.photo)) && filter(p)
    );
    if (found) this.used.add(photoKey(found.photo));
    return found ?? null;
  }
  takeMany(n: number, filter?: (p: ReportPhoto) => boolean) {
    const out: ReportPhoto[] = [];
    for (let i = 0; i < n; i++) {
      // 항목마다 한 장씩 먼저 (같은 날 사진만 몰리지 않게)
      const items = new Set(out.map((p) => p.item.id));
      const next =
        this.take((p) => !items.has(p.item.id) && (filter?.(p) ?? true)) ??
        this.take(filter);
      if (!next) break;
      out.push(next);
    }
    return out;
  }
  /** 남은 사진 (표지는 모자라면 쓴 사진을 다시 써도 된다) */
  rest(n: number) {
    const fresh = this.all.filter((p) => !this.used.has(photoKey(p.photo)));
    const reuse = this.all.filter((p) => this.used.has(photoKey(p.photo)));
    return [...fresh, ...reuse].slice(0, n);
  }
}

/** 별점이 높은 기록의 사진부터 (같으면 최근) */
function photoPool(items: BucketItem[]): ReportPhoto[] {
  return [...items]
    .sort(
      (a, b) =>
        (b.done?.rating ?? 0) - (a.done?.rating ?? 0) ||
        b.done!.date.localeCompare(a.done!.date)
    )
    .flatMap((item) =>
      allRecordPhotos(item).map((p) => ({
        item,
        photo: { uri: p.uri, path: p.path },
        by: p.by,
      }))
    );
}

/** 이 사람이 이 기록에 남긴 별점 (나만 보기는 기록 별점) */
function ratingOf(item: BucketItem, userId: string, solo: boolean) {
  if (solo) return item.done?.rating || null;
  const r = item.reviews?.find((x) => x.userId === userId);
  return r?.rating ?? null;
}

function recorded(item: BucketItem, userId: string) {
  const r = item.reviews?.find((x) => x.userId === userId);
  if (!r) return false;
  return Boolean(r.rating || r.review.trim() || r.photos?.length);
}

const MONTH_LINES = [
  '새해부터 부지런했어요',
  '추위도 우리를 못 말렸어요',
  '봄바람이 불었어요',
  '꽃 피는 줄 알고 바빴어요',
  '날이 좋아서 바빴어요',
  '여름 오기 전에 부지런했어요',
  '더위도 우리를 못 말렸어요',
  '한여름에 제일 신났어요',
  '선선해지자마자 나갔어요',
  '가을을 제대로 즐겼어요',
  '겨울 오기 전에 바빴어요',
  '한 해 끝을 화려하게 보냈어요',
];

/** '4월', '4월과 11월', '4월, 7월, 11월' */
export function monthList(months: number[]) {
  const names = months.map((m) => `${m}월`);
  if (names.length <= 1) return names.join('');
  if (names.length === 2) return `${names[0]}과 ${names[1]}`;
  return names.join(', ');
}

function buildRoles(
  people: ReportPerson[],
  allItems: BucketItem[],
  done: BucketItem[],
  social: YearSocial | null,
  year: number,
  pool: PhotoPool
): ReportRoles | null {
  const n = people.length;
  if (n < 2) return null;
  const idx = new Map(people.map((p, i) => [p.userId, i]));
  const zero = () => people.map(() => 0);
  const creator = new Map(allItems.map((it) => [it.id, it.createdBy ?? null]));

  const add = zero();
  for (const it of allItems) {
    const at = it.createdBy ? idx.get(it.createdBy) : undefined;
    if (at !== undefined && inYear(it.createdAt, year)) add[at] += 1;
  }
  const record = zero();
  for (const it of done) {
    people.forEach((p, i) => {
      if (recorded(it, p.userId)) record[i] += 1;
    });
  }
  const raw: [StageKey, number[]][] = [
    ['add', add],
    ['record', record],
  ];
  if (social) {
    const cheer = zero();
    for (const w of social.wants) {
      const at = idx.get(w.user_id);
      // 내가 담은 것에 누른 건 맞장구가 아니다
      if (at !== undefined && creator.get(w.item_id) !== w.user_id)
        cheer[at] += 1;
    }
    const mood = zero();
    for (const c of social.chats) {
      const at = idx.get(c.user_id);
      if (at !== undefined) mood[at] += 1;
    }
    raw.splice(1, 0, ['cheer', cheer]);
    raw.push(['mood', mood]);
  }

  const lead = LEAD_FACTOR / n;
  const stages: ReportStage[] = raw
    .map(([key, counts]) => {
      const total = counts.reduce((a, b) => a + b, 0);
      let leader: number | null = null;
      counts.forEach((c, i) => {
        if (c / total > lead && (leader === null || c > counts[leader]))
          leader = i;
      });
      return { key, counts, total, leader };
    })
    .filter((s) => s.total >= MIN_STAGE_TOTAL);
  // 두 단계는 쌓여야 누가 무엇을 이끄는지 말할 수 있다
  if (stages.length < 2) return null;

  // 사람마다 가장 크게 이끄는 단계 하나
  const roles: RoleKey[] = people.map((_, i) => {
    let best: ReportStage | null = null;
    for (const s of stages) {
      if (s.leader !== i) continue;
      if (!best || s.counts[i] / s.total > best.counts[i] / best.total)
        best = s;
    }
    return best?.key ?? 'together';
  });

  let title: { title: string; line: string };
  if (n === 2) {
    const [a, b] = roles;
    if (a === 'together' && b === 'together') title = EVEN;
    else if (a === 'together' || b === 'together') title = LEAD_AND_FOLLOW;
    else title = PAIR_TITLES[[a, b].sort().join('+')] ?? EVEN;
  } else {
    const counts = new Map<RoleKey, number>();
    for (const r of roles) counts.set(r, (counts.get(r) ?? 0) + 1);
    const top = [...counts].sort((x, y) => y[1] - x[1])[0];
    const distinct = [...counts.keys()].filter((r) => r !== 'together').length;
    if (distinct >= 3)
      title = { title: '손발 척척 팀', line: '저마다 맡은 게 달라요' };
    else if (top[0] !== 'together' && top[1] > n / 2)
      title = {
        title: `${ROLE_META[top[0]].name} 천국`,
        line: `${n}명 중 ${top[1]}명이 ${ROLE_META[top[0]].name}예요`,
      };
    else title = { title: '든든한 한 팀', line: '다 같이 움직여요' };
  }

  return {
    ...title,
    stages,
    people: people.map((person, i) => ({
      person,
      role: roles[i],
      photo: pool.take((p) => p.by === person.userId),
    })),
  };
}

function buildMonth(done: BucketItem[], pool: PhotoPool): ReportMonth | null {
  if (done.length < MIN_MONTH_TOTAL) return null;
  const counts = Array.from({ length: 12 }, () => 0);
  for (const it of done) counts[Number(it.done!.date.slice(5, 7)) - 1] += 1;
  const count = Math.max(...counts);
  const months = counts.flatMap((c, i) => (c === count ? [i + 1] : []));
  // 모든 달이 하나씩이면 '바빴던 달'이 없다
  if (months.length > 4) return null;
  const inMonth = (m: number) => (p: ReportPhoto) =>
    Number(p.item.done!.date.slice(5, 7)) === m;
  const photos = pool.takeMany(3, (p) => months.some((m) => inMonth(m)(p)));
  const monthPhotos = counts.map((c, i) =>
    c > 0 ? pool.take(inMonth(i + 1)) : null
  );
  return {
    months,
    count,
    counts,
    line:
      months.length === 1
        ? MONTH_LINES[months[0] - 1]
        : `${count}개씩 해냈어요`,
    photos,
    monthPhotos,
  };
}

function buildBest(
  done: BucketItem[],
  people: ReportPerson[],
  solo: boolean,
  pool: PhotoPool
): ReportBest | null {
  const scored = done
    .map((item) => {
      const ratings = solo
        ? [item.done!.rating].filter((r) => r > 0)
        : people
            .map((p) => ratingOf(item, p.userId, false))
            .filter((r): r is number => r !== null && r > 0);
      const avg = ratings.length
        ? ratings.reduce((a, b) => a + b, 0) / ratings.length
        : 0;
      return { item, ratings, avg };
    })
    .filter((s) => s.avg > 0)
    .sort(
      (a, b) =>
        b.avg - a.avg ||
        b.ratings.length - a.ratings.length ||
        // 같으면 사진이 있는 날을 (장을 사진으로 채울 수 있게)
        Number(allRecordPhotos(b.item).length > 0) -
          Number(allRecordPhotos(a.item).length > 0) ||
        b.item.done!.date.localeCompare(a.item.done!.date)
    );
  const top = scored[0];
  if (!top) return null;
  const allFive =
    top.ratings.length >= 2 &&
    top.ratings.length === people.length &&
    top.ratings.every((r) => r === 5);
  const heading = allFive
    ? people.length === 2
      ? '둘 다 별 다섯 개를 준 날'
      : '다 같이 별 다섯 개를 준 날'
    : '한 해 최고의 날';
  const quotes = solo
    ? top.item.done!.review.trim()
      ? [{ person: people[0], text: top.item.done!.review.trim() }]
      : []
    : people.flatMap((person) => {
        const text = top.item.reviews
          ?.find((r) => r.userId === person.userId)
          ?.review.trim();
        return text ? [{ person, text }] : [];
      });
  return {
    item: top.item,
    heading,
    rating: Math.round(top.avg),
    quotes: quotes.slice(0, 3),
    photo: pool.take((p) => p.item.id === top.item.id),
  };
}

function areaOf(item: BucketItem): string | null {
  const text = (item.place?.address ?? item.location).trim();
  if (!text) return null;
  const parts = text.split(/\s+/);
  // '서울 마포구' → '마포구' (시·도 이름은 길어서 뺀다. 한 단어면 그대로)
  return parts.length >= 2 ? parts[1] : parts[0];
}

function buildArea(done: BucketItem[], pool: PhotoPool): ReportArea | null {
  const byArea = new Map<string, BucketItem[]>();
  for (const it of done) {
    const a = areaOf(it);
    if (a) byArea.set(a, [...(byArea.get(a) ?? []), it]);
  }
  const sorted = [...byArea].sort((a, b) => b[1].length - a[1].length);
  const top = sorted[0];
  if (!top || top[1].length < MIN_AREA_COUNT) return null;
  // 1등과 같은 수인 동네가 있으면 단골이라 하기 어렵다
  if (sorted[1] && sorted[1][1].length === top[1].length) return null;
  const count = top[1].length;
  return {
    name: top[0],
    count,
    line: count >= 3 ? `${count}번이나 갔어요` : '두 번이나 갔어요',
    bubbles: sorted.slice(0, 8).map(([name, items]) => ({
      name,
      count: items.length,
      photo: pool.take((p) => items.includes(p.item)),
    })),
  };
}

function buildMatch(
  done: BucketItem[],
  people: ReportPerson[],
  pool: PhotoPool
): ReportMatch | null {
  if (people.length < 2) return null;
  let best: {
    pair: [ReportPerson, ReportPerson];
    diffs: { item: BucketItem; a: number; b: number }[];
    percent: number;
  } | null = null;
  for (let i = 0; i < people.length; i++) {
    for (let j = i + 1; j < people.length; j++) {
      const diffs = done.flatMap((item) => {
        const a = ratingOf(item, people[i].userId, false);
        const b = ratingOf(item, people[j].userId, false);
        return a && b ? [{ item, a, b }] : [];
      });
      if (diffs.length < MIN_MATCH_ITEMS) continue;
      const avg =
        diffs.reduce((s, d) => s + Math.abs(d.a - d.b), 0) / diffs.length;
      const percent = Math.round(100 - (avg / 4) * 100);
      if (!best || percent > best.percent)
        best = { pair: [people[i], people[j]], diffs, percent };
    }
  }
  if (!best) return null;
  const gap = (d: { a: number; b: number }) => Math.abs(d.a - d.b);
  const same = best.diffs.filter((d) => gap(d) === 0).length;
  const near = best.diffs.filter((d) => gap(d) === 1).length;
  const far = best.diffs.length - same - near;
  const widest = [...best.diffs].sort((x, y) => gap(y) - gap(x))[0];
  const apart =
    gap(widest) > 0
      ? {
          item: widest.item,
          ratings: [widest.a, widest.b] as [number, number],
          photo: pool.take((p) => p.item.id === widest.item.id),
        }
      : null;
  const line =
    same === best.diffs.length
      ? '별점이 늘 똑같았어요'
      : far === 0
        ? '거의 늘 비슷하게 봤어요'
        : `${getCategory(widest.item.category).label}에서 의견이 갈렸어요`;
  return {
    percent: best.percent,
    line,
    pair: best.pair,
    same,
    near,
    far,
    apart,
  };
}

export function buildYearReport({
  recap,
  allItems,
  people,
  social,
  solo,
}: {
  recap: YearRecap;
  /** 공간의 모든 항목 (담은 사람을 세려고. 해내지 않은 것도) */
  allItems: BucketItem[];
  /** 나를 맨 앞에. 나만 보기면 나 하나 */
  people: ReportPerson[];
  social: YearSocial | null;
  solo: boolean;
}): YearReport {
  const done = recap.items;
  const pool = new PhotoPool(photoPool(done));

  // 그림 자리가 좁은 장부터 사진을 고른다 (표지는 남은 것으로)
  const best = buildBest(done, people, solo, pool);
  const shareTiles = pool.takeMany(4);
  const month = buildMonth(done, pool);
  const roles = solo
    ? null
    : buildRoles(people, allItems, done, social, recap.year, pool);
  const match = solo ? null : buildMatch(done, people, pool);
  const area = buildArea(done, pool);
  const coverPhotos = pool.size >= MIN_COVER_PHOTOS ? pool.rest(8) : [];

  // 사진이 모자란 네컷 칸은 사진 없는 기록으로 채운다
  const tiles: { item: BucketItem; photo: ReportPhoto | null }[] =
    shareTiles.map((p) => ({ item: p.item, photo: p }));
  for (const item of [...done].reverse()) {
    if (tiles.length >= 4) break;
    if (!tiles.some((t) => t.item.id === item.id))
      tiles.push({ item, photo: null });
  }

  const partner = people.length === 2 ? people.find((p) => !p.isMe)! : null;
  const share = roles
    ? { title: roles.title, line: roles.line }
    : solo
      ? { title: '잘 해낸 한 해', line: `${recap.total}개를 해냈어요` }
      : {
          title: '함께라서 즐거웠어요',
          line: `${recap.total}개를 함께 해냈어요`,
        };

  const cards: ReportCardKey[] = ['cover'];
  if (roles) cards.push('roles');
  if (month) cards.push('month');
  if (best) cards.push('best');
  if (area) cards.push('area');
  if (match) cards.push('match');
  cards.push('share');

  return {
    year: recap.year,
    total: recap.total,
    days: recap.days,
    places: new Set(done.map(areaOf).filter(Boolean)).size,
    partner,
    headcount: people.length,
    coverPhotos,
    roles,
    month,
    best,
    area,
    match,
    share: { ...share, tiles },
    cards,
  };
}
