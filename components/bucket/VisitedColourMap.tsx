import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Icon, Text } from '@/components/atoms';
import { PhotoImage } from '@/components/bucket/DonePhoto';
import type { AreaVisit } from '@/components/bucket/MapLayer';
import { ZoomMap, type ZoomMapRef } from '@/components/bucket/ZoomMap';
import { photoKey, type AlbumPhoto } from '@/lib/bucket/album';
import type { BucketItem } from '@/lib/bucket/types';
import {
  cityAt,
  koreaRegion,
  koreaRegions,
  type City,
  type MapPoint,
  type Region,
} from '@/lib/korea/regions';
import { cityVisits, regionVisits } from '@/lib/korea/visits';
import {
  fitCamera,
  focusOf,
  KOREA,
  SMALL,
  type Camera,
  type Focus,
  type View as Size,
} from '@/lib/korea/zoom';
import { cn } from '@/lib/utils';
import { useMemberLookup } from '@/store/useMembersStore';
import { openPhotoViewer } from '@/store/usePhotoViewerStore';

/** 아래에 미리 보여줄 사진 수와 한 변 */
const STRIP = 12;
const THUMB = 76;
/** 지도가 멈춘 뒤에 아래 사진을 바꾼다 (한꺼번에 하면 지도가 끊긴다) */
const STRIP_WAIT_MS = 500;

type VisitedColourMapProps = {
  items: BucketItem[];
  spaceId: string | null;
  together: boolean;
  bottomInset: number;
};

/**
 * 색칠 지도: 다녀온 땅을 그곳 사진으로 채운다. 키우면 전국 → 시·도 → 시·군·구로
 * 들어가고, 아래에는 지금 보고 있는 곳의 사진이 나온다
 */
