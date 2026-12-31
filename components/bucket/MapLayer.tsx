import { memo, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { ClipPath, Defs, G, Image, Path } from 'react-native-svg';

import { Text } from '@/components/atoms';
import { usePhotoState } from '@/components/bucket/DonePhoto';
import { mixHex } from '@/constants/themeSurface';
import { useThemeMode } from '@/contexts/ThemeModeContext';
import { useSurface } from '@/hooks/useSurface';
import type { RecordPhoto } from '@/lib/bucket/types';
import type { MapBox } from '@/lib/korea/regions';
import {
  NAME,
  placeNames,
  shapesIn,
  type Camera,
  type Focus,
  type View as Size,
} from '@/lib/korea/zoom';
import { photoThumb } from '@/lib/photoCache';
import { cn } from '@/lib/utils';
import { usePrimaryColor } from '@/store/useSettingsStore';

/** 끌었을 때 바로 빈 곳이 보이지 않게 화면보다 넓게 그린다 */
export const MARGIN = 0.25;
/** 화면에서 이보다 작은 땅은 사진 대신 색만 */
const MIN_PHOTO = 24;
/** 이보다 크게 보이는 땅은 줄인 사진 대신 원래 사진 */
const BIG_PHOTO = 130;

/** 보고 있는 시·도 밖, 같은 시·도의 다른 시·군·구를 얼마나 연하게 */
const BESIDE = 0.22;
const DIM = 0.45;

export type AreaVisit = { spots: number; photos: RecordPhoto[] };

type MapLayerProps = {
  /** 이 층을 그린 자리. 한 층에서는 바뀌지 않는다 */
  camera: Camera;
  /** 보고 있는 곳. 그 시·도만 시·군·구로 나누고 나머지는 연하게 */
  focus: Focus;
  view: Size;
  /** 시·도 이름이나 시·군·구 id → 다녀온 기록 */
  visits: Map<string, AreaVisit>;
  x: SharedValue<number>;
  y: SharedValue<number>;
  k: SharedValue<number>;
};

/**
 * 한 배율로 그린 지도 한 장. 손가락을 움직이는 동안에는 이 그림을 밀고 키우고,
 * 배율이 많이 바뀌면 ZoomMap이 새 층으로 바꾼다
 */
export const MapLayer = memo(function MapLayer({
  camera,
  focus,
  view,
  visits,
  x,
  y,
  k,
}: MapLayerProps) {
  const primary = usePrimaryColor();
  const { colorScheme } = useThemeMode();
  const surface = useSurface();
  const dark = colorScheme === 'dark';

  const width = view.width * (1 + MARGIN * 2);
  const height = view.height * (1 + MARGIN * 2);
  const range: MapBox = {
    x: camera.x - width / 2 / camera.k,
    y: camera.y - height / 2 / camera.k,
    w: width / camera.k,
    h: height / camera.k,
  };

  const areas = useMemo(() => {
    const { regions, cities } = shapesIn(
      {
        x: camera.x - width / 2 / camera.k,
        y: camera.y - height / 2 / camera.k,
        w: width / camera.k,
        h: height / camera.k,
      },
      camera.k,
      view,
      focus?.region.name ?? null
    );
    return [
      ...regions.map((r) => ({
        id: r.name,
        name: r.name,
        path: r.path,
        center: r.center,
        main: r.box,
        // 서울을 볼 때 옆의 경기는 연하게. 아직 안 나뉜 지역은 그대로
        beside: focus !== null && focus.region.name !== r.name,
        dim: false,
      })),
      ...cities.map((c) => ({
        id: c.id,
        name: c.name,
        path: c.path,
        center: c.center,
        main: c.main,
        beside: focus?.region.name !== c.region,
        dim: Boolean(focus?.city) && focus?.city?.id !== c.id,
      })),
    ].map((a) => ({ ...a, visit: visits.get(a.id) }));
  }, [camera, focus, view, visits, width, height]);

  const picked = focus?.city?.id ?? null;
  const names = useMemo(
    () =>
      placeNames(
        areas
          // 옆 시·도는 이름 없이. 들어간 곳, 다녀온 곳, 넓은 땅 순서로 놓는다
          .filter((a) => !a.beside)
          .sort(
            (a, b) =>
              Number(b.id === picked) - Number(a.id === picked) ||
              Number(Boolean(b.visit)) - Number(Boolean(a.visit)) ||
              b.main.w * b.main.h - a.main.w * a.main.h
          )
          .map((a) => ({
            id: a.id,
            x: a.center.x * camera.k,
            y: a.center.y * camera.k,
            room: a.main.w * camera.k,
            letters: a.name.length,
          }))
      ),
    [areas, camera, picked]
  );

  const empty = mixHex(surface.background, dark ? '#FFFFFF' : '#5B6B7A', 0.16);
  const visited = mixHex(surface.background, primary, dark ? 0.6 : 0.75);

  const style = useAnimatedStyle(() => {
    const zoom = k.get() / camera.k;
    return {
      transform: [
        { translateX: (camera.x - x.get()) * k.get() },
        { translateY: (camera.y - y.get()) * k.get() },
        { scale: zoom },
      ],
    };
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          left: -view.width * MARGIN,
          top: -view.height * MARGIN,
          width,
          height,
          backgroundColor: surface.background,
        },
        style,
      ]}
    >
      <Svg
        width={width}
        height={height}
        viewBox={`${range.x} ${range.y} ${range.w} ${range.h}`}
      >
        {areas.map((a, i) => {
          const size = Math.max(a.main.w, a.main.h) * camera.k;
          const photo = size >= MIN_PHOTO ? a.visit?.photos[0] : undefined;
          return (
            <G key={a.id} opacity={a.beside ? BESIDE : a.dim ? DIM : 1}>
              <Path d={a.path} fill={a.visit ? visited : empty} />
              {photo ? (
                <LandPhoto
                  photo={photo}
                  path={a.path}
                  box={a.main}
                  clipId={`land-${Math.round(camera.k * 1000)}-${i}`}
                  big={!a.beside && size > BIG_PHOTO}
                />
              ) : null}
              <Path
                d={a.path}
                fill="none"
                stroke={surface.background}
                strokeWidth={1.5 / camera.k}
                strokeLinejoin="round"
              />
            </G>
          );
        })}
      </Svg>
      {areas.map((a) => {
        if (!names.has(a.id)) return null;
        // 다녀온 곳은 이름표로, 나머지는 작고 흐린 글씨로
        const strong = a.id === picked || (Boolean(a.visit) && !a.dim);
        return (
          <View
            key={a.id}
            className="absolute items-center"
            style={{
              left: (a.center.x - range.x) * camera.k - 60,
              top:
                (a.center.y - range.y) * camera.k -
                NAME.height / 2 +
                (names.get(a.id) ?? 0),
              width: 120,
            }}
          >
            <View
              className={cn('rounded-full px-2 py-px', strong && 'bg-card')}
            >
              <Text
                size={strong ? 13 : 11}
                weight={strong ? '700' : '500'}
                maxFontSizeMultiplier={1}
                className={strong ? 'text-foreground' : 'text-muted-foreground'}
              >
                {a.name}
              </Text>
            </View>
          </View>
        );
      })}
    </Animated.View>
  );
});

