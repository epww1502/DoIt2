import type { BucketItem, PlaceInfo } from '@/lib/bucket/types';
import { cityAt, koreaRegions, project } from '@/lib/korea/regions';
import { cityVisits, regionVisits } from '@/lib/korea/visits';
import {
  fitCamera,
  focusOf,
  isOpen,
  KOREA,
  MAX_K,
  placeNames,
  shapesIn,
  flight,
  follow,
  reachFor,
} from '@/lib/korea/zoom';

const at = (lat: number, lng: number, address = '') =>
  cityAt(project(lat, lng), address)?.id ?? null;

describe('시·군·구 찾기', () => {
  it('시·도 17곳, 시·군·구 229곳', () => {
    const regions = koreaRegions();
    expect(regions).toHaveLength(17);
    expect(regions.flatMap((r) => r.cities)).toHaveLength(229);
    expect(regions.find((r) => r.name === '경기')?.cities).toHaveLength(31);
  });

  it.each([
    ['경포해변', 37.805, 128.908, '강원 강릉시'],
    ['광안리', 35.1532, 129.1187, '부산 수영구'],
    ['광안대교 (바다 위)', 35.147, 129.13, '부산 수영구'],
    ['경기 광주', 37.429, 127.255, '경기 광주시'],
    ['광주시청', 35.1601, 126.8514, '광주 서구'],
    ['강원 고성', 38.381, 128.468, '강원 고성군'],
    ['경남 고성', 34.973, 128.322, '경남 고성군'],
    ['을왕리', 37.447, 126.372, '인천 영종구'],
    ['월미도', 37.475, 126.597, '인천 제물포구'],
    ['세종', 36.48, 127.289, '세종 세종시'],
    ['군위', 36.243, 128.573, '대구 군위군'],
    ['영광읍', 35.277, 126.512, '전남 영광군'],
    ['성산일출봉', 33.458, 126.942, '제주 서귀포시'],
    ['우도', 33.506, 126.955, '제주 제주시'],
    ['울릉도', 37.484, 130.9, '경북 울릉군'],
    ['독도', 37.242, 131.867, '경북 울릉군'],
  ])('%s', (_, lat, lng, id) => {
    expect(at(lat, lng)).toBe(id);
  });

  it('경계 근처는 주소를 믿는다', () => {
    // 파주 출판도시: 줄인 경계로는 한강 건너 김포에 들어간다
    expect(at(37.709, 126.687, '경기 파주시 회동길 145')).toBe('경기 파주시');
  });

  it('다른 나라는 없다', () => {
    expect(at(35.68, 139.76)).toBeNull();
    expect(at(33.59, 130.4)).toBeNull();
  });
});

const place = (latitude: number, longitude: number): PlaceInfo => ({
  kakaoId: null,
  name: '',
  category: '',
  address: '',
  latitude,
  longitude,
});
const item = (id: string, over: Partial<BucketItem>) =>
  ({
    id,
    createdAt: '2026-01-01',
    done: null,
    todos: [],
    ...over,
  }) as BucketItem;
const done = (paths: string[]) =>
  ({
    date: '2026-12-01',
    rating: 0,
    review: '',
    photoUri: null,
    photos: paths.map((path) => ({ uri: null, path })),
  }) as BucketItem['done'];

describe('다녀온 곳 모으기', () => {
  it('기록한 장소와 체크한 할 것만, 사진은 기록한 곳에', () => {
    const visits = cityVisits([
      item('a', { place: place(37.28, 127.01), done: done(['1', '2']) }),
      item('b', { place: place(37.28, 127.01), done: done(['3']) }),
      item('c', { place: place(37.75, 128.89) }),
      item('d', {
        todos: [
          { id: 't', text: '바다', done: true, place: place(37.8, 128.9) },
          { id: 'u', text: '산', done: false, place: place(35.15, 129.1) },
        ],
      }),
    ]);
    expect(visits.map((v) => [v.city.id, v.spots, v.photos.length])).toEqual([
      ['경기 수원시', 1, 3],
      ['강원 강릉시', 1, 0],
    ]);
    expect(regionVisits(visits).map((r) => r.region)).toEqual(['경기', '강원']);
  });
});

