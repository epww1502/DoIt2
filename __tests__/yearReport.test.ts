import type { BucketItem, ItemReview } from '@/lib/bucket/types';
import { buildYearRecap } from '@/lib/bucket/yearRecap';
import {
  buildYearReport,
  monthList,
  type ReportPerson,
  type YearSocial,
} from '@/lib/bucket/yearReport';

const ME: ReportPerson = {
  userId: 'me',
  name: '나',
  isMe: true,
  avatarPath: null,
};
const SKY: ReportPerson = {
  userId: 'sky',
  name: '하늘',
  isMe: false,
  avatarPath: null,
};
const SEA: ReportPerson = {
  userId: 'sea',
  name: '바다',
  isMe: false,
  avatarPath: null,
};

let n = 0;
function review(
  userId: string,
  rating: number | null,
  text = '',
  photos = 0
): ItemReview {
  return {
    userId,
    rating,
    review: text,
    updatedAt: '2026-10-25T00:00:00Z',
    photos: Array.from({ length: photos }, (_, i) => ({
      uri: null,
      path: `p/${userId}/${n}-${i}`,
    })),
  };
}

function item(o: Partial<BucketItem> & { date?: string } = {}): BucketItem {
  n += 1;
  const { date, ...rest } = o;
  return {
    id: `item-${n}`,
    kind: 'place',
    title: `기록 ${n}`,
    category: 'food',
    setting: 'outdoor',
    location: '',
    place: null,
    memo: '',
    createdAt: '2026-01-01T00:00:00Z',
    createdBy: 'me',
    done: date ? { date, rating: 4, review: '', photoUri: null } : null,
    reviews: [],
    ...rest,
  };
}

function report(
  items: BucketItem[],
  people: ReportPerson[],
  social: YearSocial | null = { wants: [], chats: [] }
) {
  const recap = buildYearRecap(
    items.filter((i) => i.done),
    2026
  )!;
  return buildYearReport({
    recap,
    allItems: items,
    people,
    social,
    solo: people.length === 1,
  });
}

describe('buildYearReport roles', () => {
  it('pairs a planner with a cheerleader', () => {
    const items = [
      ...Array.from({ length: 6 }, () =>
        item({
          date: '2026-04-05',
          reviews: [review('me', 5), review('sky', 5)],
        })
      ),
      item({ createdBy: 'sky' }),
      item({ createdBy: 'sky' }),
    ];
    const wants = items
      .filter((i) => i.createdBy === 'me')
      .slice(0, 5)
      .map((i) => ({ user_id: 'sky', item_id: i.id }));
    const r = report(items, [ME, SKY], { wants, chats: [] });
    expect(r.roles?.people.map((p) => p.role)).toEqual(['add', 'cheer']);
    expect(r.roles?.title).toBe('환상의 짝꿍');
    expect(r.cards).toContain('roles');
  });

  it('does not count wants on your own items as cheering', () => {
    const items = Array.from({ length: 4 }, () =>
      item({ date: '2026-04-05', reviews: [review('me', 5), review('sky', 5)] })
    );
    const wants = items.map((i) => ({ user_id: 'me', item_id: i.id }));
    const r = report(items, [ME, SKY], { wants, chats: [] });
    expect(r.roles?.stages.find((s) => s.key === 'cheer')).toBeUndefined();
  });

  it('calls an even pair 완벽한 반반', () => {
    const items = [
      ...Array.from({ length: 2 }, () =>
        item({
          date: '2026-05-01',
          reviews: [review('me', 4), review('sky', 4)],
        })
      ),
      ...Array.from({ length: 2 }, () =>
        item({
          createdBy: 'sky',
          date: '2026-05-02',
          reviews: [review('me', 4), review('sky', 4)],
        })
      ),
    ];
    const r = report(items, [ME, SKY]);
    expect(r.roles?.title).toBe('완벽한 반반');
    expect(r.roles?.people.every((p) => p.role === 'together')).toBe(true);
  });

  it('uses the 1.2x fair share for three people', () => {
    // 10개 중 4개(40%)는 셋일 때 이끄는 몫이 아니고, 5개(50%)는 이끈다
    const items = [
      ...Array.from({ length: 5 }, () =>
        item({
          date: '2026-06-01',
          reviews: [review('me', 4), review('sky', 4), review('sea', 4)],
        })
      ),
      ...Array.from({ length: 3 }, () => item({ createdBy: 'sky' })),
      ...Array.from({ length: 2 }, () => item({ createdBy: 'sea' })),
    ];
    const r = report(items, [ME, SKY, SEA]);
    const add = r.roles!.stages.find((s) => s.key === 'add')!;
    expect(add.counts).toEqual([5, 3, 2]);
    expect(add.leader).toBe(0);
    expect(r.roles!.people[0].role).toBe('add');
  });

  it('skips roles without enough records, and for solo spaces', () => {
    const few = [item({ date: '2026-04-05', reviews: [review('me', 5)] })];
    expect(report(few, [ME, SKY]).roles).toBeNull();
    const solo = Array.from({ length: 5 }, () => item({ date: '2026-04-05' }));
    const r = report(solo, [ME], null);
    expect(r.roles).toBeNull();
    expect(r.match).toBeNull();
    expect(r.cards).toEqual(['cover', 'month', 'best', 'share']);
  });

  it('works with only add and record when social data failed', () => {
    const items = Array.from({ length: 4 }, () =>
      item({ date: '2026-04-05', reviews: [review('me', 5), review('sky', 5)] })
    );
    const r = report(items, [ME, SKY], null);
    expect(r.roles?.stages.map((s) => s.key)).toEqual(['add', 'record']);
  });
});

