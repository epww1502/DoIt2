import { SUGGESTION_TEMPLATES } from '@/constants/suggestionTemplates';
import {
  classifyTitle,
  fillLocally,
  splitLocally,
} from '@/lib/bucket/localDraft';
import {
  activeOccasions,
  getTemplates,
  parseTemplate,
  pickTemplates,
  readRequest,
  resetShown,
  SEASON_COLLECTIONS,
  seasonPicks,
} from '@/lib/bucket/templates';

/** Same sequence every run */
function seeded(seed = 1) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12);

beforeEach(() => resetShown());

describe('템플릿 데이터', () => {
  it('300개가 넘고, 모든 줄의 태그를 읽을 수 있다', () => {
    expect(SUGGESTION_TEMPLATES.length).toBeGreaterThanOrEqual(300);
    expect(() => SUGGESTION_TEMPLATES.map(parseTemplate)).not.toThrow();
  });

  it('이름은 40자, 할 것은 2~5개·30자 이하이고 이름이 겹치지 않는다', () => {
    const titles = new Set<string>();
    for (const t of getTemplates()) {
      expect(t.title.length).toBeLessThanOrEqual(40);
      expect(t.todos.length).toBeGreaterThanOrEqual(2);
      expect(t.todos.length).toBeLessThanOrEqual(5);
      for (const todo of t.todos) expect(todo.length).toBeLessThanOrEqual(30);
      const key = t.title.replace(/\s+/g, '');
      expect(titles.has(key)).toBe(false);
      titles.add(key);
    }
  });

  it('계절마다 고를 게 충분하다', () => {
    for (let month = 1; month <= 12; month++) {
      const fits = getTemplates().filter(
        (t) => t.months.length === 0 || t.months.includes(month)
      );
      expect(fits.length).toBeGreaterThan(150);
    }
  });

  it('모르는 태그는 막는다', () => {
    expect(() =>
      parseTemplate(['이름', 'food', 'in $1 e1 rain short sunny', 'a|b'])
    ).toThrow('unknown tag');
    expect(() =>
      parseTemplate(['이름', 'food', 'in $1 e1 short', 'a|b'])
    ).toThrow('missing weather');
  });
});

describe('날짜', () => {
  it('크리스마스·연말·벚꽃·추석을 그 무렵에 알아본다', () => {
    expect(activeOccasions(at(2026, 12, 19))).toEqual(
      new Set(['xmas', 'yearend', 'firstsnow'])
    );
    expect(activeOccasions(at(2027, 4, 2)).has('cherry')).toBe(true);
    expect(activeOccasions(at(2027, 9, 1)).has('chuseok')).toBe(true);
    expect(activeOccasions(at(2027, 6, 1)).has('chuseok')).toBe(false);
    // 새해 창은 해를 넘긴다
    expect(activeOccasions(at(2027, 1, 3)).has('newyear')).toBe(true);
  });
});

