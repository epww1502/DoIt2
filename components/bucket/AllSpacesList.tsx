import { router } from 'expo-router';
import { Heart, ListPlus, Search } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  FabMenu,
  Icon,
  InlineError,
  Text,
  TextField,
} from '@/components/atoms';
import {
  HomeAnniversaries,
  pickHomeAnniversaries,
} from '@/components/anniversary/HomeAnniversaries';
import { AddToSheet } from '@/components/space/AddToSheet';
import { SpaceSwitcher } from '@/components/space/SpaceSwitcher';
import { SpaceTag } from '@/components/space/SpaceTag';
import {
  enterSpaceOf,
  openPlaced,
  refreshOtherSpaces,
  useAllItems,
  useAllSpaceList,
  useAllSpacesSync,
} from '@/hooks/useAllSpaces';
import { useAnniversaries } from '@/hooks/useAnniversaries';
import { usePullRefresh } from '@/hooks/usePullRefresh';
import { useTabBarScroll } from '@/hooks/useTabBarShrink';
import { useBottomNoticeLift } from '@/hooks/useBottomNotice';
import { useTabBarSpace } from '@/hooks/useTabBarSpace';
import { clashDays, clashLabel } from '@/lib/bucket/allSpaces';
import { matchesQuery, sortItems } from '@/lib/bucket/search';
import { isResting } from '@/lib/bucket/types';
import { buildUpcoming } from '@/lib/bucket/upcoming';
import { upcomingSpecialDates } from '@/lib/specialDays';
import { todayKey } from '@/lib/date';
import { cn } from '@/lib/utils';
import { useBucketStore } from '@/store/useBucketStore';
import { useSettingsStore } from '@/store/useSettingsStore';

import { BucketRow, BucketRowCompact } from './BucketRow';
import {
  ALL_FILTER,
  CategoryFilter,
  matchesFilter,
  type BucketFilter,
} from './CategoryFilter';
import { EmptyState } from './EmptyState';
import { ScreenHeader } from './ScreenHeader';
import { ListWeather } from '@/components/weather/ListWeather';
import { SyncStaleNotice, useListSync } from './SyncNotice';
import { UpcomingCard } from './UpcomingCard';

/** 여기서는 여러 개 고르기를 하지 않는다 (지우기·공유는 공간마다 한다) */
const NO_SELECTION = {
  selecting: false,
  selected: false,
  onLongPress: () => {},
  onToggle: () => {},
};

/**
 * 버킷리스트 탭의 전체 보기: 모든 공간의 (아직 안 한) 항목을 한 목록에.
 * 누르면 그 항목의 공간으로 바꿔서 항목 화면을 열고, 돌아오면 다시 전체 보기다
 */