describe('buildYearReport month', () => {
  it('lists tied months', () => {
    const items = [
      item({ date: '2026-04-01' }),
      item({ date: '2026-04-02' }),
      item({ date: '2026-11-01' }),
      item({ date: '2026-11-02' }),
      item({ date: '2026-01-02' }),
    ];
    const r = report(items, [ME], null);
    expect(r.month?.months).toEqual([4, 11]);
    expect(r.month?.line).toBe('2개씩 해냈어요');
    expect(monthList([4, 11])).toBe('4월과 11월');
  });

  it('needs at least three records', () => {
    const r = report(
      [item({ date: '2026-04-01' }), item({ date: '2026-04-02' })],
      [ME],
      null
    );
    expect(r.month).toBeNull();
  });
});

describe('buildYearReport match and best', () => {
  it('scores rating agreement and finds where we disagreed', () => {
    const items = [
      item({
        date: '2026-03-01',
        reviews: [review('me', 5), review('sky', 5)],
      }),
      item({
        date: '2026-03-02',
        reviews: [review('me', 4), review('sky', 4)],
      }),
      item({
        date: '2026-03-03',
        reviews: [review('me', 5), review('sky', 2)],
        category: 'food',
      }),
    ];
    const r = report(items, [ME, SKY]);
    expect(r.match?.same).toBe(2);
    expect(r.match?.far).toBe(1);
    expect(r.match?.percent).toBe(75);
    expect(r.match?.apart?.ratings).toEqual([5, 2]);
  });

  it('picks the day both gave five stars, with each quote', () => {
    const items = [
      item({
        date: '2026-03-01',
        reviews: [review('me', 4), review('sky', 5)],
      }),
      item({
        date: '2026-04-05',
        title: '경주 벚꽃',
        reviews: [review('me', 5, '꽃비 최고'), review('sky', 5, '또 오자')],
      }),
    ];
    const r = report(items, [ME, SKY]);
    expect(r.best?.item.title).toBe('경주 벚꽃');
    expect(r.best?.heading).toBe('둘 다 별 다섯 개를 준 날');
    expect(r.best?.quotes.map((q) => q.text)).toEqual(['꽃비 최고', '또 오자']);
  });
});

describe('buildYearReport photos', () => {
  it('never uses one photo on two cards (cover aside)', () => {
    const items = Array.from({ length: 8 }, (_, i) =>
      item({
        date: `2026-0${(i % 4) + 1}-10`,
        location: i < 3 ? '서울 마포구 어딘가' : `서울 ${i}구`,
        reviews: [review('me', 5 - (i % 3), '', 2), review('sky', 4, '', 1)],
      })
    );
    const r = report(items, [ME, SKY]);
    const used = [
      r.best?.photo,
      ...r.share.tiles.map((t) => t.photo),
      ...(r.month?.photos ?? []),
      ...(r.month?.monthPhotos ?? []),
      ...(r.roles?.people.map((p) => p.photo) ?? []),
      ...(r.area?.bubbles.map((b) => b.photo) ?? []),
      r.match?.apart?.photo,
    ]
      .filter(Boolean)
      .map((p) => p!.photo.path);
    expect(new Set(used).size).toBe(used.length);
    expect(r.coverPhotos.length).toBeGreaterThan(0);
  });

  it('fills the four tiles with records when photos run short', () => {
    const items = Array.from({ length: 5 }, (_, i) =>
      item({
        date: '2026-05-0' + (i + 1),
        reviews: i === 0 ? [review('me', 5, '', 1)] : [],
      })
    );
    const r = report(items, [ME, SKY]);
    expect(r.share.tiles).toHaveLength(4);
    // 하나뿐인 사진은 최고의 날이 먼저 쓴다
    expect(r.best?.photo).not.toBeNull();
    expect(r.share.tiles.filter((t) => t.photo)).toHaveLength(0);
    expect(r.coverPhotos).toEqual([]);
  });
});
