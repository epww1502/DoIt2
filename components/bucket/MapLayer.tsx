import { memo, useEffect, useMemo, useState, type ReactNode } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';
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
  SMALL,
  type Camera,
  type Focus,
  type Sheet,
  type View as Size,
} from '@/lib/korea/zoom';
import { onPhotoThumb, readyThumb } from '@/lib/photoCache';
import { cn } from '@/lib/utils';
import { usePrimaryColor } from '@/store/useSettingsStore';

/** 끌었을 때 바로 끝이 나오지 않게 화면의 이만큼을 그린다 */
export const REACH = 1.5;
/** 화면에서 이보다 작은 땅은 사진 대신 색만 */
const MIN_PHOTO = 24;
/** 이보다 크게 보이는 땅은 줄인 사진 대신 원래 사진 */
const BIG_PHOTO = 240;

/**
 * 보고 있는 시·도 밖, 같은 시·도의 다른 시·군·구를 얼마나 연하게.
 * G의 opacity로 하면 안드로이드가 땅마다 지도만 한 비트맵을 새로 만들어 심하게
 * 버벅인다. 그래서 색은 미리 섞고 사진에만 opacity를 준다
 */
const BESIDE = 0.22;
const DIM = 0.45;

/**
 * 그림은 화면보다 조금 덜 촘촘하게 그려서 늘린다. 안드로이드는 다시 그리는 동안
 * 화면이 굳는데, 그 시간이 점의 수만큼 길어진다. 이름은 따로라 늘 또렷하다
 */
const DETAIL = PixelRatio.get() >= 2.5 ? 0.75 : 1;

export type AreaVisit = { spots: number; photos: RecordPhoto[] };

type MapLayerProps = {
  id: number;
  /** 이 층을 그린 자리. 한 층에서는 바뀌지 않는다 */
  camera: Camera;
  /** 화면의 몇 배를 그릴지. 넓을수록 성기게 그려서 드는 시간은 비슷하다 */
  reach: number;
  /** 보고 있는 곳. 그 시·도만 시·군·구로 나누고 나머지는 연하게 */
  focus: Focus;
  view: Size;
  /** 시·도 이름이나 시·군·구 id → 다녀온 기록 */
  visits: Map<string, AreaVisit>;
  x: SharedValue<number>;
  y: SharedValue<number>;
  k: SharedValue<number>;
  /** 지금 화면을 맡은 층 */
  front: SharedValue<Sheet & { id: number }>;
  /** 다음에 맡을 층의 id와, 그 층이 얼마나 나타났는지 (0 → 1) */
  next: SharedValue<number>;
  blend: SharedValue<number>;
};

/**
 * 한 배율로 그린 지도 한 장. 손가락을 움직이는 동안에는 이 그림을 밀고 키우고,
 * 배율이 많이 바뀌면 ZoomMap이 새 층으로 바꾼다
 */
