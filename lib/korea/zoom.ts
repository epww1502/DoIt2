import {
  cityAt,
  koreaRegions,
  type City,
  type MapBox,
  type MapPoint,
  type Region,
} from './regions';

/** 지도를 보는 자리: 화면 가운데의 점과 배율(지도 1칸이 화면 몇 pt인지) */
export type Camera = MapPoint & { k: number };
export type View = { width: number; height: number };
export type Focus = { region: Region; city: City | null } | null;

/** 전국이 한눈에 들어오는 범위 (서해 먼 섬은 빼고) */
export const KOREA: MapBox = { x: 1080, y: 380, w: 2960, h: 4960 };
/** 시·도가 화면을 이만큼 채우면 시·군·구로 나뉜다 */
const OPEN = 0.72;
/** 시·군·구가 화면을 이만큼 채우면 그곳을 보고 있는 것으로 친다 */
const ENTER = 0.55;
/** 옆 시·도는 이만큼 커졌을 때 나눈다 (사진 한 장이 화면 가득 늘어나지 않게) */
const OPEN_BESIDE = 2.4;
/** 이보다 작은 시·도(서울, 광주 등)는 다른 도 안에 들어 있다 */
export const SMALL = 450;
/** 가장 작은 구도 화면을 채울 수 있는 배율 */
export const MAX_K = 14;

const PADDING = 20;

export function fitScale(box: MapBox, view: View) {
  return Math.min(
    (view.width - PADDING * 2) / box.w,
    (view.height - PADDING * 2) / box.h
  );
}

/** 범위가 화면에 꽉 차는 자리 */
export function fitCamera(box: MapBox, view: View): Camera {
  return {
    x: box.x + box.w / 2,
    y: box.y + box.h / 2,
    k: Math.min(MAX_K, fitScale(box, view)),
  };
}

/** 이 배율에서 시·도를 시·군·구로 나눠 보여줄지 */
export function isOpen(region: Region, k: number, view: View) {
  return k >= OPEN * fitScale(region.box, view);
}

/** 지금 화면 가운데에서 보고 있는 곳. 전국을 보고 있으면 null */
export function focusOf(camera: Camera, view: View): Focus {
  const reach = Math.min(view.width, view.height) / 4 / camera.k;
  const city = cityAt(camera, '', reach);
  const region = city && koreaRegions().find((r) => r.name === city.region);
  if (!city || !region) return null;
  if (!isOpen(region, camera.k, view)) {
    // 경기를 볼 때 가운데에 작은 서울이 있어도 경기를 보는 것이다
    const around =
      region.box.w < SMALL
        ? koreaRegions()
            .filter((r) => r.box.w >= SMALL && isOpen(r, camera.k, view))
            .find((r) => contains(r.box, camera))
        : undefined;
    return around ? { region: around, city: null } : null;
  }
  const entered = camera.k >= ENTER * fitScale(city.main, view);
  return { region, city: entered ? city : null };
}

const contains = (b: MapBox, p: MapPoint) =>
  p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
const overlaps = (a: MapBox, b: MapBox) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * 이 범위에 그릴 칸들. 보고 있는 시·도(focused)는 시·군·구로 나눈다.
 * 큰 것부터 (경기 위에 서울이 오게)
 */
export function shapesIn(
  range: MapBox,
  k: number,
  view: View,
  focused: string | null
) {
  const regions: Region[] = [];
  const cities: City[] = [];
  for (const region of koreaRegions()) {
    const open =
      region.name === focused
        ? isOpen(region, k, view)
        : focused !== null && k >= OPEN_BESIDE * fitScale(region.box, view);
    if (open) {
      cities.push(...region.cities.filter((c) => overlaps(c.box, range)));
    } else if (overlaps(region.bounds, range)) {
      regions.push(region);
    }
  }
  regions.sort((a, b) => b.box.w * b.box.h - a.box.w * a.box.h);
  return { regions, cities };
}

export type NameSpot = {
  id: string;
  x: number;
  y: number;
  /** 화면에서 땅의 너비 */
  room: number;
  letters: number;
};

/** 이름 한 글자 너비와 이름표 여백·높이 */
export const NAME = { letter: 13, pad: 16, height: 22 };
const NUDGE = [0, -8, 8, -14, 14];

/**
 * 겹치지 않게 이름을 놓는다. 먼저 온 이름이 먼저 자리를 잡고, 겹치면 위아래로
 * 조금 비켜 본다. id → 비킨 거리.
 */
export function placeNames(spots: NameSpot[]) {
  const taken: MapBox[] = [];
  const out = new Map<string, number>();
  for (const s of spots) {
    const w = s.letters * NAME.letter + NAME.pad;
    if (s.room < w * 0.6) continue;
    for (const dy of NUDGE) {
      const box = {
        x: s.x - w / 2,
        y: s.y + dy - NAME.height / 2,
        w,
        h: NAME.height,
      };
      if (taken.some((t) => overlaps(t, box))) continue;
      taken.push(box);
      out.set(s.id, dy);
      break;
    }
  }
  return out;
}
