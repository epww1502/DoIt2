import dayjs from 'dayjs';
import { router, useIsFocused, useScrollToTop } from 'expo-router';
import { SlidersHorizontal } from 'lucide-react-native';
import {
  type ComponentRef,
  useCallback,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Icon, Text } from '@/components/atoms';
import { ItemIcon } from '@/components/bucket/ItemIcon';
import { PlateDiceIcon } from '@/components/bucket/PlateDiceIcon';
import { useSurface } from '@/hooks/useSurface';
import {
  ALL_FILTER,
  CategoryFilter,
  matchesFilter,
  type BucketFilter,
} from '@/components/bucket/CategoryFilter';
import { EmptyState } from '@/components/bucket/EmptyState';
import { useReviewCtx } from '@/hooks/useReviewCtx';
import { shownRating } from '@/lib/bucket/reviews';
import { SyncEmpty, useListSync } from '@/components/bucket/SyncNotice';
import { PickFan } from '@/components/bucket/PickFan';
import { PickSlot } from '@/components/bucket/PickSlot';
import { TodoPills } from '@/components/bucket/TodoPills';
import { ScreenHeader } from '@/components/bucket/ScreenHeader';
import {
  activePickFilterCount,
  maxKmLabel,
  pickFilterSummary,
  PickFilterSheet,
  type PickFilter,
} from '@/components/bucket/PickFilterSheet';
import { SpaceSwitcher } from '@/components/space/SpaceSwitcher';
import { WeatherBanner } from '@/components/bucket/WeatherBanner';
import { useMyPosition } from '@/hooks/useMyPosition';
import { usePlacesWeather } from '@/hooks/usePlacesWeather';
import { useTodayWeather } from '@/hooks/useTodayWeather';
import {
  distanceKm,
  distanceLabel,
  nearestItem,
  withinDistance,
} from '@/lib/bucket/distance';
import { hapticSuccess } from '@/lib/haptics';
import {
  getCategory,
  isResting,
  itemTodos,
  KIND_META,
  settingTag,
  type BucketItem,
} from '@/lib/bucket/types';
import { todayKey } from '@/lib/date';
import { cn } from '@/lib/utils';
import { WeatherBackdrop } from '@/components/weather/WeatherBackdrop';
import {
  WEATHER_PUPPY_HEIGHT,
  WeatherPuppy,
} from '@/components/weather/WeatherPuppy';
import { weatherKey, weatherSceneOf } from '@/lib/weather';
import { useBucketStore } from '@/store/useBucketStore';
import { trackStep } from '@/lib/steps';
import { usePrimaryColor, useSettingsStore } from '@/store/useSettingsStore';
import { useTabBarSpace } from '@/hooks/useTabBarSpace';
import { WantRow } from '@/components/bucket/WantButton';
import { useMemberLookup } from '@/store/useMembersStore';
import { useItemWants } from '@/hooks/useItemWants';
import { useTogether } from '@/hooks/useTogether';

/**
 * 하나 뽑는다. weight가 크면 더 잘 뽑힌다 ('하고 싶어요'를 많이 받은 것).
 * 직전에 뽑힌 것(except)은 뺀다 (하나뿐이면 그대로)
 */
function randomOf<T>(list: T[], except?: T, weight?: (item: T) => number): T {
  if (list.length <= 1) return list[0];
  const pool = list.filter((it) => it !== except);
  const weights = pool.map((it) => Math.max(1, weight?.(it) ?? 1));
  let roll = Math.random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) {
    roll -= weights[i];
    if (roll < 0) return pool[i];
  }
  return pool[pool.length - 1];
}

/** 가운데 카드가 넉넉히 들어가는 높이. 이보다 좁은 폰에서는 강아지를 빼고 눈·비만 내린다 */
const CARD_ROOM = 236;
/** 뽑힌 카드와 '하고 싶어요' 줄이 다 들어가는 높이. 이보다 좁으면 카드의 글을 줄인다 */
const RESULT_ROOM = 350;