describe('키우며 들어가기', () => {
  // 작은 폰, 보통 폰, 큰 폰의 지도 자리
  const views = [
    { width: 320, height: 330 },
    { width: 390, height: 520 },
    { width: 430, height: 620 },
  ];
  const all = { x: -5000, y: -5000, w: 20000, h: 20000 };

  it.each(views)('전국에서는 시·도 17곳 그대로 ($width)', (view) => {
    const home = fitCamera(KOREA, view);
    expect(focusOf(home, view)).toBeNull();
    const { regions, cities } = shapesIn(all, home.k, view, null);
    expect(regions).toHaveLength(17);
    expect(cities).toHaveLength(0);
  });

  it.each(views)('시·도에 맞추면 그곳이 나뉜다 ($width)', (view) => {
    for (const region of koreaRegions()) {
      expect(isOpen(region, fitCamera(region.box, view).k, view)).toBe(true);
    }
  });

  it.each(views)('시·군·구에 맞추면 한 곳이 다 보인다 ($width)', (view) => {
    for (const city of koreaRegions().flatMap((r) => r.cities)) {
      const { k } = fitCamera(city.main, view);
      expect(k).toBeLessThanOrEqual(MAX_K);
      expect(city.main.w * k).toBeLessThanOrEqual(view.width);
      expect(city.main.h * k).toBeLessThanOrEqual(view.height);
    }
  });

  it('전국 → 서울 → 강남', () => {
    const view = views[1];
    const seoul = koreaRegions().find((r) => r.name === '서울')!;
    const gangnam = seoul.cities.find((c) => c.name === '강남')!;
    const near = fitCamera(seoul.box, view);
    expect(focusOf(near, view)).toMatchObject({
      region: { name: '서울' },
      city: null,
    });
    // 경기가 나뉘어도 서울은 아직 한 덩어리
    const gyeonggi = koreaRegions().find((r) => r.name === '경기')!;
    expect(isOpen(seoul, fitCamera(gyeonggi.box, view).k, view)).toBe(false);
    expect(focusOf(fitCamera(gangnam.main, view), view)?.city?.id).toBe(
      gangnam.id
    );
  });

  it('옆 시·도는 훨씬 커져야 나뉜다', () => {
    const view = views[1];
    const gyeonggi = koreaRegions().find((r) => r.name === '경기')!;
    const near = fitCamera(gyeonggi.box, view);
    expect(focusOf(near, view)?.region.name).toBe('경기');
    const { regions, cities } = shapesIn(all, near.k, view, '경기');
    expect(cities).toHaveLength(31);
    expect(regions).toHaveLength(16);
  });

  it('겹치는 이름은 비켜 놓고, 자리가 없으면 뺀다', () => {
    const spot = { y: 0, room: 100, letters: 2 };
    const out = placeNames([
      { ...spot, id: 'a', x: 0 },
      { ...spot, id: 'b', x: 10 },
      { ...spot, id: 'c', x: 90 },
      { ...spot, id: 'd', x: 0, y: 14 },
      { ...spot, id: '좁은 곳', x: 300, room: 10 },
    ]);
    expect([...out]).toEqual([
      ['a', 0],
      ['c', 0],
      ['d', 8],
    ]);
  });
});

describe('그려 둔 그림 밖은 보이지 않는다', () => {
  const view = { width: 390, height: 510 };
  let seed = 7;
  const rand = (a: number, b: number) => {
    seed = (seed * 16807) % 2147483647;
    return a + ((b - a) * seed) / 2147483647;
  };
  const camera = () => ({
    x: rand(1200, 3900),
    y: rand(500, 5200),
    k: Math.exp(rand(Math.log(0.1), Math.log(14))),
  });

  test('손가락이 어디로 튀어도 그림 안에 머문다', () => {
    for (let i = 0; i < 2000; i++) {
      const at = camera();
      const sheet = { ...at, reach: rand(1.5, 3) };
      const seen = follow(sheet, at, camera(), view);
      expect(reachFor(sheet, seen, view)).toBeLessThan(sheet.reach + 1e-4);
    }
  });

  test('양 끝을 덮는 그림은 날아가는 길도 덮는다', () => {
    for (let i = 0; i < 500; i++) {
      const from = camera();
      const to = camera();
      const sheet = { ...to, reach: Math.max(1.5, reachFor(to, from, view)) };
      for (let e = 0; e <= 1; e += 0.1) {
        const used = reachFor(sheet, flight(from, to, e), view);
        expect(used / sheet.reach).toBeLessThan(1 + 1e-6);
      }
    }
  });

  test('덮는 곳까지는 막지 않는다', () => {
    const at = { x: 2500, y: 2500, k: 1 };
    const to = { x: 2520, y: 2510, k: 0.8 };
    expect(follow({ ...at, reach: 1.5 }, at, to, view)).toEqual(to);
  });
});