export const MapLayer = memo(function MapLayer({
  id,
  camera,
  reach,
  focus,
  view,
  visits,
  x,
  y,
  k,
  front,
  next,
  blend,
}: MapLayerProps) {
  const primary = usePrimaryColor();
  const { colorScheme } = useThemeMode();
  const surface = useSurface();
  const dark = colorScheme === 'dark';

  const width = view.width * reach;
  const height = view.height * reach;
  const detail = (DETAIL * REACH) / reach;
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
        // 경기 한가운데의 서울처럼 다른 도에 끼어 있는 큰 도시
        metro: r.box.w < SMALL,
      })),
      ...cities.map((c) => ({
        id: c.id,
        name: c.name,
        path: c.path,
        center: c.center,
        main: c.main,
        beside: focus?.region.name !== c.region,
        dim: Boolean(focus?.city) && focus?.city?.id !== c.id,
        metro: false,
      })),
    ].map((a) => ({ ...a, visit: visits.get(a.id) }));
  }, [camera, focus, view, visits, width, height]);

  const picked = focus?.city?.id ?? null;
  const names = useMemo(
    () =>
      placeNames(
        areas
          // 옆 시·도는 이름 없이 (서울 같은 큰 도시만 흐리게).
          // 들어간 곳, 다녀온 곳, 넓은 땅 순서로 놓는다
          .filter((a) => !a.beside || a.metro)
          .sort(
            (a, b) =>
              Number(a.beside) - Number(b.beside) ||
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
      // 차례가 올 때까지 거의 안 보이게 둔다. 0이면 안드로이드가 미리 안 그린다
      opacity:
        id <= front.get().id
          ? 1
          : id === next.get()
            ? Math.max(0.01, blend.get())
            : 0.01,
      transform: [
        { translateX: (camera.x - x.get()) * k.get() },
        { translateY: (camera.y - y.get()) * k.get() },
        { scale: zoom },
      ],
    };
  });

  // 멀리 날아갈 때 이름까지 몇 배로 커져 보이지 않게
  const nameStyle = useAnimatedStyle(() => {
    const zoom = k.get() / camera.k;
    return { opacity: Math.min(1, Math.max(0, (2.6 - zoom) / 0.6)) };
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          left: (view.width - width) / 2,
          top: (view.height - height) / 2,
          width,
          height,
          backgroundColor: surface.background,
        },
        style,
      ]}
    >
      {/* Svg에 직접 transform을 주면 폰에서는 다르게 처리한다. 그래서 View로 늘린다 */}
      <View
        style={{
          position: 'absolute',
          left: (width * (1 - detail)) / 2,
          top: (height * (1 - detail)) / 2,
          width: width * detail,
          height: height * detail,
          transform: [{ scale: 1 / detail }],
        }}
      >
        <Svg
          width="100%"
          height="100%"
          preserveAspectRatio="none"
          viewBox={`${range.x} ${range.y} ${range.w} ${range.h}`}
        >
          {areas.map((a, i) => {
            const size = Math.max(a.main.w, a.main.h) * camera.k;
            const photo = size >= MIN_PHOTO ? a.visit?.photos[0] : undefined;
            const strength = a.beside ? BESIDE : a.dim ? DIM : 1;
            const land = (
              <Path
                d={a.path}
                fill={mixHex(
                  surface.background,
                  a.visit ? visited : empty,
                  strength
                )}
                stroke={surface.background}
                strokeWidth={1.5 / camera.k}
                strokeLinejoin="round"
              />
            );
            if (!photo) return <G key={a.id}>{land}</G>;
            return (
              <LandPhoto
                key={a.id}
                photo={photo}
                path={a.path}
                box={a.main}
                clipId={`land-${id}-${i}`}
                big={!a.beside && size > BIG_PHOTO}
                strength={strength}
                background={surface.background}
                line={1.5 / camera.k}
                land={land}
              />
            );
          })}
        </Svg>
      </View>
      <Animated.View style={[StyleSheet.absoluteFill, nameStyle]}>
        {areas.map((a) => {
          if (!names.has(a.id)) return null;
          // 다녀온 곳은 이름표로, 나머지는 작고 흐린 글씨로
          const strong =
            a.id === picked || (Boolean(a.visit) && !a.dim && !a.beside);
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
                  className={
                    strong ? 'text-foreground' : 'text-muted-foreground'
                  }
                >
                  {a.name}
                </Text>
              </View>
            </View>
          );
        })}
      </Animated.View>
    </Animated.View>
  );
});

/** 땅 모양대로 오려 낸 사진. 사진이 준비될 때까지는 색만 칠한 땅(land) */
function LandPhoto({
  photo,
  path,
  box,
  clipId,
  big,
  strength,
  background,
  line,
  land,
}: {
  photo: RecordPhoto;
  path: string;
  box: MapBox;
  clipId: string;
  big: boolean;
  strength: number;
  background: string;
  line: number;
  land: ReactNode;
}) {
  const { uri } = usePhotoState(photo.uri, photo.path);
  const key = photo.path ?? photo.uri ?? '';
  const [small, setSmall] = useState<{ of: string; uri: string } | null>(() => {
    // 앞 층에서 이미 줄여 둔 사진은 처음부터 넣어서 두 번 그리지 않는다
    const uri = readyThumb(key);
    return uri ? { of: key, uri } : null;
  });
  const ready = small?.of === key;

  useEffect(() => {
    if (big || ready || !uri || !key) return;
    return onPhotoThumb(key, uri, (made) => setSmall({ of: key, uri: made }));
  }, [big, ready, uri, key]);

  const href = big ? uri : ready ? small.uri : null;
  if (!href) return <G>{land}</G>;
  return (
    <G>
      <Defs>
        <ClipPath id={clipId}>
          <Path d={path} />
        </ClipPath>
      </Defs>
      {/* 연한 사진 밑에 다른 땅이 비치지 않게 */}
      {strength < 1 ? <Path d={path} fill={background} /> : null}
      <Image
        href={{ uri: href }}
        x={box.x}
        y={box.y}
        width={box.w}
        height={box.h}
        preserveAspectRatio="xMidYMid slice"
        clipPath={`url(#${clipId})`}
        // 기본값(nonzero)이면 안드로이드가 모양을 합치는 느린 계산을 매번 한다
        clipRule="evenodd"
        opacity={strength}
      />
      <Path
        d={path}
        fill="none"
        stroke={background}
        strokeWidth={line}
        strokeLinejoin="round"
      />
    </G>
  );
}