export default function PickScreen() {
  // SafeAreaView는 탭을 처음 열 때 위 여백이 한 박자 늦게 들어가서 화면이 튄다.
  // 첫 렌더부터 있는 값으로 준다 (오프라인 띠가 있으면 루트의 SafeAreaProvider가 겹치는 만큼만 준다)
  const insets = useSafeAreaInsets();
  const items = useBucketStore((state) => state.items);
  const updateItem = useBucketStore((state) => state.updateItem);
  const primary = usePrimaryColor();
  // 함께 쓰는 공간이면 '하고 싶어요'를 많이 받은 것이 더 잘 뽑힌다
  const pickSpaceId = useBucketStore((state) => state.spaceId);
  const together = useTogether();
  const wants = useItemWants(together ? pickSpaceId : null);
  const member = useMemberLookup(together ? pickSpaceId : null);
  const tabBarSpace = useTabBarSpace();
  const surface = useSurface();
  const reviewCtx = useReviewCtx();
  // 공간 목록을 아직 못 받았으면 '없음' 대신 불러오는 중·다시 시도
  const sync = useListSync();
  const pickStyle = useSettingsStore((s) => s.pickStyle);
  const redoMinRating = useSettingsStore((s) => s.redoMinRating);
  const setRedoMinRating = useSettingsStore((s) => s.setRedoMinRating);
  const [filter, setFilter] = useState<BucketFilter>(ALL_FILTER);
  const [currentId, setCurrentId] = useState<string | null>(null);
  /** 촤르륵 지나가는 중인 카드들. null이면 멈춰 있음 */
  // 카드를 펼쳐 뽑는 중이면 뽑힌 항목 (애니메이션이 끝나면 결과로)
  const [drawing, setDrawing] = useState<BucketItem | null>(null);
  const isShuffling = drawing !== null;
  const [includeOutdoor, setIncludeOutdoor] = useState(false);
  /** 이미 함께한 것도 다시 뽑을지 */
  const [includeDone, setIncludeDone] = useState(false);
  const {
    state: weatherState,
    reload: reloadWeather,
    turnOn: turnOnWeather,
  } = useTodayWeather();
  /** 실내만 / 실외만 뽑기 */
  const [settingFilter, setSettingFilter] =
    useState<PickFilter['setting']>('all');

  // 눈·비 오는 날 배경. 다른 탭을 보는 동안은 멈추게 아예 뺀다
  const weatherScene = useSettingsStore((s) => s.weatherScene);
  const focused = useIsFocused();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  // 보고 있는 탭을 한 번 더 누르면 맨 위로
  useScrollToTop(scrollRef);
  const shownWeather =
    weatherScene && focused && weatherState.status === 'ready'
      ? weatherState.weather
      : null;
  const scene = shownWeather && weatherSceneOf(shownWeather);
  /** 카드 자리와 강아지 자리를 더한 높이 */
  const [stageHeight, setStageHeight] = useState(0);

  // 내 위치 날씨 (장소 좌표가 없는 항목은 이걸로 판단한다)
  const hereIsRainy =
    weatherState.status === 'ready' && weatherState.weather.isRainy;

  // 거리 조건 (내 위치에서). 앱을 다시 켜면 풀린다
  const [maxKm, setMaxKm] = useState<number | null>(null);
  const [includeNoPlace, setIncludeNoPlace] = useState(true);
  const position = useMyPosition(maxKm !== null);
  const { here, locate } = position;

  /** 거리와 비를 뺀 나머지 조건에 맞는지 */
  const matchesPick = useCallback(
    (
      it: BucketItem,
      f: Pick<PickFilter, 'setting' | 'includeDone' | 'minRating'>
    ) =>
      // 해본 것은 '이미 해본 것도 포함'을 켜고, 설정한 별점 이상일 때만
      // 매년 하기 중 쉬는 것은 빼고
      (!it.done
        ? !isResting(it, todayKey())
        : f.includeDone &&
          (f.minRating <= 1 ||
            (shownRating(it, reviewCtx) ?? 0) >= f.minRating)) &&
      (f.setting === 'all' || it.setting === f.setting) &&
      matchesFilter(it, filter),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filter, reviewCtx.userId, reviewCtx.inSpace]
  );
  /** 거리를 따지기 전 (맞는 게 없을 때 가장 가까운 것을 찾는다) */
  const anyDistance = useMemo(
    () =>
      items.filter((it) =>
        matchesPick(it, {
          setting: settingFilter,
          includeDone,
          minRating: redoMinRating,
        })
      ),
    [items, matchesPick, settingFilter, includeDone, redoMinRating]
  );
  const filtered = useMemo(
    () =>
      anyDistance.filter((it) =>
        withinDistance(it, { here, maxKm, includeNoPlace })
      ),
    [anyDistance, here, maxKm, includeNoPlace]
  );

  // 장소 좌표가 있는 실외 항목은 그 장소의 날씨를 따로 본다
  const outdoorPlaces = useMemo(
    () =>
      filtered
        .filter((it) => it.setting === 'outdoor' && it.place)
        .map((it) => it.place!),
    [filtered]
  );
  const placesWeather = usePlacesWeather(outdoorPlaces);

  /** 이 실외 항목을 할 곳에 오늘 비가 오는지 */
  const isRainyFor = useCallback(
    (it: BucketItem) => {
      const placeWeather = it.place
        ? placesWeather[weatherKey(it.place)]
        : undefined;
      // 장소 날씨를 아직 못 받았으면 내 위치 날씨로 대신
      return placeWeather ? placeWeather.isRainy : hereIsRainy;
    },
    [placesWeather, hereIsRainy]
  );

  // 비 오는 곳의 실외 항목은 뺀다 ('실외도 포함'을 켜면 같이 뽑는다)
  const rainyOutdoor = useMemo(
    () => filtered.filter((it) => it.setting === 'outdoor' && isRainyFor(it)),
    [filtered, isRainyFor]
  );
  const candidates = useMemo(() => {
    if (includeOutdoor) return filtered;
    const rainyIds = new Set(rainyOutdoor.map((it) => it.id));
    return filtered.filter((it) => !rainyIds.has(it.id));
  }, [filtered, rainyOutdoor, includeOutdoor]);
  const excludedCount = filtered.length - candidates.length;
  /** 비 때문에 뺄 게 있거나 내 위치에 비가 오면 '실외 포함' 스위치를 보여준다 */
  const rainMatters = hereIsRainy || rainyOutdoor.length > 0;
  // 뽑힌 게 지워지거나 해낸 것이 되면 자연스럽게 결과가 사라진다
  const current: BucketItem | null =
    candidates.find((it) => it.id === currentId) ?? null;

  /** 뽑는 범위가 바뀌면 지금 결과를 지운다 */
  const resetPick = () => {
    setDrawing(null);
    setCurrentId(null);
  };

  const changeFilter = (next: BucketFilter) => {
    resetPick();
    setFilter(next);
  };

  const [filterOpen, setFilterOpen] = useState(false);
  const pickFilter: PickFilter = {
    setting: settingFilter,
    includeDone,
    minRating: redoMinRating,
    includeOutdoor,
    maxKm,
    includeNoPlace,
  };
  /** 이 조건을 적용하면 몇 개 중에서 뽑는지 (시트에서 움직이는 동안 보여준다) */
  const countOf = (f: PickFilter) =>
    items.filter(
      (it) =>
        matchesPick(it, f) &&
        withinDistance(it, { here, ...f }) &&
        (f.includeOutdoor || it.setting !== 'outdoor' || !isRainyFor(it))
    ).length;
  const filterCount = activePickFilterCount(pickFilter);
  const filterSummary = pickFilterSummary(pickFilter);

  const applyPickFilter = (next: PickFilter) => {
    resetPick();
    setSettingFilter(next.setting);
    setIncludeDone(next.includeDone);
    setRedoMinRating(next.minRating);
    setIncludeOutdoor(next.includeOutdoor);
    setMaxKm(next.maxKm);
    setIncludeNoPlace(next.includeNoPlace);
  };
  const openFilter = () => {
    // 이미 허용했으면 위치를 새로 찾는다 (여기서는 권한을 묻지 않는다)
    void locate();
    setFilterOpen(true);
  };
  // 거리 때문에 뽑을 게 없으면 가장 가까운 것까지 넓히게
  const nearest =
    maxKm !== null && here && filtered.length === 0
      ? nearestItem(anyDistance, here)
      : null;

  const shuffle = () => {
    if (candidates.length === 0 || isShuffling) return;
    // 처음 뽑아 봤으면 버킷리스트 위의 '뽑아 보세요' 안내를 더 띄우지 않는다
    if (!useSettingsStore.getState().pickTried) {
      useSettingsStore.getState().setPickTried(true);
      trackStep('first_pick');
    }
    // 직전에 뽑힌 것은 되도록 피한다
    // '하고 싶어요' 한 명마다 한 번 더 뽑힐 기회 (아무도 안 눌렀으면 모두 같게)
    const picked = randomOf(
      candidates,
      current ?? undefined,
      (it) => 1 + wants.countOf(it.id)
    );
    if (pickStyle === 'none') {
      // 설정에서 애니메이션을 끄면 바로 결과
      setCurrentId(picked.id);
      return;
    }
    setCurrentId(null);
    setDrawing(picked);
  };

  // 가운데 카드가 뒤집히면 그게 결과
  const onDrawEnd = useCallback(() => {
    hapticSuccess();
    if (drawing) setCurrentId(drawing.id);
    setDrawing(null);
  }, [drawing]);

  // 이미 해본 것만 남아서 뽑을 게 없을 때 안내하려고
  const doneInFilter = items.filter(
    (it) => it.done && matchesFilter(it, filter)
  ).length;
  /** 해본 건 있지만 별점이 낮아서 다 빠졌는지 */
  const lowRatedOnly = includeDone && redoMinRating > 1 && doneInFilter > 0;
  const category = current ? getCategory(current.category) : null;
  const decided = current && !isShuffling;
  /** 카드 아래에 '하고 싶어요' 줄이 붙는지. 붙으면 그 줄이 잘리지 않게 카드를 줄인다 */
  const wantRow = Boolean(decided && together && !current.done);
  /** 카드에 줄이 더 있으면(할 것, 거리) 그만큼 아이콘을 더 줄인다 */
  const extraLines =
    !!current &&
    (itemTodos(current).length > 0 || Boolean(here && current.place));
  /** 작은 폰: 스크롤 없이 들어가게 할 것은 개수만, 권하는 말은 뺀다 */
  const tight = wantRow && stageHeight > 0 && stageHeight < RESULT_ROOM;
  const iconSize = !wantRow ? 88 : extraLines ? 44 : 60;

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
      {shownWeather && scene ? (
        <WeatherBackdrop scene={scene} intensity={shownWeather.intensity} />
      ) : null}
      <ScreenHeader
        right={<SpaceSwitcher />}
        title="오늘 뭐 하지?"
        subtitle="고민될 땐 버킷리스트에서 하나 뽑아봐요"
      />

      {items.length === 0 && sync.kind !== 'ok' ? (
        <SyncEmpty sync={sync} />
      ) : items.length === 0 ? (
        <EmptyState
          title="뽑을 게 없어요"
          description="버킷리스트를 먼저 담아주세요."
          actionLabel="버킷리스트 담으러 가기"
          onAction={() => router.push('/item/new')}
        />
      ) : (
        <View className="flex-1">
          <WeatherBanner
            state={weatherState}
            onReload={reloadWeather}
            onTurnOn={turnOnWeather}
            rainMatters={rainMatters}
            includeOutdoor={includeOutdoor}
            excludedCount={excludedCount}
          />
          {/* 뽑기 조건: 켜진 조건 요약 + 필터 버튼 (누르면 시트) */}
          <View className="mx-5 mb-3 flex-row items-center gap-2">
            <Text
              size={13}
              numberOfLines={1}
              className={cn(
                'flex-1',
                filterCount > 0 ? 'text-primary' : 'text-muted-foreground'
              )}
            >
              {filterCount > 0 ? filterSummary : '모든 버킷리스트에서 뽑아요'}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                filterCount > 0
                  ? `뽑기 조건 ${filterCount}개 적용 중`
                  : '뽑기 조건'
              }
              onPress={openFilter}
              className={cn(
                'h-9 flex-row items-center gap-1.5 rounded-lg px-3 active:opacity-70',
                filterCount > 0 ? 'bg-primary' : 'bg-accent'
              )}
            >
              <Icon
                as={SlidersHorizontal}
                size={15}
                className={
                  filterCount > 0
                    ? 'text-primary-foreground'
                    : 'text-muted-foreground'
                }
              />
              <Text
                size={13}
                weight="600"
                className={
                  filterCount > 0
                    ? 'text-primary-foreground'
                    : 'text-muted-foreground'
                }
              >
                {filterCount > 0 ? `조건 ${filterCount}` : '조건'}
              </Text>
            </Pressable>
          </View>
          <CategoryFilter value={filter} onChange={changeFilter} />

          <View
            className="flex-1"
            onLayout={(e) => setStageHeight(e.nativeEvent.layout.height)}
          >
            {drawing ? (
              <View className="flex-1 justify-center">
                {pickStyle === 'slot' ? (
                  <PickSlot
                    candidates={candidates}
                    picked={drawing}
                    onEnd={onDrawEnd}
                  />
                ) : (
                  <PickFan picked={drawing} onEnd={onDrawEnd} />
                )}
              </View>
            ) : (
              // 위 옵션이 늘어 공간이 좁아도 카드가 아래 버튼과 겹치지 않게 스크롤 안에 둔다
              <ScrollView
                showsVerticalScrollIndicator={false}
                ref={scrollRef}
                // 다 들어가면 당겨도 움직이지 않게
                alwaysBounceVertical={false}
                className="flex-1"
                contentContainerClassName={cn(
                  'grow justify-center px-5',
                  wantRow ? 'py-2' : 'py-3'
                )}
              >
                {/* 뽑힌 카드를 누르면 바로 그 항목으로 */}
                <Pressable
                  accessibilityRole={decided ? 'button' : undefined}
                  accessibilityLabel={
                    decided ? `${current.title} 자세히 보기` : undefined
                  }
                  disabled={!decided}
                  onPress={() =>
                    current &&
                    router.push({
                      pathname: '/item/[id]',
                      params: { id: current.id },
                    })
                  }
                  className={cn(
                    'items-center justify-center rounded-3xl border-2 active:opacity-80',
                    wantRow ? 'gap-1.5 p-4' : 'min-h-[200px] gap-2 p-5',
                    decided
                      ? 'border-primary bg-card'
                      : 'border-dashed border-border bg-card'
                  )}
                >
                  {current && category ? (
                    <>
                      <ItemIcon
                        item={current}
                        size={iconSize}
                        iconSize={Math.round(iconSize * 0.48)}
                        bare
                      />
                      <Text
                        weight="700"
                        size={wantRow ? 22 : 24}
                        numberOfLines={2}
                        className="text-center"
                      >
                        {current.title}
                      </Text>
                      <Text variant="muted" className="text-center">
                        {[
                          KIND_META[current.kind].label,
                          category.label,
                          settingTag(current.setting),
                          current.location,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                      {here && current.place ? (
                        <Text weight="600" size={13} className="text-primary">
                          {`여기서 ${distanceLabel(distanceKm(here, current.place))}`}
                        </Text>
                      ) : null}
                      {/* 할 것이 있으면 무엇을 할지 같이 보여준다 */}
                      {!tight ? (
                        <TodoPills
                          todos={itemTodos(current)}
                          className="mt-1 justify-center"
                        />
                      ) : itemTodos(current).length > 0 ? (
                        <Text weight="600" size={13} className="text-primary">
                          할 것 {itemTodos(current).length}개
                        </Text>
                      ) : null}
                      {current.done ? (
                        <Text size={12} className="text-muted-foreground">
                          {dayjs(current.done.date).format('YYYY년 M월 D일')}에
                          해봤어요
                        </Text>
                      ) : null}
                      {decided && !tight ? (
                        <Text
                          weight="600"
                          className={cn('text-primary', !wantRow && 'mt-2')}
                        >
                          {current.done
                            ? '한 번 더 어때요?'
                            : current.kind === 'place'
                              ? '오늘은 여기 어때요?'
                              : '오늘은 이거 어때요?'}
                        </Text>
                      ) : null}
                    </>
                  ) : (
                    <>
                      {/* 뽑을 게 없을 땐 아이콘 없이 안내 글만 */}
                      {candidates.length > 0 ? (
                        <PlateDiceIcon
                          size={52}
                          color={primary}
                          cutout={surface.card}
                          strokeWidth={1.6}
                        />
                      ) : null}
                      <Text variant="muted" className="text-center">
                        {candidates.length > 0
                          ? `${candidates.length}개 중에서 하나를 골라드릴게요`
                          : nearest
                            ? `${maxKmLabel(maxKm)}에는 없어요.\n가장 가까운 '${nearest.item.title}'까지 ${distanceLabel(nearest.km)}예요`
                            : excludedCount > 0
                              ? "비 때문에 실외를 빼니 뽑을 게 없어요.\n조건에서 '비 와도 실외 포함'을 켜보세요"
                              : !includeDone && doneInFilter > 0
                                ? "여기 있는 건 다 해봤어요!\n조건에서 '이미 해본 것도 포함'을 켜보세요"
                                : lowRatedOnly
                                  ? `${redoMinRating}점 이상인 게 없어요.\n조건에서 최소 별점을 낮춰보세요`
                                  : '여기엔 아직 담긴 게 없어요'}
                      </Text>
                    </>
                  )}
                </Pressable>
                {nearest ? (
                  <View className="mt-3">
                    <Button
                      size="md"
                      variant="outline"
                      label={
                        nearest.step === null
                          ? '거리 상관없이 뽑기'
                          : `${nearest.step}km까지 넓히기`
                      }
                      onPress={() => setMaxKm(nearest.step)}
                    />
                  </View>
                ) : null}
                {/* 뽑은 것을 상대에게 바로 물어보기 (함께 쓰는 공간에서만) */}
                {current && wantRow ? (
                  <View className="mt-3">
                    <WantRow
                      mine={wants.wantedByMe(current.id)}
                      wanters={wants.wantersOf(current.id).map(member)}
                      onPress={() => void wants.toggle(current.id)}
                    />
                  </View>
                ) : null}
              </ScrollView>
            )}
            {/* 결과가 나오면 자리가 좁아져서 뽑기 전에만 */}
            {scene &&
            !drawing &&
            !current &&
            stageHeight >= CARD_ROOM + WEATHER_PUPPY_HEIGHT ? (
              <WeatherPuppy scene={scene} />
            ) : null}
          </View>

          {/* 결과가 나오면 두 버튼을 한 줄로: 카드가 스크롤 없이 들어가게 */}
          <View
            className="flex-row gap-2 px-5 pt-2"
            style={{ paddingBottom: tabBarSpace + 12 }}
          >
            <Button
              className="flex-1"
              label={current ? '다시 뽑기' : '뽑기'}
              variant={decided ? 'outline' : 'primary'}
              disabled={candidates.length === 0 || isShuffling}
              onPress={shuffle}
            />
            {decided ? (
              <Button
                className="flex-[1.6]"
                label={current.kind === 'place' ? '여기 가자!' : '이거 하자!'}
                onPress={() => {
                  // 하기로 했으면 바로 진행 중으로 (항목 화면에서 다시 '시작하기'를 누르지 않게)
                  if (!current.done && !current.started) {
                    updateItem(current.id, { started: { date: todayKey() } });
                  }
                  router.push({
                    pathname: '/item/[id]',
                    params: { id: current.id },
                  });
                }}
              />
            ) : null}
          </View>
        </View>
      )}
      <PickFilterSheet
        visible={filterOpen}
        value={pickFilter}
        rainMatters={rainMatters}
        position={position}
        onLocate={() => void locate(true)}
        countOf={countOf}
        noPlaceCount={items.filter((it) => !it.done && !it.place).length}
        onApply={applyPickFilter}
        onClose={() => setFilterOpen(false)}
      />
    </View>
  );
}