export function AllSpacesList() {
  const insets = useSafeAreaInsets();
  const tabBarSpace = useTabBarSpace();
  const noticeLift = useBottomNoticeLift();
  const tabBarScroll = useTabBarScroll();
  const refreshControl = usePullRefresh();
  useAllSpacesSync();
  const placed = useAllItems();
  const spaces = useAllSpaceList();
  const sync = useListSync();
  const others = useBucketStore((s) => s.othersSync);
  const sort = useSettingsStore((s) => s.bucketSort);
  const compact = useSettingsStore((s) => s.bucketView) === 'compact';
  const [filter, setFilter] = useState<BucketFilter>(ALL_FILTER);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  /** 무엇을 담으려고 공간을 고르는 중인지 */
  const [adding, setAdding] = useState<'/item/new' | '/anniversary/new' | null>(
    null
  );
  const anniversaries = useAnniversaries();

  const today = todayKey();
  const todo = useMemo(
    () => placed.filter(({ item }) => !item.done && !isResting(item, today)),
    [placed, today]
  );
  const shown = useMemo(() => {
    const byItem = new Map(todo.map((p) => [p.item, p]));
    return sortItems(
      todo
        .map((p) => p.item)
        .filter((it) => matchesFilter(it, filter) && matchesQuery(it, query)),
      // '하고 싶어요' 수는 공간마다 따로 받아서 여기서는 최근에 담은 순으로
      sort === 'wanted' ? 'recent' : sort
    ).map((it) => byItem.get(it)!);
  }, [todo, filter, query, sort]);
  const upcoming = useMemo(
    () =>
      buildUpcoming(
        placed.map((p) => p.item),
        today
      ),
    [placed, today]
  );
  const specialDays = useSettingsStore((s) => s.specialDays);
  // 특별한 날만 있어도 보인다 (아직 아무것도 안 담았으면 담기 안내가 먼저)
  const special = useMemo(
    () =>
      specialDays && placed.length > 0
        ? (upcomingSpecialDates(today)[0] ?? null)
        : null,
    [specialDays, placed.length, today]
  );
  const clash = useMemo(() => clashDays(placed, today)[0], [placed, today]);

  const home = pickHomeAnniversaries(anniversaries, today);
  const showAnniversary = home.big !== null || home.lines.length > 0;

  const loading = others.status === 'loading' || sync.kind === 'loading';
  const failed = spaces.filter((s) => others.failed.includes(s.id));
  const searching = searchOpen && query.trim() !== '';
  const closeSearch = () => {
    setQuery('');
    setSearchOpen(false);
  };

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
      <ListWeather />
      <ScreenHeader
        title="우리의 버킷리스트"
        subtitle={`모든 공간에서 ${todo.length}개가 기다리고 있어요`}
        right={<SpaceSwitcher onList />}
      />
      <SyncStaleNotice sync={sync} />
      {failed.length > 0 ? (
        <InlineError
          className="mx-5 mb-3"
          message={
            failed.length === 1
              ? `'${failed[0].name}' 목록을 새로 받지 못했어요`
              : `공간 ${failed.length}곳의 목록을 새로 받지 못했어요`
          }
          onRetry={() => void refreshOtherSpaces()}
        />
      ) : null}
      <CategoryFilter
        value={filter}
        onChange={setFilter}
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={searchOpen ? '검색 닫기' : '검색'}
            onPress={() => (searchOpen ? closeSearch() : setSearchOpen(true))}
            className={cn(
              'h-10 w-10 items-center justify-center rounded-lg active:opacity-70',
              searchOpen ? 'bg-primary' : 'bg-accent'
            )}
          >
            <Icon
              as={Search}
              size={18}
              className={
                searchOpen ? 'text-primary-foreground' : 'text-muted-foreground'
              }
            />
          </Pressable>
        }
      />
      {searchOpen ? (
        <View className="px-5 pt-3">
          <TextField
            variant="search"
            value={query}
            onChangeText={setQuery}
            placeholder="모든 공간에서 찾기"
            autoFocus
            returnKeyType="search"
          />
        </View>
      ) : null}
      <View className="h-3" />
      <FlatList
        showsVerticalScrollIndicator={false}
        {...tabBarScroll}
        refreshControl={refreshControl}
        data={shown}
        keyExtractor={(p) => `${p.spaceId}:${p.item.id}`}
        renderItem={({ item: p }) => {
          const Row = compact ? BucketRowCompact : BucketRow;
          return (
            <Row
              {...NO_SELECTION}
              item={p.item}
              onOpen={() => openPlaced(p)}
              tag={<SpaceTag spaceId={p.spaceId} inline />}
            />
          );
        }}
        contentContainerClassName={cn(
          'grow px-5 pt-1',
          compact ? 'gap-2' : 'gap-3'
        )}
        contentContainerStyle={{ paddingBottom: tabBarSpace + 88 }}
        ListHeaderComponent={
          !searching && (upcoming.total > 0 || special || showAnniversary) ? (
            <View className="gap-3">
              <HomeAnniversaries placed={anniversaries} today={today} />
              <UpcomingCard
                upcoming={upcoming}
                special={special}
                note={clash ? clashLabel(clash) : undefined}
              />
            </View>
          ) : undefined
        }
        ListFooterComponent={
          loading && shown.length > 0 ? (
            <View className="flex-row items-center justify-center gap-2 py-3">
              <ActivityIndicator size="small" />
              <Text variant="muted" size={12}>
                다른 공간도 불러오고 있어요
              </Text>
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          loading && todo.length === 0 ? (
            <View className="flex-1 items-center justify-center gap-3 py-16">
              <ActivityIndicator />
              <Text variant="muted">모든 공간을 불러오고 있어요</Text>
            </View>
          ) : todo.length === 0 ? (
            <EmptyState
              title="아직 담은 게 없어요"
              description="어느 공간에든 담으면 여기에 모여요."
              actionLabel="담기"
              onAction={() => setAdding('/item/new')}
            />
          ) : (
            <EmptyState
              title={
                searching
                  ? `'${query.trim()}'에 맞는 게 없어요`
                  : '여기엔 아직 없어요'
              }
              description="다른 말로 찾아보거나 카테고리를 바꿔봐요."
            />
          )
        }
      />
      <FabMenu
        accessibilityLabel="새로 담기"
        bottom={tabBarSpace + noticeLift + 12}
        items={[
          {
            label: '기념일 추가',
            icon: Heart,
            onPress: () => setAdding('/anniversary/new'),
          },
          {
            label: '버킷리스트 담기',
            icon: ListPlus,
            onPress: () => setAdding('/item/new'),
          },
        ]}
      />
      <AddToSheet
        visible={adding !== null}
        onClose={() => setAdding(null)}
        onPick={(spaceId) => {
          setAdding(null);
          enterSpaceOf(spaceId);
          if (adding) router.push(adding);
        }}
      />
    </View>
  );
}
