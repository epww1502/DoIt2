import { albumPhotos, type AlbumPhoto } from '@/lib/bucket/album';
import { itemTodos, type BucketItem, type PlaceInfo } from '@/lib/bucket/types';

import { cityOfPlace, type City } from './regions';

/** 한 시·군·구에 다녀온 것 */
export type CityVisit = {
  city: City;
  /** 다녀온 장소 수 (같은 자리는 하나) */
  spots: number;
  /** 최근 기록부터 */
  photos: AlbumPhoto[];
  items: BucketItem[];
};

/** 다녀온 장소: 기록한 항목의 장소 + 체크한 할 것의 위치 (핀 지도와 같다) */
function visitedPlaces(item: BucketItem): PlaceInfo[] {
  const list = item.done && item.place ? [item.place] : [];
  for (const t of itemTodos(item)) if (t.done && t.place) list.push(t.place);
  return list;
}

/** 다녀온 시·군·구. 사진이 많은 곳부터 */
export function cityVisits(items: BucketItem[]): CityVisit[] {
  const byCity = new Map<string, CityVisit & { keys: Set<string> }>();
  /** 항목의 사진을 붙일 곳: 항목 장소, 없으면 처음 체크한 할 것의 위치 */
  const homeOf = new Map<string, string>();
  for (const item of items) {
    for (const place of visitedPlaces(item)) {
      const city = cityOfPlace(place);
      if (!city) continue;
      const visit = byCity.get(city.id) ?? {
        city,
        spots: 0,
        photos: [],
        items: [],
        keys: new Set<string>(),
      };
      byCity.set(city.id, visit);
      visit.keys.add(
        `${place.latitude.toFixed(5)},${place.longitude.toFixed(5)}`
      );
      visit.spots = visit.keys.size;
      if (!visit.items.includes(item)) visit.items.push(item);
      if (!homeOf.has(item.id)) homeOf.set(item.id, city.id);
    }
  }
  for (const photo of albumPhotos(items)) {
    const home = homeOf.get(photo.item.id);
    if (home) byCity.get(home)?.photos.push(photo);
  }
  return [...byCity.values()]
    .map(({ keys: _, ...visit }) => visit)
    .sort((a, b) => b.photos.length - a.photos.length || b.spots - a.spots);
}

/** 한 시·도에 다녀온 것 */
export type RegionVisit = {
  region: string;
  spots: number;
  photos: AlbumPhoto[];
  cities: CityVisit[];
};

export function regionVisits(visits: CityVisit[]): RegionVisit[] {
  const byRegion = new Map<string, RegionVisit>();
  for (const v of visits) {
    const name = v.city.region;
    const r = byRegion.get(name) ?? {
      region: name,
      spots: 0,
      photos: [],
      cities: [],
    };
    byRegion.set(name, r);
    r.spots += v.spots;
    r.photos.push(...v.photos);
    r.cities.push(v);
  }
  for (const r of byRegion.values()) {
    r.photos.sort((a, b) => b.item.done!.date.localeCompare(a.item.done!.date));
  }
  return [...byRegion.values()].sort(
    (a, b) => b.photos.length - a.photos.length || b.spots - a.spots
  );
}
