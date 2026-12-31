import type { PlaceInfo } from '@/lib/bucket/types';

import { CITY_SHAPES, REGION_SHAPES } from './shapes.generated';

/** 지도 위의 점 (1 = 약 100m. 위경도를 project()로 옮긴 값) */
export type MapPoint = { x: number; y: number };
export type MapBox = { x: number; y: number; w: number; h: number };

type Shape = {
  /** 짧은 이름 (강원, 강릉) */
  name: string;
  /** 이름·사진을 놓을 가운데 */
  center: MapPoint;
  /** SVG path */
  path: string;
  box: MapBox;
};
export type Region = Shape & {
  cities: City[];
  /** 섬까지 모두 들어가는 범위 */
  bounds: MapBox;
};
export type City = Shape & {
  /** '강원 강릉시'처럼 하나뿐인 값 (중구·고성군은 여러 곳에 있다) */
  id: string;
  /** 주소에 나오는 이름 (강릉시) */
  fullName: string;
  region: string;
  /** 먼 섬을 뺀 가장 큰 땅의 범위 (사진을 채우고 화면을 맞출 때) */
  main: MapBox;
  rings: Float64Array[];
};

/** 위경도 → 지도 위의 점. scripts/build-korea-map.mjs의 project와 같아야 한다 */
export function project(latitude: number, longitude: number): MapPoint {
  // 독도는 자료에 없어서 울릉도 자리로
  const dokdo =
    longitude > 131.8 &&
    longitude < 131.95 &&
    latitude > 37.2 &&
    latitude < 37.3;
  if (dokdo) return project(37.5, 130.87);
  let x = (longitude - 124.5) * 800;
  let y = (39 - latitude) * 1000;
  // 제주는 육지 가까이, 울릉도·독도는 동해안 가까이 옮겨 그린다
  if (latitude < 33.7 && longitude < 127.3) y -= 450;
  if (longitude > 130.4) x -= 1100;
  return { x, y };
}

function decode(text: string) {
  const n = text.split(' ').map(Number);
  const out = new Float64Array(n.length);
  for (let i = 0; i < n.length; i++) out[i] = n[i] + (i > 1 ? out[i - 2] : 0);
  return out;
}

function boxOf(rings: Float64Array[]): MapBox {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const r of rings) {
    for (let i = 0; i < r.length; i += 2) {
      x0 = Math.min(x0, r[i]);
      x1 = Math.max(x1, r[i]);
      y0 = Math.min(y0, r[i + 1]);
      y1 = Math.max(y1, r[i + 1]);
    }
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** 첫 점 + 앞 점과의 차이로 적어 둔 모양을 그대로 path로 */
function toPath(rings: string[]) {
  return rings
    .map((r) => {
      const at = r.indexOf(' ', r.indexOf(' ') + 1);
      return `M${r.slice(0, at)}l${r.slice(at + 1)}z`;
    })
    .join('');
}

/** 강릉시 → 강릉. 한 글자만 남으면(중구, 동구) 그대로 */
function shortName(name: string) {
  return name
    .split('·')
    .map((n) => (n.length > 2 ? n.replace(/[시군구]$/, '') : n))
    .join('·');
}

let cache: Region[] | null = null;

/** 시·도 17곳과 그 안의 시·군·구 (처음 부를 때 한 번만 푼다) */
export function koreaRegions(): Region[] {
  if (cache) return cache;
  const regions = REGION_SHAPES.map(([name, x, y, rings]): Region => ({
    name,
    center: { x, y },
    path: toPath(rings),
    // 멀리 떨어진 섬에 맞추면 작아져서 가장 큰 땅을 기준으로
    box: boxOf([decode(rings[0])]),
    bounds: boxOf(rings.map(decode)),
    cities: [],
  }));
  for (const [fullName, parent, x, y, shapes] of CITY_SHAPES) {
    const rings = shapes.map(decode);
    const region = regions[parent];
    region.cities.push({
      id: `${region.name} ${fullName}`,
      name: shortName(fullName),
      fullName,
      region: region.name,
      center: { x, y },
      path: toPath(shapes),
      box: boxOf(rings),
      main: rings
        .map((r) => boxOf([r]))
        .reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a)),
      rings,
    });
  }
  cache = regions;
  return regions;
}

export function koreaRegion(name: string) {
  return koreaRegions().find((r) => r.name === name);
}

/** 점에서 모양까지의 거리. 안에 있으면 0 */
function distanceTo(city: City, x: number, y: number) {
  let inside = false;
  let near = Infinity;
  for (const r of city.rings) {
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const [ax, ay, bx, by] = [r[i], r[i + 1], r[j], r[j + 1]];
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) {
        inside = !inside;
      }
      const [dx, dy] = [bx - ax, by - ay];
      const len = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len));
      near = Math.min(near, Math.hypot(x - ax - t * dx, y - ay - t * dy));
    }
  }
  return inside ? 0 : near;
}

/** 바닷가·작은 섬은 줄인 모양 밖일 수 있어서 이만큼은 가까운 곳으로 본다 */
const COAST = 150;
/** 경계에서 이만큼 안이면 주소에 적힌 이름을 믿는다 (강을 낀 경계는 1~2km 어긋난다) */
const BORDER = 30;

/** 위치가 있는 시·군·구. 우리나라가 아니면 null */
export function cityAt(
  point: MapPoint,
  address = '',
  within = COAST
): City | null {
  const { x, y } = point;
  const found: { city: City; d: number }[] = [];
  for (const region of koreaRegions()) {
    for (const city of region.cities) {
      const b = city.box;
      if (
        x < b.x - within ||
        x > b.x + b.w + within ||
        y < b.y - within ||
        y > b.y + b.h + within
      ) {
        continue;
      }
      const d = distanceTo(city, x, y);
      if (d <= within) found.push({ city, d });
    }
  }
  if (found.length === 0) return null;
  found.sort((a, b) => a.d - b.d);
  const words = address.split(/\s+/).slice(0, 3);
  const named = found.find(
    ({ city, d }) =>
      d <= Math.max(BORDER, found[0].d) &&
      city.fullName.split('·').some((n) => words.includes(n))
  );
  return (named ?? found[0]).city;
}

const placeCache = new WeakMap<PlaceInfo, City | null>();

export function cityOfPlace(place: PlaceInfo): City | null {
  let city = placeCache.get(place);
  if (city === undefined) {
    city = cityAt(project(place.latitude, place.longitude), place.address);
    placeCache.set(place, city);
  }
  return city;
}