/** 땅 모양대로 오려 낸 사진 */
function LandPhoto({
  photo,
  path,
  box,
  clipId,
  big,
}: {
  photo: RecordPhoto;
  path: string;
  box: MapBox;
  clipId: string;
  big: boolean;
}) {
  const { uri } = usePhotoState(photo.uri, photo.path);
  const [small, setSmall] = useState<{ of: string; uri: string } | null>(null);
  const key = photo.path ?? photo.uri ?? '';

  useEffect(() => {
    if (big || !uri || !key) return;
    let cancelled = false;
    photoThumb(key, uri)
      // 줄이지 못하면 원래 사진이라도 보여준다
      .catch(() => uri)
      .then((made) => {
        if (!cancelled) setSmall({ of: key, uri: made });
      });
    return () => {
      cancelled = true;
    };
  }, [big, uri, key]);

  const href = big ? uri : small?.of === key ? small.uri : null;
  if (!href) return null;
  return (
    <>
      <Defs>
        <ClipPath id={clipId}>
          <Path d={path} />
        </ClipPath>
      </Defs>
      <Image
        href={{ uri: href }}
        x={box.x}
        y={box.y}
        width={box.w}
        height={box.h}
        preserveAspectRatio="xMidYMid slice"
        clipPath={`url(#${clipId})`}
      />
    </>
  );
}
