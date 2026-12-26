/**
 * 뽑기의 거리 조건: 내 위치에서 항목의 장소까지 (직선거리).
 * 계산은 모두 폰에서 하고, 내 위치를 서버로 보내지 않는다.
 */
import type { BucketItem } from './types';

type Point = { latitude: number; longitude: number };

/** 조절바 눈금 (km). null은 전체 */
export const DISTANCE_STEPS: (number | null)[] = [1, 3, 5, 10, 20, 50, null];

/** 두 곳 사이 직선거리 (km) */
export function distanceKm(a: Point, b: Point) {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const h =
    Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(rad(a.latitude)) *
      Math.cos(rad(b.latitude)) *
      Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** '300m', '2.3km', '48km' */
export function distanceLabel(km: number) {
  // 폰 위치가 100m쯤 틀릴 수 있어서 그보다 잘게는 말하지 않는다
  if (km < 0.95) return `${Math.max(1, Math.round(km * 10)) * 100}m`;
  return km < 9.95 ? `${km.toFixed(1)}km` : `${Math.round(km)}km`;
}

export type DistanceRule = {
  here: Point | null;
  /** 이 거리 안만. null이면 거리를 따지지 않는다 */
  maxKm: number | null;
  /** 장소를 정하지 않은 것도 넣을지 */
  includeNoPlace: boolean;
};

/** 거리 조건에 맞는지. 내 위치를 모르면 거리로 거르지 않는다 */
export function withinDistance(
  item: BucketItem,
  { here, maxKm, includeNoPlace }: DistanceRule
) {
  if (maxKm === null || !here) return true;
  if (!item.place) return includeNoPlace;
  return distanceKm(here, item.place) <= maxKm;
}

/** 가장 가까운 항목과, 그것이 들어오려면 넓혀야 하는 눈금. 장소가 있는 것이 없으면 null */
export function nearestItem(items: BucketItem[], here: Point) {
  let best: { item: BucketItem; km: number } | null = null;
  for (const item of items) {
    if (!item.place) continue;
    const km = distanceKm(here, item.place);
    if (!best || km < best.km) best = { item, km };
  }
  if (!best) return null;
  const { km } = best;
  return {
    ...best,
    step: DISTANCE_STEPS.find((s) => s === null || s >= km) ?? null,
  };
}