export function VisitedColourMap({
  items,
  spaceId,
  together,
  bottomInset,
}: VisitedColourMapProps) {
  const map = useRef<ZoomMapRef>(null);
  const member = useMemberLookup(spaceId);
  const [view, setView] = useState<Size | null>(null);
  const [focus, setFocus] = useState<Focus>(null);
  // 아래 사진 줄이 보여주는 곳. 지도보다 조금 늦게 따라간다
  const [stripFocus, setStripFocus] = useState<Focus>(null);
  useEffect(() => {
    const timer = setTimeout(() => setStripFocus(focus), STRIP_WAIT_MS);
    return () => clearTimeout(timer);
  }, [focus]);
  // 날아가는 중에 새로 그릴 때도 갈 곳을 알 수 있게
  const heading = useRef<Focus>(null);
  const look = (next: Focus) => {
    heading.current = next;
    // 같은 곳을 보고 있으면 아래 사진 줄까지 다시 그리지 않는다
    setFocus((now) =>
      now?.region.name === next?.region.name && now?.city?.id === next?.city?.id
        ? now
        : next
    );
  };

  const cities = useMemo(() => cityVisits(items), [items]);
  const regions = useMemo(() => regionVisits(cities), [cities]);
  const visits = useMemo(
    () =>
      new Map<string, AreaVisit>([
        ...regions.map((v) => [v.region, v] as const),
        ...cities.map((v) => [v.city.id, v] as const),
      ]),
    [cities, regions]
  );

  const region = focus?.region ?? null;
  const city = focus?.city ?? null;

  const goCountry = () => {
    if (!view) return;
    look(null);
    map.current?.flyTo(fitCamera(KOREA, view));
  };
  const goRegion = (to: Region) => {
    if (!view) return;
    look({ region: to, city: null });
    map.current?.flyTo(fitCamera(to.box, view));
  };
  const goCity = (of: Region, to: City) => {
    if (!view) return;
    look({ region: of, city: to });
    map.current?.flyTo(fitCamera(to.main, view));
  };

  const press = (point: MapPoint, camera: Camera) => {
    if (!view) return;
    const reach = 16 / camera.k;
    // 작은 시·도(서울, 세종 등)는 가운데 가까이만 눌러도 고른다
    const small = koreaRegions().find(
      (r) =>
        r.box.w < SMALL &&
        r.name !== region?.name &&
        Math.hypot(r.center.x - point.x, r.center.y - point.y) < reach
    );
    const at = cityAt(point, '', reach);
    const target = small ?? (at ? koreaRegion(at.region) : undefined);
    if (!target) return;
    if (at && target.name === region?.name) goCity(target, at);
    else goRegion(target);
  };

  // 누르거나 위의 이름으로 옮길 때는 갈 곳이 정해져 있다. 손으로 움직이면 가운데 있는 곳
  const move = (camera: Camera, byHand: boolean) => {
    if (byHand && view) look(focusOf(camera, view));
    return heading.current;
  };

  // 지도는 다시 렌더링되면 손동작이 끊겨서, 바뀌지 않는 함수를 넘긴다
  const latest = useRef({ press, move });
  useEffect(() => {
    latest.current = { press, move };
  });
  const onPress = useCallback(
    (point: MapPoint, camera: Camera) => latest.current.press(point, camera),
    []
  );
  const onMove = useCallback(
    (camera: Camera, byHand: boolean) => latest.current.move(camera, byHand),
    []
  );

  const inRegion = region
    ? cities.filter((v) => v.city.region === region.name)
    : cities;
  const shown = city ? cities.filter((v) => v.city.id === city.id) : inRegion;
  const photoCount = shown.reduce((n, v) => n + v.photos.length, 0);
  const photos = useMemo(
    () =>
      cities
        .filter(
          (v) =>
            !stripFocus ||
            (stripFocus.city
              ? v.city.id === stripFocus.city.id
              : v.city.region === stripFocus.region.name)
        )
        .flatMap((v) => v.photos)
        .sort((a, b) => b.item.done!.date.localeCompare(a.item.done!.date)),
    [cities, stripFocus]
  );
  const spots = shown.reduce((n, v) => n + v.spots, 0);

  const title = city
    ? city.name
    : region
      ? `${region.name} ${region.cities.length}곳 중 ${inRegion.length}곳`
      : `${koreaRegions().length}곳 중 ${regions.length}곳`;
  const detail = spots
    ? `${together ? '함께한 곳' : '다녀온 곳'} ${spots}곳 · 사진 ${photoCount}장`
    : '아직 기록이 없어요';

  const openAll = () =>
    region
      ? router.push({
          pathname: '/done/region',
          params: { name: region.name, ...(city ? { city: city.id } : null) },
        })
      : router.push('/done/photos');
  const openPhoto = (photo: AlbumPhoto) =>
    openPhotoViewer(
      photos.map((p) => ({
        uri: p.uri,
        path: p.path,
        caption: p.by
          ? `${p.item.title} · ${member(p.by).name}의 사진`
          : p.item.title,
        itemId: p.item.id,
        by: p.by,
        link: true,
      })),
      photos.indexOf(photo)
    );

  return (
    <View className="flex-1">
      <View className="flex-row items-center px-5 pb-1 pt-3">
        <Crumb label="전국" current={!region} onPress={goCountry} />
        {region ? (
          <>
            <Icon
              as={ChevronRight}
              size={14}
              className="text-muted-foreground"
            />
            <Crumb
              label={region.name}
              current={!city}
              onPress={() => goRegion(region)}
            />
          </>
        ) : null}
        {region && city ? (
          <>
            <Icon
              as={ChevronRight}
              size={14}
              className="text-muted-foreground"
            />
            <Crumb
              label={city.name}
              current
              onPress={() => goCity(region, city)}
            />
          </>
        ) : null}
      </View>
      <View
        className="flex-1"
        onLayout={(e) =>
          setView({
            width: e.nativeEvent.layout.width,
            height: e.nativeEvent.layout.height,
          })
        }
      >
        {view && view.width > 0 && view.height > 0 ? (
          <ZoomMap
            // 화면 크기가 바뀌면(돌리기, 접는 폰) 처음 자리부터 다시
            key={`${view.width}x${view.height}`}
            ref={map}
            view={view}
            visits={visits}
            onPress={onPress}
            onMove={onMove}
          />
        ) : null}
      </View>
      <View className="pt-3" style={{ paddingBottom: bottomInset + 8 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${title}, ${detail}. 모두 보기`}
          disabled={!spots}
          onPress={openAll}
          className="flex-row items-center px-5 active:opacity-70"
        >
          <View className="flex-1">
            <Text weight="700" size={17}>
              {title}
            </Text>
            <Text variant="muted" size={13}>
              {detail}
            </Text>
          </View>
          {spots ? (
            <>
              <Text variant="muted" size={13}>
                모두 보기
              </Text>
              <Icon
                as={ChevronRight}
                size={16}
                className="text-muted-foreground"
              />
            </>
          ) : null}
        </Pressable>
        <View style={{ height: THUMB + 10 }}>
          <ScrollView
            // 다른 곳으로 가면 맨 앞 사진부터
            key={stripFocus?.city?.id ?? stripFocus?.region.name ?? ''}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="gap-1.5 px-5 pt-2.5"
          >
            {photos.slice(0, STRIP).map((photo) => (
              <Pressable
                key={photoKey(photo)}
                accessibilityRole="imagebutton"
                accessibilityLabel={`${photo.item.title} 사진 크게 보기`}
                onPress={() => openPhoto(photo)}
                className="overflow-hidden rounded-xl bg-accent active:opacity-70"
                style={{ width: THUMB, height: THUMB }}
              >
                <PhotoImage
                  photo={photo}
                  style={{
                    width: '100%',
                    height: '100%',
                    aspectRatio: undefined,
                  }}
                  small
                />
              </Pressable>
            ))}
          </ScrollView>
        </View>
        <Text variant="muted" size={10} className="mt-2 px-5">
          지도 모양: geoBoundaries (CC BY 3.0)
        </Text>
      </View>
    </View>
  );
}

/** 지도 위의 '전국 › 경기 › 수원'. 누르면 그만큼 물러난다 */
function Crumb({
  label,
  current,
  onPress,
}: {
  label: string;
  current: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label} 보기`}
      accessibilityState={{ selected: current }}
      hitSlop={{ top: 10, bottom: 10 }}
      onPress={onPress}
      className="px-1.5 py-1 active:opacity-70"
    >
      <Text
        size={14}
        weight={current ? '700' : '500'}
        className={cn(!current && 'text-muted-foreground')}
      >
        {label}
      </Text>
    </Pressable>
  );
}