describe('템플릿 추천', () => {
  it('언제나 5개를 주고, 담아 둔 것은 빼며, 지금 계절에 맞는 것을 고른다', () => {
    const { items } = pickTemplates({
      existing: ['크리스마스 트리 꾸미기'],
      together: true,
      now: at(2026, 12, 19),
      random: seeded(),
    });
    expect(items).toHaveLength(5);
    expect(items.map((i) => i.title)).not.toContain('크리스마스 트리 꾸미기');
    const byTitle = new Map(getTemplates().map((t) => [t.title, t]));
    for (const item of items) {
      const t = byTitle.get(item.title)!;
      expect(t.months.length === 0 || t.months.includes(12)).toBe(true);
    }
  });

  it('행사 날짜가 지나면 그 행사 추천은 빼고, 직접 찾을 때만 보여 준다', () => {
    const xmas = new Set(
      getTemplates()
        // 크리스마스에만 묶인 것 (연말에도 묶인 건 26일에도 나와도 된다)
        .filter(
          (t) =>
            t.occasions.length > 0 && t.occasions.every((o) => o === 'xmas')
        )
        .map((t) => t.title)
    );
    expect(xmas.size).toBeGreaterThan(0);
    for (let i = 0; i < 20; i++) {
      const { items } = pickTemplates({
        existing: [],
        together: true,
        now: at(2026, 12, 26),
        count: 40,
        random: seeded(i + 1),
      });
      expect(items.filter((it) => xmas.has(it.title))).toEqual([]);
    }
    const asked = pickTemplates({
      existing: [],
      requests: ['크리스마스에 할 거'],
      together: true,
      now: at(2026, 12, 26),
      random: seeded(),
    });
    expect(asked.items.some((it) => xmas.has(it.title))).toBe(true);
  });

  it('한 카테고리에서 2개까지만 고른다', () => {
    const { items } = pickTemplates({
      existing: [],
      together: false,
      now: at(2027, 7, 20),
      random: seeded(3),
    });
    const counts = new Map<string, number>();
    for (const i of items)
      counts.set(i.category, (counts.get(i.category) ?? 0) + 1);
    expect(Math.max(...counts.values())).toBeLessThanOrEqual(2);
  });

  it('다시 받으면 이번 화면에서 보여준 것과 겹치지 않는다', () => {
    const base = {
      existing: [],
      together: true,
      now: at(2027, 5, 10),
      random: seeded(5),
    };
    const first = pickTemplates(base).items.map((i) => i.title);
    const second = pickTemplates({ ...base, shown: first }).items.map(
      (i) => i.title
    );
    expect(second.filter((t) => first.includes(t))).toEqual([]);
  });

  it('부모님·비 오는 날이라고 하면 실내에서 가족과 할 것을 준다', () => {
    const { items, understood } = pickTemplates({
      existing: [],
      requests: ['비 오는 날 부모님이랑'],
      together: true,
      now: at(2027, 7, 10),
      random: seeded(7),
    });
    expect(understood).toBe(true);
    const byTitle = new Map(getTemplates().map((t) => [t.title, t]));
    for (const item of items) {
      const t = byTitle.get(item.title)!;
      expect(t.setting).toBe('indoor');
      expect(t.companions.length === 0 || t.companions.includes('family')).toBe(
        true
      );
    }
  });

  it('지역을 말하면 그 지역 것을 앞에 둔다', () => {
    const { items } = pickTemplates({
      existing: [],
      requests: ['제주에서 할 만한 거'],
      together: true,
      now: at(2027, 5, 10),
      random: seeded(9),
    });
    expect(items[0].location).toContain('제주');
  });

  it('알아들을 수 없는 말이면 understood가 false다 (AI를 보여 줄 때)', () => {
    const result = pickTemplates({
      existing: [],
      requests: ['ㅋㅋㅋㅋ 흠냐'],
      together: false,
      now: at(2027, 5, 10),
      random: seeded(),
    });
    expect(result.understood).toBe(false);
    // 그래도 빈손으로 돌려보내지 않는다
    expect(result.items).toHaveLength(5);
  });

  it('템플릿을 다 담아 뒀어도 무언가 준다', () => {
    const all = getTemplates().map((t) => t.title);
    expect(
      pickTemplates({ existing: all, together: true, random: seeded() }).items
        .length
    ).toBeGreaterThan(0);
  });

  it('요청에서 동반자·비용·지역을 읽는다', () => {
    const wish = readRequest('저렴하게 친구들이랑 부산 당일치기');
    expect(wish.cost).toBe('low');
    expect([...wish.companions]).toEqual(['friends']);
    expect(wish.regions).toEqual(['부산']);
    expect(wish.durations.has('day')).toBe(true);
  });
});

describe('AI 없이 채우기·나누기', () => {
  it('이름의 낱말로 카테고리와 실내외를 고른다', () => {
    expect(classifyTitle('성수동 파스타 맛집 가기')).toEqual({
      kind: 'place',
      category: 'food',
      setting: 'indoor',
    });
    expect(classifyTitle('한강에서 러닝하기')).toEqual({
      kind: 'activity',
      category: 'exercise',
      setting: 'outdoor',
    });
    expect(classifyTitle('딸기 케이크 만들기')?.category).toBe('cook');
    expect(classifyTitle('ㅇㅇ')).toBeNull();
  });

  it('템플릿과 같은 이름이면 그 할 것과 지역을 쓴다', () => {
    const fill = fillLocally('진해 군항제 가기', [], 7);
    expect(fill.matched).toBe(true);
    expect(fill.cls?.category).toBe('trip');
    expect(fill.location).toBe('경남 창원');
    expect(fill.todos[0]).toBe('올해 축제 일정 확인하기');
  });

  it('모르는 이름이면 기본 할 것을 넣고, 이미 있는 할 것과 남은 자리를 지킨다', () => {
    const fill = fillLocally('제주도 여행', ['날짜 정하기'], 2);
    expect(fill.location).toBe('제주도');
    expect(fill.todos).toEqual(['교통편 알아보기', '숙소나 동선 정하기']);
    const unknown = fillLocally('뭔가 하기', [], 5);
    expect(unknown.matched).toBe(false);
    expect(unknown.cls).toBeNull();
  });

  it('쉼표·그리고·랑·줄바꿈으로 나누고 말투를 다듬는다', () => {
    const { drafts, weak } = splitLocally(
      '부산 바다 보러 가자, 요트 타기 그리고 경주 불국사 가기\n엄마랑 온천 여행'
    );
    expect(drafts.map((d) => d.title)).toEqual([
      '부산 바다 보러 가기',
      '요트 타기',
      '경주 불국사 가기',
      '엄마랑 온천 여행',
    ]);
    expect(drafts[1].category).toBe('activity');
    expect(weak).toBe(false);
  });

  it('나누지 못하거나 모르는 것이 섞이면 weak다', () => {
    expect(splitLocally('ㅁㄴㅇㄹ, 요트 타기').weak).toBe(true);
    expect(splitLocally('').weak).toBe(true);
  });
});

