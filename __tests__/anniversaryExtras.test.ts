import { anniversaryIdeas } from '@/lib/anniversary/ideas';
import { pastOccurrences, pastRecords } from '@/lib/anniversary/past';
import {
  bigNumber,
  journeyStops,
  sharePhotos,
} from '@/lib/anniversary/shareCard';
import type { Anniversary } from '@/lib/anniversary/types';
import type { BucketItem } from '@/lib/bucket/types';

function done(
  id: string,
  date: string,
  { startDate, photo = false }: { startDate?: string; photo?: boolean } = {}
): BucketItem {
  return {
    id,
    kind: 'place',
    title: id,
    category: 'etc',
    setting: 'indoor',
    location: '',
    memo: '',
    createdAt: '2024-01-01T00:00:00Z',
    done: {
      date,
      startDate: startDate ?? null,
      rating: 4,
      review: '',
      photoUri: null,
      photoPath: photo ? `s/${id}.jpg` : null,
    },
  } as BucketItem;
}

const couple: Pick<Anniversary, 'kind' | 'title' | 'date' | 'rules'> = {
  kind: 'couple',
  title: '사귄 날',
  date: '2024-03-14',
  rules: [{ type: 'days', n: 100 }, { type: 'year' }],
};

let seed = 1;
const random = () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

describe('pastOccurrences', () => {
  it('오늘 전의 기념일 날을 가까운 날부터 돌려준다', () => {
    const days = pastOccurrences(couple, '2025-03-20');
    expect(days[0]).toEqual({ date: '2025-03-14', label: '1주년' });
    expect(days.map((d) => d.label)).toContain('100일');
    expect(days.every((d) => d.date < '2025-03-20')).toBe(true);
  });

  it('아직 오지 않은 한 번뿐인 날이면 비어 있다', () => {
    const trip = { kind: 'trip', title: '제주', date: '2027-01-02', rules: [] };
    expect(pastOccurrences(trip as typeof couple, '2026-12-26')).toEqual([]);
  });
});

describe('pastRecords', () => {
  it('지난 기념일 날에 남긴 기록만, 가까운 날부터 모은다', () => {
    const records = pastRecords(
      couple,
      [
        done('1주년 저녁', '2025-03-14'),
        done('100일 케이크', '2024-06-21'),
        done('그냥 산책', '2025-03-15'),
      ],
      '2026-12-26'
    );
    expect(records.map((r) => [r.item.title, r.label])).toEqual([
      ['1주년 저녁', '1주년'],
      ['100일 케이크', '100일'],
    ]);
  });

  it('며칠에 걸친 기록은 그 사이에 기념일이 있으면 넣는다', () => {
    const records = pastRecords(
      couple,
      [done('1주년 여행', '2025-03-16', { startDate: '2025-03-13' })],
      '2026-12-26'
    );
    expect(records).toHaveLength(1);
    expect(records[0].date).toBe('2025-03-14');
  });

  it('같은 날이면 사진 있는 기록이 먼저다', () => {
    const records = pastRecords(
      couple,
      [
        done('사진 없음', '2025-03-14'),
        done('사진 있음', '2025-03-14', { photo: true }),
      ],
      '2026-12-26'
    );
    expect(records[0].item.title).toBe('사진 있음');
  });
});

describe('anniversaryIdeas', () => {
  it('종류에 맞춘 것을 먼저 내놓고 이미 담은 것은 빼고 겹치지 않는다', () => {
    const ideas = anniversaryIdeas({
      kind: 'couple',
      day: '2027-03-14',
      existing: ['처음 만난 곳 다시 가 보기'],
      together: true,
      random,
    });
    expect(ideas).toHaveLength(5);
    const titles = ideas.map((i) => i.title);
    expect(titles).not.toContain('처음 만난 곳 다시 가 보기');
    expect(new Set(titles).size).toBe(titles.length);
  });

  it('그날이 크리스마스면 크리스마스 추천도 나올 수 있다', () => {
    const titles = new Set<string>();
    for (let i = 0; i < 10; i++) {
      for (const idea of anniversaryIdeas({
        kind: 'couple',
        day: '2027-12-24',
        existing: [],
        together: true,
        count: 8,
        random,
      })) {
        titles.add(idea.title);
      }
    }
    expect([...titles].some((t) => /크리스마스|트리|성탄/.test(t))).toBe(true);
  });
});

describe('bigNumber', () => {
  it('사귄 날은 지금까지 센 날과 다음 날을 보여 준다', () => {
    const big = bigNumber(couple, '2024-06-11');
    expect(big).toMatchObject({
      above: '우리 함께한 지',
      number: '90',
      unit: '일',
    });
    expect(big.below).toBe('2024.3.14부터 · 100일 D-10');
  });

  it('생일은 다음 생일까지 D-day', () => {
    const birthday = {
      kind: 'birthday' as const,
      title: '지우 생일',
      date: '1998-01-05',
      rules: [{ type: 'year' as const }],
    };
    expect(bigNumber(birthday, '2026-12-26')).toMatchObject({
      above: '지우 생일',
      number: 'D-10',
    });
  });
});

describe('bigNumber on the day', () => {
  it('그날이면 D-DAY 대신 오늘이라고 쓴다', () => {
    expect(bigNumber(couple, '2025-03-14').below).toBe(
      '2024.3.14부터 · 오늘은 1주년'
    );
  });
});

describe('sharePhotos and journeyStops', () => {
  const items = [
    done('1주년 저녁', '2025-03-14', { photo: true }),
    done('100일 케이크', '2024-06-21', { photo: true }),
    done('그냥 산책', '2025-05-01', { photo: true }),
  ];

  it('지난 기념일 사진을 먼저, 그다음 최근 기록 사진', () => {
    const photos = sharePhotos(couple, items, '2026-03-14');
    expect(photos.map((p) => p.path)).toEqual([
      's/1주년 저녁.jpg',
      's/100일 케이크.jpg',
      's/그냥 산책.jpg',
    ]);
  });

  it('여정은 오래된 기념일부터, 끝에 오늘', () => {
    const stops = journeyStops(couple, items, '2026-03-14');
    expect(stops.map((s) => [s.label, s.end ?? null])).toEqual([
      ['100일', null],
      ['1주년', null],
      ['2주년', 'today'],
    ]);
  });

  it('기록이 있는 지난 기념일이 하나뿐이면 여정은 없다', () => {
    expect(journeyStops(couple, [items[0]], '2026-03-14')).toEqual([]);
  });
});
