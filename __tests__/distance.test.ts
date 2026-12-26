import {
  distanceKm,
  distanceLabel,
  nearestItem,
  withinDistance,
} from '@/lib/bucket/distance';
import type { BucketItem } from '@/lib/bucket/types';

const CITY_HALL = { latitude: 37.5663, longitude: 126.9779 };
const NAMSAN = { latitude: 37.5512, longitude: 126.9882 };
const BUSAN = { latitude: 35.1152, longitude: 129.0422 };

const at = (id: string, place: object | null) =>
  ({ id, title: id, place }) as unknown as BucketItem;

describe('거리 조건', () => {
  it('두 곳 사이 거리를 잰다', () => {
    expect(distanceKm(CITY_HALL, NAMSAN)).toBeCloseTo(1.9, 1);
    expect(Math.round(distanceKm(CITY_HALL, BUSAN) / 10)).toBe(33);
    expect(distanceKm(CITY_HALL, CITY_HALL)).toBe(0);
  });

  it('읽기 쉬운 말로 보여준다', () => {
    expect([0, 0.32, 0.97, 2.34, 9.97, 48.2].map(distanceLabel)).toEqual([
      '100m',
      '300m',
      '1.0km',
      '2.3km',
      '10km',
      '48km',
    ]);
  });

  it('거리 안의 것만, 장소 없는 것은 고른 대로', () => {
    const rule = { here: CITY_HALL, maxKm: 3, includeNoPlace: true };
    expect(withinDistance(at('near', NAMSAN), rule)).toBe(true);
    expect(withinDistance(at('far', BUSAN), rule)).toBe(false);
    expect(withinDistance(at('home', null), rule)).toBe(true);
    expect(
      withinDistance(at('home', null), { ...rule, includeNoPlace: false })
    ).toBe(false);
  });

  it('전체이거나 내 위치를 모르면 거르지 않는다', () => {
    const far = at('far', BUSAN);
    expect(
      withinDistance(far, { here: null, maxKm: 1, includeNoPlace: false })
    ).toBe(true);
    expect(
      withinDistance(far, {
        here: CITY_HALL,
        maxKm: null,
        includeNoPlace: false,
      })
    ).toBe(true);
  });

  it('가장 가까운 것과 넓힐 눈금을 찾는다', () => {
    const found = nearestItem(
      [at('far', BUSAN), at('home', null), at('near', NAMSAN)],
      CITY_HALL
    );
    expect(found).toMatchObject({ item: { id: 'near' }, step: 3 });
    expect(nearestItem([at('far', BUSAN)], CITY_HALL)?.step).toBeNull();
    expect(nearestItem([at('home', null)], CITY_HALL)).toBeNull();
  });
});