describe('계절 모음', () => {
  /** A moment given in Korean time, whatever zone the test runs in */
  const kst = (text: string) => new Date(`${text}+09:00`);
  const keys = (text: string) =>
    seasonPicks([], kst(text)).map((s) => s.collection.key);

  it('한국 날짜로 12월 1~25일은 크리스마스, 15~31일은 연말·새해, 12월 29일~1월 3일은 새해, 그 뒤에는 사라진다', () => {
    expect(keys('2026-11-30T23:59:59')).toEqual([]);
    expect(keys('2026-12-01T00:00:00')).toEqual(['xmas']);
    expect(keys('2026-12-14T23:59:59')).toEqual(['xmas']);
    expect(keys('2026-12-19T12:00:00')).toEqual(['xmas', 'yearend']);
    expect(keys('2026-12-25T23:59:59')).toEqual(['xmas', 'yearend']);
    expect(keys('2026-12-26T00:00:00')).toEqual(['yearend']);
    expect(keys('2026-12-29T00:00:00')).toEqual(['newyear', 'yearend']);
    expect(keys('2026-12-31T23:59:59')).toEqual(['newyear', 'yearend']);
    expect(keys('2027-01-01T00:00:00')).toEqual(['newyear']);
    expect(keys('2027-01-03T23:59:59')).toEqual(['newyear']);
    expect(keys('2027-01-04T00:00:00')).toEqual([]);
  });

  it('모음마다 고를 게 충분하고, 그 때에 맞는 것만 있으며, 서로 겹치지 않는다', () => {
    const picks = seasonPicks([], kst('2026-12-19T12:00:00'));
    const byTitle = new Map(getTemplates().map((t) => [t.title, t]));
    for (const { collection, items } of picks) {
      expect(items.length).toBeGreaterThanOrEqual(12);
      for (const item of items) {
        expect(
          byTitle
            .get(item.title)!
            .occasions.some((o) => collection.occasions.includes(o))
        ).toBe(true);
      }
    }
    const titles = picks.flatMap((p) => p.items.map((i) => i.title));
    expect(new Set(titles).size).toBe(titles.length);
  });

  it('담아 둔 것은 빼고(띄어쓰기가 달라도), 다 담았으면 모음을 숨긴다', () => {
    const now = kst('2026-12-10T12:00:00');
    const [xmas] = seasonPicks([], now);
    const left = seasonPicks(['크리스마스트리 꾸미기'], now)[0];
    expect(left.items).toHaveLength(xmas.items.length - 1);
    expect(
      seasonPicks(
        xmas.items.map((i) => i.title),
        now
      )
    ).toEqual([]);
  });

  it('해를 넘기는 다른 계절도 표에 한 줄 넣으면 된다', () => {
    const winter = {
      ...SEASON_COLLECTIONS[0],
      from: [12, 20] as [number, number],
      to: [1, 10] as [number, number],
    };
    const on = (text: string) => seasonPicks([], kst(text), [winter]).length;
    expect(on('2026-12-19T12:00:00')).toBe(0);
    expect(on('2026-12-20T00:00:00')).toBe(1);
    expect(on('2027-01-10T23:00:00')).toBe(1);
    expect(on('2027-01-11T00:00:00')).toBe(0);
  });

  it('모음에 있는 것도 말로 찾으면 추천에 나온다', () => {
    const now = kst('2026-12-19T12:00:00');
    const inSeason = new Set(seasonPicks([], now)[0].items.map((i) => i.title));
    const { items } = pickTemplates({
      existing: [],
      requests: ['크리스마스에 할 것'],
      together: true,
      now,
      random: seeded(),
    });
    expect(items.filter((i) => inSeason.has(i.title)).length).toBeGreaterThan(
      2
    );
  });
});
