import dayjs from 'dayjs';
import { router, useLocalSearchParams } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

import { Chip, Icon, NavBar, Text } from '@/components/atoms';
import { AlbumCell } from '@/components/bucket/AlbumCell';
import { StarRating } from '@/components/bucket/StarRating';
import { usePhotoLikes } from '@/hooks/usePhotoLikes';
import { useReviewCtx } from '@/hooks/useReviewCtx';
import { photoKey, type AlbumPhoto } from '@/lib/bucket/album';
import { viewForMe } from '@/lib/bucket/reviews';
import type { BucketItem } from '@/lib/bucket/types';
import { koreaRegion, koreaRegions } from '@/lib/korea/regions';
import { cityVisits } from '@/lib/korea/visits';
import { useBucketStore } from '@/store/useBucketStore';
import { useMemberLookup } from '@/store/useMembersStore';
import { openPhotoViewer } from '@/store/usePhotoViewerStore';
import { useSpace } from '@/store/useSpaceStore';

const COLUMNS = 3;
const GAP = 4;
const SIDE = 20;

/** 색칠 지도에서 보던 시·도의 사진과 기록 모두 보기. 위에서 시·군·구를 고른다 */
export default function RegionScreen() {
  const { name, city } = useLocalSearchParams<{
    name: string;
    city?: string;
  }>();
  const region = koreaRegion(name) ?? koreaRegions()[0];
  const items = useBucketStore((s) => s.items);
  const spaceId = useBucketStore((s) => s.spaceId);
  const reviewCtx = useReviewCtx();
  const member = useMemberLookup(spaceId);
  const shared = (useSpace(spaceId)?.memberCount ?? 0) > 1;
  const likes = usePhotoLikes(shared ? spaceId : null);
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [picked, setPicked] = useState<string | null>(city ?? null);

  const visits = useMemo(
    () => cityVisits(items).filter((v) => v.city.region === region.name),
    [items, region]
  );
  const current = visits.find((v) => v.city.id === picked) ?? null;

  const shown = current ? [current] : visits;
  const photos = shown
    .flatMap((v) => v.photos)
    .sort((a, b) => b.item.done!.date.localeCompare(a.item.done!.date));
  const spots = shown.reduce((n, v) => n + v.spots, 0);
  const records = [...new Set(shown.flatMap((v) => v.items))].sort((a, b) =>
    (b.done?.date ?? '').localeCompare(a.done?.date ?? '')
  );
  const cell = Math.floor((width - SIDE * 2 - GAP * (COLUMNS - 1)) / COLUMNS);

  const pick = (id: string) => setPicked((now) => (now === id ? null : id));
  const open = (photo: AlbumPhoto) =>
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
    <SafeAreaView edges={['top']} className="flex-1 bg-background">
      <NavBar title={region.name} />
      {visits.length > 1 ? (
        <View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="gap-2 px-5 pt-3"
          >
            <Chip
              label="전체"
              selected={!current}
              onPress={() => setPicked(null)}
            />
            {visits.map((v) => (
              <Chip
                key={v.city.id}
                label={
                  v.photos.length
                    ? `${v.city.name} ${v.photos.length}`
                    : v.city.name
                }
                selected={current === v}
                onPress={() => pick(v.city.id)}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: SIDE,
          paddingTop: 14,
          paddingBottom: insets.bottom + 32,
        }}
      >
        {visits.length === 0 ? (
          <View className="items-center gap-1 py-8">
            <Text weight="700" size={16}>
              {`${region.name}에는 아직 기록이 없어요`}
            </Text>
            <Text variant="muted" size={13} className="text-center">
              장소를 고른 기록을 남기면 지도가 칠해져요.
            </Text>
          </View>
        ) : (
          <>
            <Text weight="700" size={15} className="pb-3">
              {[
                current?.city.name,
                `다녀온 곳 ${spots}곳`,
                photos.length ? `사진 ${photos.length}장` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
            <View className="flex-row flex-wrap" style={{ gap: GAP }}>
              {photos.map((photo, i) => (
                <AlbumCell
                  key={`${photoKey(photo)}-${i}`}
                  photo={photo}
                  size={cell}
                  likes={likes.countOf(photo.path)}
                  onPress={() => open(photo)}
                />
              ))}
            </View>
            <View className="gap-1 pt-3">
              {records.map((item) => (
                <RecordRow key={item.id} item={viewForMe(item, reviewCtx)} />
              ))}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

/** 이 지역의 기록 한 줄. 누르면 그 기록으로 */
function RecordRow({ item }: { item: BucketItem }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() =>
        router.push({ pathname: '/item/[id]', params: { id: item.id } })
      }
      className="min-h-[56px] flex-row items-center gap-3 active:opacity-70"
    >
      <View className="flex-1 gap-0.5">
        <Text weight="600" size={15} numberOfLines={1}>
          {item.title}
        </Text>
        <Text variant="muted" size={12} numberOfLines={1}>
          {item.done
            ? dayjs(item.done.date).format('YYYY년 M월 D일')
            : '아직 목록에 있어요'}
        </Text>
      </View>
      {item.done && item.done.rating > 0 ? (
        <StarRating value={item.done.rating} size={12} />
      ) : null}
      <Icon as={ChevronRight} size={16} className="text-muted-foreground" />
    </Pressable>
  );
}
