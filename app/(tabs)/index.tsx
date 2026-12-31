import dayjs from 'dayjs';
import { router } from 'expo-router';
import {
  ChevronRight,
  Gift,
  Heart,
  LayoutGrid,
  List,
  ListPlus,
  Map as MapIcon,
  Rows3,
  Repeat as RepeatIcon,
  Search,
  SlidersHorizontal,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { type ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  SectionList,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTogether } from '@/hooks/useTogether';
import { useYearRecap } from '@/hooks/useYearRecap';
import {
  HomeAnniversaries,
  pickHomeAnniversaries,
} from '@/components/anniversary/HomeAnniversaries';
import { useAllSpacesOn } from '@/hooks/useAllSpaces';
import { useAnniversaries } from '@/hooks/useAnniversaries';
import { usePullRefresh } from '@/hooks/usePullRefresh';
import { showAlert } from '@/lib/dialog';
import {
  ActionSheet,
  Chip,
  FabMenu,
  Icon,
  ProgressBar,
  Text,
  TextField,
  Segmented,
} from '@/components/atoms';
import { BucketRow, BucketRowCompact } from '@/components/bucket/BucketRow';
import { useItemWants } from '@/hooks/useItemWants';
import { ItemIcon } from '@/components/bucket/ItemIcon';
import { hasMapSpot, ItemsMap } from '@/components/bucket/ItemsMap';
import {
  ALL_FILTER,
  CategoryFilter,
  matchesFilter,
  type BucketFilter,
} from '@/components/bucket/CategoryFilter';
import { AllSpacesList } from '@/components/bucket/AllSpacesList';
import { AfterPlanCard } from '@/components/bucket/AfterPlanCard';
import { AwaitingReviews } from '@/components/bucket/AwaitingReviews';
import { BackupCard, useBackupNudge } from '@/components/space/BackupCard';
import { InProgressSection } from '@/components/bucket/InProgressSection';
import { UpcomingCard } from '@/components/bucket/UpcomingCard';
import { useWeekendRow, WeekendRow } from '@/components/weekend/WeekendRow';
import { afterPlans } from '@/lib/bucket/afterPlan';
import { buildUpcoming } from '@/lib/bucket/upcoming';
import { dday } from '@/lib/anniversary/dates';
import { mixUpcoming, upcomingAnniversaries } from '@/lib/anniversary/upcoming';
import { ANNIVERSARY_STYLE } from '@/constants/anniversaryStyle';
import { useThemeMode } from '@/contexts/ThemeModeContext';
import { upcomingSpecialDates } from '@/lib/specialDays';
import { EmptyState } from '@/components/bucket/EmptyState';
import {
  SyncEmpty,
  SyncStaleNotice,
  useListSync,
} from '@/components/bucket/SyncNotice';
import { ScreenHeader } from '@/components/bucket/ScreenHeader';
import { ListWeather } from '@/components/weather/ListWeather';
import {
  SelectionDeleteBar,
  SelectionHeader,
} from '@/components/bucket/SelectionBar';
import { SpaceSwitcher } from '@/components/space/SpaceSwitcher';
import { ChristmasHomeCard } from '@/components/christmas/ChristmasHomeCard';
import { HomeSeasonCard } from '@/components/bucket/HomeSeasonCard';
import { YearReportBanner } from '@/components/bucket/YearReportBanner';
import { HomeTipCard } from '@/components/bucket/HomeTipCard';
import { OldWishCard } from '@/components/bucket/OldWishCard';
import { InviteCard } from '@/components/space/InviteCard';
import { useWeekendAsk } from '@/hooks/useWeekendAsk';
import { homeTip, nextFeatureTip, type FeatureTip } from '@/lib/onboarding';
import { trackStep } from '@/lib/steps';
import {
  askStoreReview,
  shouldAskReview,
  takeNewRecord,
} from '@/lib/storeReview';
import {
  SpaceCoachMark,
  type TargetRect,
} from '@/components/space/SpaceCoachMark';
import { useSelection } from '@/hooks/useSelection';
import { useBucketStore } from '@/store/useBucketStore';
import {
  type BucketView,
  usePrimaryColor,
  useSettingsStore,
} from '@/store/useSettingsStore';
import {
  CATEGORIES_BY_KIND,
  getCategory,
  isInProgress,
  isResting,
  type BucketItem,
} from '@/lib/bucket/types';
import { koreanDay, todayKey } from '@/lib/date';
import { cn } from '@/lib/utils';
import { useSpace, useSpaceStore } from '@/store/useSpaceStore';
import { shareBucketItems } from '@/lib/shareItems';
import { useImportSources } from '@/hooks/useImportSources';
import { useReviewCtx } from '@/hooks/useReviewCtx';
import {
  BUCKET_EXTRA_META,
  BUCKET_SORT_META,
  matchesExtras,
  matchesQuery,
  sortItems,
  type BucketExtra,
  type BucketSort,
} from '@/lib/bucket/search';
import { pickOldWish } from '@/lib/bucket/oldWish';
import { itemStatus } from '@/lib/bucket/reviews';
import { seasonPicks } from '@/lib/bucket/templates';
import { recapCardYear } from '@/lib/bucket/yearRecap';
import { useTabBarScroll } from '@/hooks/useTabBarShrink';
import { useBottomNoticeLift } from '@/hooks/useBottomNotice';
import { useTabBarSpace } from '@/hooks/useTabBarSpace';
import { CategoryIcon } from '@/components/bucket/CategoryIcon';

/** 보기 방식 이름·아이콘 */
const BUCKET_VIEW_META: Record<
  BucketView,
  { label: string; icon: LucideIcon }
> = {
  list: { label: '목록으로 보기', icon: Rows3 },
  compact: { label: '간단히 보기', icon: List },
  category: { label: '카테고리별로 보기', icon: LayoutGrid },
  map: { label: '지도로 보기', icon: MapIcon },
};

/** 버킷리스트 탭: 한 공간, 또는 모든 공간 (전체 보기) */
export default function BucketListScreen() {
  return useAllSpacesOn() ? <AllSpacesList /> : <SpaceList />;
}

function SpaceList() {
  // SafeAreaView는 탭을 처음 열 때 위 여백이 한 박자 늦게 들어가서 화면이 튄다.
  // 첫 렌더부터 있는 값으로 준다 (오프라인 띠가 있으면 루트의 SafeAreaProvider가 겹치는 만큼만 준다)
  const insets = useSafeAreaInsets();
  const refreshControl = usePullRefresh();
  const together = useTogether();
  const primary = usePrimaryColor();
  const { colorScheme } = useThemeMode();
  const doneLabel = together ? '함께한 것' : '해낸 것';
  const items = useBucketStore((state) => state.items);
  // 공간 목록을 아직 못 받았으면 '없음' 대신 불러오는 중·다시 시도
  const sync = useListSync();
  const removeItems = useBucketStore((state) => state.removeItems);
  const [filter, setFilter] = useState<BucketFilter>(ALL_FILTER);
  // 검색 (돋보기를 누르면 검색칸이 열린다)
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const bucketSort = useSettingsStore((s) => s.bucketSort);
  const setBucketSort = useSettingsStore((s) => s.setBucketSort);
  // 더 골라보기 (할 것 남은 것, 실내 등). 앱을 다시 켜면 풀린다
  const [extras, setExtras] = useState<BucketExtra[]>([]);
  const userId = useSpaceStore((s) => s.userId);
  // '나만 보기'에선 '내가 담은 것'을 빼고 센다
  const activeExtras = useMemo(
    () =>
      together ? extras : extras.filter((e) => !BUCKET_EXTRA_META[e].spaceOnly),
    [extras, together]
  );
  const toggleExtra = (extra: BucketExtra) =>
    setExtras((list) =>
      list.includes(extra) ? list.filter((e) => e !== extra) : [...list, extra]
    );
  const closeSearch = () => {
    setQuery('');
    setSearchOpen(false);
  };

  // 매년 하기 중 쉬는 것(내년에 다시 올라올 것)은 목록에서 빼고 아래 링크로
  const today = todayKey();
  const resting = useMemo(
    () => items.filter((it) => isResting(it, today)),
    [items, today]
  );
  const todo = useMemo(
    () => items.filter((it) => !it.done && !isResting(it, today)),
    [items, today]
  );
  const [restingOpen, setRestingOpen] = useState(false);
  // 공간에서 다른 사람이 먼저 기록해 내 평가를 기다리는 항목 (맨 위에 따로)
  const reviewCtx = useReviewCtx();
  const awaiting = items.filter(
    (it) => itemStatus(it, reviewCtx) === 'awaiting'
  );
  // '하고 싶어요' (함께 쓰는 공간에서만)
  const listSpaceId = useBucketStore((s) => s.spaceId);
  const wants = useItemWants(together ? listSpaceId : null);
  const filtered = useMemo(
    () =>
      sortItems(
        todo.filter(
          (it) =>
            matchesFilter(it, filter) &&
            matchesQuery(it, query) &&
            matchesExtras(it, activeExtras, userId)
        ),
        together || bucketSort !== 'wanted' ? bucketSort : 'recent',
        wants.countOf
      ),
    // wants.rows: 누가 누르면 'wanted' 정렬을 다시
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      todo,
      filter,
      query,
      activeExtras,
      userId,
      bucketSort,
      together,
      wants.rows,
    ]
  );
  /** 목록 한 줄의 '하고 싶어요' (함께 쓰는 공간에서만) */
  const wantOf = (item: BucketItem) =>
    together
      ? {
          count: wants.countOf(item.id),
          mine: wants.wantedByMe(item.id),
          onPress: () => void wants.toggle(item.id),
        }
      : undefined;
  // 찾는 말이 일지에도 있으면 알려준다 (이 목록은 아직 안 한 것만 보여준다)
  const doneMatches = useMemo(
    () =>
      query.trim()
        ? items.filter(
            (it) =>
              itemStatus(it, reviewCtx) === 'done' && matchesQuery(it, query)
          ).length
        : 0,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, query, reviewCtx.userId, reviewCtx.inSpace]
  );
  const doneCount = items.length - todo.length - resting.length;
  const shownCount = items.length - resting.length;

  const goNew = () => router.push('/item/new');
  const goRedo = () => router.push('/item/redo');
  // 내가 공간장인 다른 공간(또는 나만 보기)에서 버킷리스트를 가져올 수 있는지
  const currentSpace = useSpace(useBucketStore((s) => s.spaceId));
  // 시작 화면을 마치고 처음 왔을 때 한 번: 공간 바꾸기 버튼을 비추고 '여기서 추가해요'를 알려 준다
  const spaceTipPending = useSettingsStore((s) => s.spaceTipPending);
  const switcherRef = useRef<ComponentRef<typeof View>>(null);
  const [tipTarget, setTipTarget] = useState<TargetRect | null>(null);
  useEffect(() => {
    if (!spaceTipPending) return;
    // 화면이 넘어오는 움직임이 끝난 뒤에 자리를 잰다
    const timer = setTimeout(() => {
      // measureInWindow는 안드로이드에서 상태바 높이를 뺀 값을 준다. 안내는 상태바 밑까지 덮으므로
      // 앱 화면 맨 위부터 잰 값(pageX·pageY)을 쓴다
      switcherRef.current?.measure((_x, _y, width, height, x, y) => {
        if (width > 0 && height > 0) setTipTarget({ x, y, width, height });
      });
    }, 600);
    return () => clearTimeout(timer);
  }, [spaceTipPending]);
  // 쓰는 순서대로 하나씩 권한다: 3개 넘게 담았으면 뽑기, 그다음 첫 기록
  const pickTried = useSettingsStore((s) => s.pickTried);
  const pickTipDismissed = useSettingsStore((s) => s.pickTipDismissed);
  const recordTipDismissed = useSettingsStore((s) => s.recordTipDismissed);
  const guided = useSettingsStore((s) => s.guided);
  const weekendAsk = useWeekendAsk();
  // 0.3.0 기능(위젯·공유로 담기·꾹 누르기·캘린더) 안내. 웹에는 없는 기능이라 앱에서만
  const featureTipsSeen = useSettingsStore((s) => s.featureTipsSeen);
  const lastFeatureTip = useSettingsStore((s) => s.lastFeatureTip);
  const featureTip =
    Platform.OS === 'web'
      ? null
      : nextFeatureTip({
          seen: featureTipsSeen,
          last: lastFeatureTip,
          today: todayKey(),
          hasGoal: todo.some((it) => !!it.goal),
        });
  const tip = homeTip({
    guided,
    todoCount: todo.length,
    doneCount,
    pickTried,
    pickTipDismissed,
    recordTipDismissed,
    weekendAsk,
    featureTip,
  });
  // 기능 안내가 처음 보인 날을 적어 둔다 (닫은 뒤 다음 것까지 며칠 쉰다)
  useEffect(() => {
    const shown = tip as FeatureTip;
    if (!featureTip || tip !== featureTip) return;
    if (lastFeatureTip?.tip === shown) return;
    useSettingsStore.getState().showFeatureTip(shown, todayKey());
    trackStep('tip_tapped', `${shown}_shown`);
  }, [tip, featureTip, lastFeatureTip]);
  // 이 폰에서 방금 새 기록을 남겼을 때만 센다. 기록 수가 늘어난 것만 보면 앱을 켜서 목록을 불러올 때,
  // 서버에서 받을 때, 공간을 바꿀 때도 늘어난 것으로 보인다 (그래서 켤 때마다 다시 세고 다시 물었다)
  const reviewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!takeNewRecord()) return;
    // 기록이 없다가 처음 생긴 순간
    if (doneCount === 1) trackStep('first_record');
    // 세 번째 기록부터 스토어 별점을 한 번 물어본다 (새 빌드부터)
    const { reviewAsked } = useSettingsStore.getState();
    if (
      !shouldAskReview({
        before: doneCount - 1,
        now: doneCount,
        asked: reviewAsked,
      })
    ) {
      return;
    }
    // 기록을 남기고 돌아온 화면이 자리 잡은 뒤에 묻는다.
    // 그 사이 서버 목록이 들어와 기록 수가 또 바뀌어도 취소하지 않는다
    if (reviewTimer.current) clearTimeout(reviewTimer.current);
    reviewTimer.current = setTimeout(() => {
      void askStoreReview().then((shown) => {
        if (!shown) return;
        useSettingsStore.getState().setReviewAsked(true);
        trackStep('review_asked');
      });
    }, 1500);
  }, [doneCount]);
  useEffect(
    () => () => {
      if (reviewTimer.current) clearTimeout(reviewTimer.current);
    },
    []
  );
  const closeSpaceTip = () => {
    setTipTarget(null);
    useSettingsStore.getState().setSpaceTipPending(false);
  };
  const canImport = useImportSources().length > 0;
  const goImport = () => router.push('/item/import');
  const goShared = () => router.push('/item/shared');
  const goAiSuggest = () =>
    router.push({ pathname: '/item/ai', params: { mode: 'suggest' } });
  // 처음 깐 폰(공간도 담은 것도 없음)이면 쓰던 계정을 불러올 수 있게
  const isFreshStart = useSpaceStore(
    (s) => s.status === 'ready' && s.spaces.length === 0
  );

  // 길게 눌러 여러 개 고르기 (보이는 항목 중에서만 센다)
  const selection = useSelection();
  const tabBarSpace = useTabBarSpace();
  const noticeLift = useBottomNoticeLift();
  // 목록 끝이 떠 있는 탭바와 + 버튼(또는 고르기 줄)에 가리지 않게
  const listBottom = tabBarSpace + 88;
  const selectedIds = filtered
    .filter((it) => selection.selected.has(it.id))
    .map((it) => it.id);
  const allSelected =
    filtered.length > 0 && selectedIds.length === filtered.length;

  // 고른 항목을 공유 코드로 나눠주기 (사본만 넘어간다)
  const [sharing, setSharing] = useState(false);
  const spaceId = useBucketStore((s) => s.spaceId);
  const currentSpaceName = useSpace(spaceId)?.name;
  const shareSelected = async () => {
    if (sharing || selectedIds.length === 0) return;
    const picked = filtered.filter((it) => selection.selected.has(it.id));
    const title = currentSpaceName
      ? `${currentSpaceName} 버킷리스트`
      : '나의 버킷리스트';
    setSharing(true);
    try {
      await shareBucketItems(picked, title);
      selection.clear();
    } catch (e) {
      showAlert(e instanceof Error ? e.message : '공유하지 못했어요');
    } finally {
      setSharing(false);
    }
  };

  const confirmDelete = () =>
    showAlert(
      `${selectedIds.length}개를 지울까요?`,
      listSpaceId
        ? '휴지통으로 옮겨요. 48시간 안에는 설정 > 휴지통에서 되살릴 수 있어요.'
        : '이 휴대폰의 휴지통으로 옮겨요. 48시간 안에는 설정 > 휴지통에서 되살릴 수 있어요.',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '지우기',
          style: 'destructive',
          onPress: () => {
            removeItems(selectedIds);
            selection.clear();
          },
        },
      ]
    );

  // 보기 방식 (목록 / 간단히 / 카테고리별 / 지도). 이 휴대폰에 기억한다
  const bucketView = useSettingsStore((s) => s.bucketView);
  const setBucketView = useSettingsStore((s) => s.setBucketView);
  const tabBarScroll = useTabBarScroll(bucketView);
  const [viewSheetOpen, setViewSheetOpen] = useState(false);

  // 진행 중인 항목은 맨 위에 따로 모은다. 검색·고르기·지도에서는 목록에 그대로 섞는다
  const splitStarted =
    !selection.selecting && !query.trim() && bucketView !== 'map';
  const inProgress = useMemo(
    () => (splitStarted ? filtered.filter(isInProgress) : []),
    [filtered, splitStarted]
  );
  const listItems = useMemo(
    () =>
      splitStarted ? filtered.filter((it) => !isInProgress(it)) : filtered,
    [filtered, splitStarted]
  );

  // 카테고리별 보기: 카테고리 순서대로 묶는다 (가보기 → 해보기)
  const sections = useMemo(() => {
    const groups = new Map<string, BucketItem[]>();
    for (const it of listItems) {
      const key = `${it.kind}:${it.category}`;
      groups.set(key, [...(groups.get(key) ?? []), it]);
    }
    return (['place', 'activity'] as const).flatMap((kind) =>
      CATEGORIES_BY_KIND[kind]
        .filter((c) => groups.has(`${kind}:${c.key}`))
        .map((c) => ({
          key: `${kind}:${c.key}`,
          label: c.label,
          category: c.key,
          data: groups.get(`${kind}:${c.key}`)!,
        }))
    );
  }, [listItems]);

  const footer = !selection.selecting ? (
    <View className="flex-row flex-wrap items-center justify-center gap-x-1 gap-y-1 py-3">
      {resting.length > 0 ? (
        <FooterLink
          icon={RepeatIcon}
          label={`내년에 다시 할 것 ${resting.length}개`}
          onPress={() => setRestingOpen(true)}
        />
      ) : null}
    </View>
  ) : undefined;
  // 평가를 기다리는 칸: 목록 맨 위에 넣어 같이 스크롤된다 (고르는 중에는 숨긴다)
  const showAwaiting = !selection.selecting && awaiting.length > 0;
  // '나만 보기'에 몇 개 쌓였으면 서버에 백업하라고 한 번 권한다
  const showBackup = useBackupNudge() && !selection.selecting;
  const dismissBackupNudge = useSettingsStore((s) => s.dismissBackupNudge);
  // 목표 날짜가 잡힌 것들 (맨 위 한 줄, 누르면 날짜순 모아보기)
  const upcoming = useMemo(() => buildUpcoming(items, today), [items, today]);
  const specialDays = useSettingsStore((s) => s.specialDays);
  const nextSpecial = useMemo(
    () => (specialDays ? (upcomingSpecialDates(today)[0] ?? null) : null),
    [specialDays, today]
  );
  // 기념일: 맨 위에 두기로 한 것과 오늘인 것, 한 줄씩
  const anniversaries = useAnniversaries();
  const homeAnniversaries = pickHomeAnniversaries(anniversaries, today);
  // 다가오는 일정 줄에도 기념일을 센다. 요약에는 위에 이미 보이는 기념일을 빼고 가장 가까운 것 하나
  const upcomingAnniv = useMemo(
    () =>
      upcomingAnniversaries(
        anniversaries.map((p) => p.item),
        items,
        today
      ),
    [anniversaries, items, today]
  );
  const upcomingTotal = useMemo(
    () => mixUpcoming(upcoming, upcomingAnniv, today).total,
    [upcoming, upcomingAnniv, today]
  );
  const onTop = new Set(
    [homeAnniversaries.big, ...homeAnniversaries.lines].map((p) => p?.item.id)
  );
  // 위에 이미 보이는 것뿐이면 그거라도 (안 그러면 요약이 비어 버린다)
  const nearAnniv =
    upcomingAnniv.find((e) => !onTop.has(e.anniversary.id)) ??
    (upcoming.next || upcoming.overdue.length || nextSpecial
      ? undefined
      : upcomingAnniv[0]);
  // 특별한 날만 있어도 보인다 (아직 아무것도 안 담았으면 담기 안내가 먼저)
  const showUpcoming =
    (upcomingTotal > 0 || (!!nextSpecial && items.length > 0)) &&
    !selection.selecting;
  // 목요일~일요일: 이번 주말에 할 것 같이 고르기
  const weekendRow = useWeekendRow(listSpaceId, items, today);
  const showWeekend = weekendRow !== null && !selection.selecting;
  const showAnniversary =
    !selection.selecting &&
    (homeAnniversaries.big !== null || homeAnniversaries.lines.length > 0);
  const anniversaryCard = showAnniversary ? (
    <HomeAnniversaries placed={anniversaries} today={today} />
  ) : null;
  const addMenu = (
    <FabMenu
      accessibilityLabel="새로 담기"
      bottom={tabBarSpace + noticeLift + 12}
      items={[
        {
          label: '기념일 추가',
          icon: Heart,
          onPress: () => router.push('/anniversary/new'),
        },
        { label: '버킷리스트 담기', icon: ListPlus, onPress: goNew },
      ]}
    />
  );
  // 그 무렵에만 보이는 안내 (크리스마스·연말 추천 모음). 닫으면 그 해에는 다시 안 보인다
  const homeCardsHidden = useSettingsStore((s) => s.homeCardsHidden);
  const hideHomeCard = useSettingsStore((s) => s.hideHomeCard);
  const season = useMemo(
    () => seasonPicks(items.map((it) => it.title))[0],
    // today: 날이 바뀌면 다시
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, today]
  );
  const seasonKey = season
    ? `${season.collection.key}:${koreanDay(new Date()).year}`
    : null;
  const showSeason =
    seasonKey !== null &&
    !homeCardsHidden.includes(seasonKey) &&
    !selection.selecting;
  // 연말~1월 중순: 한 해 돌아보기
  const { year: recapOf, recap } = useYearRecap();
  const cardYear = recapCardYear(recapOf, new Date());
  const recapKey = `recap:${cardYear}`;
  const showRecap =
    cardYear !== null &&
    recap !== null &&
    !homeCardsHidden.includes(recapKey) &&
    !selection.selecting;
  const recapCard = !showRecap ? null : (
    <YearReportBanner
      year={cardYear!}
      together={together}
      photos={recap.photos.map((p) => p.photo)}
      color={primary}
      onPress={() => router.push('/done/year')}
      onDismiss={() => hideHomeCard(recapKey)}
    />
  );
  const openSeason = () => {
    trackStep('season_open', season?.collection.key);
    router.push({
      pathname: '/item/ai',
      params: { mode: 'suggest', season: '1' },
    });
  };
  const seasonCard = !showSeason ? null : season!.collection.key === 'xmas' ? (
    <ChristmasHomeCard
      title={season!.collection.homeTitle}
      count={season!.items.length}
      onPress={openSeason}
      onDismiss={() => hideHomeCard(seasonKey!)}
    />
  ) : (
    <HomeSeasonCard
      icon={Gift}
      title={season!.collection.homeTitle}
      subtitle={`${season!.collection.title} ${season!.items.length}개를 골라 뒀어요`}
      onPress={openSeason}
      onDismiss={() => hideHomeCard(seasonKey!)}
    />
  );
  // 담아 두고 잊은 것 하나 다시 물어보기 (다른 안내가 없을 때만)
  const oldWishAsked = useSettingsStore((s) => s.oldWishAsked);
  const oldWish = useMemo(
    () => pickOldWish(todo, oldWishAsked, today),
    [todo, oldWishAsked, today]
  );
  // 정한 날이 막 지난 것: 어땠는지 묻는다. 사흘만 보이므로 오래 걸려 있는 안내보다 먼저
  const afterClosed = useSettingsStore((s) => s.afterClosed);
  const closeAfter = useSettingsStore((s) => s.closeAfter);
  const afters = useMemo(
    () => afterPlans(todo, afterClosed, today),
    [todo, afterClosed, today]
  );
  // 안내는 한 번에 하나만. 닫으면 다음 것이 나온다
  const notice =
    afters[0] && !selection.selecting ? (
      <AfterPlanCard
        key={afters[0].id}
        item={afters[0]}
        // 하루에 여러 곳을 다녀왔어도 한 번만 닫으면 되게 지금 물을 것을 모두 닫는다
        onDismiss={() => closeAfter(afters, today)}
      />
    ) : showBackup ? (
      <BackupCard onDismiss={dismissBackupNudge} />
    ) : (
      (recapCard ??
      seasonCard ??
      (tip && !selection.selecting ? (
        <HomeTipCard tip={tip} together={together} />
      ) : oldWish && !selection.selecting ? (
        <OldWishCard key={oldWish.id} item={oldWish} />
      ) : null))
    );
  // 찾는 동안에는 안내 카드를 숨긴다 (결과가 화면 밖으로 밀리지 않게).
  // 평가를 기다리는 것은 목록에도 일지에도 없으니 찾는 말에 맞는 것만 남긴다
  const awaitingFound = query.trim()
    ? awaiting.filter((it) => matchesQuery(it, query))
    : awaiting;
  const awaitingHeader = query.trim() ? (
    showAwaiting && awaitingFound.length > 0 ? (
      <AwaitingReviews items={awaitingFound} className="" />
    ) : undefined
  ) : notice ||
    showAwaiting ||
    showUpcoming ||
    showWeekend ||
    showAnniversary ||
    inProgress.length > 0 ? (
    <View className="gap-3">
      {notice}
      {showAwaiting ? <AwaitingReviews items={awaiting} className="" /> : null}
      {anniversaryCard}
      {showWeekend ? <WeekendRow {...weekendRow} /> : null}
      {showUpcoming ? (
        <UpcomingCard
          upcoming={upcoming}
          total={upcomingTotal}
          special={nextSpecial}
          anniversary={
            nearAnniv
              ? {
                  text: `${nearAnniv.label === nearAnniv.anniversary.title ? nearAnniv.label : `${nearAnniv.anniversary.title} ${nearAnniv.label}`} ${dday(nearAnniv.date, today)}`,
                  date: nearAnniv.date,
                  color:
                    ANNIVERSARY_STYLE[nearAnniv.anniversary.kind].ramp[
                      colorScheme
                    ].fg,
                }
              : null
          }
        />
      ) : null}
      <InProgressSection items={inProgress} />
    </View>
  ) : undefined;
  const listEmpty =
    activeExtras.length > 0 ? (
      <EmptyState
        title="고른 조건에 맞는 게 없어요"
        description="조건을 몇 개 빼보세요."
        actionLabel="조건 모두 빼기"
        onAction={() => setExtras([])}
      />
    ) : query.trim() ? (
      <EmptyState
        title={`'${query.trim()}'에 맞는 게 없어요`}
        description={
          doneMatches > 0
            ? '이미 해낸 것이면 위의 일지에서 볼 수 있어요.'
            : '다른 말로 찾아보거나 카테고리를 바꿔봐요.'
        }
      />
    ) : (
      <EmptyState
        title="여기엔 아직 없어요"
        description="다른 걸 골라보거나 새로 담아봐요."
      />
    );

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
      <ListWeather />
      {selection.selecting ? (
        <SelectionHeader
          count={selectedIds.length}
          allSelected={allSelected}
          onCancel={selection.clear}
          onToggleAll={() =>
            allSelected
              ? selection.clear()
              : selection.selectAll(filtered.map((it) => it.id))
          }
        />
      ) : (
        <ScreenHeader
          right={
            // 시작 화면을 마친 뒤 이 버튼을 비춰 주려고 자리를 잰다
            <View ref={switcherRef} collapsable={false}>
              <SpaceSwitcher onList />
            </View>
          }
          title="우리의 버킷리스트"
          subtitle={
            items.length === 0
              ? `${together ? '같이 ' : ''}가고 싶은 곳, 해보고 싶은 것을 모아봐요`
              : `아직 ${todo.length}개가 기다리고 있어요`
          }
        />
      )}

      {spaceTipPending && tipTarget ? (
        <SpaceCoachMark
          target={tipTarget}
          together={together}
          onClose={closeSpaceTip}
        />
      ) : null}

      <SyncStaleNotice sync={sync} />

      {/* 함께 쓰는 공간에 아직 나만 있으면 초대를 권한다 */}
      {currentSpace && !selection.selecting ? (
        <InviteCard space={currentSpace} />
      ) : null}

      {shownCount > 0 ? (
        // 해낸 만큼을 얇은 한 줄로 (누르면 일지)
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`${shownCount}개 중 ${doneCount}개 해냈어요, 일지 보러가기`}
          hitSlop={8}
          onPress={() => router.navigate('/done')}
          className="mx-5 mb-4 flex-row items-center gap-3 active:opacity-60"
        >
          <View className="flex-1">
            <ProgressBar value={(doneCount / Math.max(shownCount, 1)) * 100} />
          </View>
          <Text weight="600" size={13} className="text-primary">
            {doneCount}/{shownCount} 해냈어요
          </Text>
        </Pressable>
      ) : null}

      {items.length === 0 && sync.kind !== 'ok' ? (
        <SyncEmpty sync={sync} />
      ) : todo.length === 0 ? (
        // 작은 화면에서도 맨 아래 버튼이 떠 있는 탭바에 가리지 않게 스크롤되게 하고 탭바만큼 띄운다
        <>
          <ScrollView
            showsVerticalScrollIndicator={false}
            {...tabBarScroll}
            contentContainerStyle={{ flexGrow: 1, paddingBottom: tabBarSpace }}
          >
            {anniversaryCard ? (
              <View className="px-5 pb-3">{anniversaryCard}</View>
            ) : null}
            {notice ? <View className="px-5 pb-4">{notice}</View> : null}
            {showAwaiting ? <AwaitingReviews items={awaiting} /> : null}
            <EmptyState
              title={
                items.length === 0
                  ? '아직 담은 게 없어요'
                  : '버킷리스트를 다 해냈어요!'
              }
              description={
                items.length === 0
                  ? `맛집, 여행지도 좋고\n${together ? '같이 ' : ''}요리하기, 사진 찍기도 좋아요.`
                  : `다음에 ${together ? '같이 ' : ''}할 걸 또 담아봐요.`
              }
              actionLabel={
                items.length === 0 ? '첫 버킷리스트 담기' : '새로 담기'
              }
              onAction={goNew}
              // 뭘 담을지 떠오르지 않을 때: 계절에 맞는 걸 몇 개 골라 준다
              extraLabel="추천 받기"
              onExtra={goAiSuggest}
              // 해본 게 있으면 여러 개 골라 한 번에 다시 담을 수 있다.
              // 처음 깐 폰이면 대신 쓰던 계정 불러오기
              secondaryLabel={
                doneCount > 0
                  ? `${doneLabel} 다시 담기`
                  : canImport
                    ? '다른 공간에서 가져오기'
                    : items.length === 0 && isFreshStart
                      ? '다른 폰에서 쓰던 계정 불러오기'
                      : '공유받은 목록 가져오기'
              }
              onSecondary={
                doneCount > 0
                  ? goRedo
                  : canImport
                    ? goImport
                    : items.length === 0 && isFreshStart
                      ? () => router.push('/account/restore')
                      : goShared
              }
            />
          </ScrollView>
          {addMenu}
        </>
      ) : (
        <>
          <CategoryFilter
            value={filter}
            onChange={setFilter}
            right={
              <View className="flex-row gap-2">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={searchOpen ? '검색 닫기' : '검색'}
                  onPress={() =>
                    searchOpen ? closeSearch() : setSearchOpen(true)
                  }
                  className={cn(
                    'h-10 w-10 items-center justify-center rounded-full active:opacity-70',
                    searchOpen ? 'bg-primary' : 'bg-accent'
                  )}
                >
                  <Icon
                    as={Search}
                    size={18}
                    className={
                      searchOpen
                        ? 'text-primary-foreground'
                        : 'text-muted-foreground'
                    }
                  />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`보기 방식·정렬·골라보기: ${BUCKET_VIEW_META[bucketView].label}${activeExtras.length > 0 ? `, 조건 ${activeExtras.length}개` : ''}`}
                  onPress={() => setViewSheetOpen(true)}
                  className="h-10 w-10 items-center justify-center rounded-full bg-accent active:opacity-70"
                >
                  <Icon
                    as={SlidersHorizontal}
                    size={18}
                    className="text-muted-foreground"
                  />
                  {activeExtras.length > 0 ? (
                    <View className="min-w-5 absolute -right-1 -top-1 h-5 items-center justify-center rounded-full bg-primary px-1">
                      <Text
                        weight="700"
                        size={11}
                        className="text-primary-foreground"
                      >
                        {activeExtras.length}
                      </Text>
                    </View>
                  ) : null}
                </Pressable>
              </View>
            }
          />
          {searchOpen ? (
            <View className="flex-row items-center gap-2 px-5 pt-3">
              <View className="flex-1">
                <TextField
                  variant="search"
                  value={query}
                  onChangeText={setQuery}
                  placeholder="제목, 메모, 장소, 할 것으로 찾기"
                  autoFocus
                  returnKeyType="search"
                />
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={closeSearch}
                hitSlop={8}
                className="px-1 active:opacity-60"
              >
                <Text weight="600" size={14} className="text-muted-foreground">
                  닫기
                </Text>
              </Pressable>
            </View>
          ) : null}
          {doneMatches > 0 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                router.navigate({
                  pathname: '/done',
                  // at: 같은 말로 다시 눌러도 일지가 알아채게
                  params: { q: query.trim(), at: String(Date.now()) },
                })
              }
              className="mx-5 mt-3 h-11 flex-row items-center justify-between rounded-xl px-4 bg-accent active:opacity-70"
            >
              <Text weight="600" size={13}>
                {`일지에서도 ${doneMatches}개 찾았어요`}
              </Text>
              <Icon as={ChevronRight} size={16} className="text-primary" />
            </Pressable>
          ) : null}
          {activeExtras.length > 0 ? (
            <View className="flex-row flex-wrap items-center gap-2 px-5 pt-3">
              <Icon
                as={SlidersHorizontal}
                size={14}
                className="text-muted-foreground"
              />
              {activeExtras.map((extra) => (
                <Pressable
                  key={extra}
                  accessibilityRole="button"
                  accessibilityLabel={`${BUCKET_EXTRA_META[extra].label} 조건 빼기`}
                  onPress={() => toggleExtra(extra)}
                  className="h-8 flex-row items-center gap-1 rounded-full bg-primary pl-3 pr-2 active:opacity-70"
                >
                  <Text
                    weight="600"
                    size={12}
                    className="text-primary-foreground"
                  >
                    {BUCKET_EXTRA_META[extra].label}
                  </Text>
                  <Icon as={X} size={13} className="text-primary-foreground" />
                </Pressable>
              ))}
              <Pressable
                accessibilityRole="button"
                hitSlop={6}
                onPress={() => setExtras([])}
                className="px-1 active:opacity-60"
              >
                <Text weight="600" size={12} className="text-muted-foreground">
                  모두 빼기
                </Text>
              </Pressable>
            </View>
          ) : null}
          {/* 필터와 목록 사이 여백 (없으면 목록이 필터 바로 밑에서 잘려 보인다) */}
          <View className="h-3" />
          {bucketView === 'map' && awaiting.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setBucketView('list')}
              className="mx-5 mb-3 flex-row items-center justify-between rounded-xl px-4 py-2.5 bg-accent active:opacity-70"
            >
              <Text weight="600" size={13}>
                평가를 기다려요 · {awaiting.length}
              </Text>
              <Text weight="600" size={13} className="text-primary">
                목록에서 보기
              </Text>
            </Pressable>
          ) : null}
          {bucketView === 'map' ? (
            <View className="flex-1">
              {hasMapSpot(filtered, true) ? (
                <ItemsMap
                  items={filtered}
                  withTodos
                  renderItem={(item) => <MapItemCard item={item} />}
                  groupTitle={(group, placeName) =>
                    `${placeName || '이곳'}에 ${group.length}개 담겨 있어요`
                  }
                  hint="핀을 누르면 그곳에 담아둔 걸 볼 수 있어요"
                  bottomInset={tabBarSpace}
                />
              ) : (
                <EmptyState
                  title="지도에 찍을 곳이 없어요"
                  description={'담을 때 장소를 골라두면\n여기에 핀으로 모여요.'}
                />
              )}
            </View>
          ) : bucketView === 'category' ? (
            <SectionList
              showsVerticalScrollIndicator={false}
              {...tabBarScroll}
              refreshControl={refreshControl}
              sections={sections}
              keyExtractor={(item) => item.id}
              extraData={{ selected: selection.selected, wants: wants.rows }}
              stickySectionHeadersEnabled={false}
              renderSectionHeader={({ section }) => (
                <View className="flex-row items-center gap-1.5 pb-1 pt-4">
                  <CategoryIcon category={section.category} size={16} />
                  <Text weight="700" size={14}>
                    {section.label}
                    <Text size={12} className="text-muted-foreground">
                      {` · ${section.data.length}`}
                    </Text>
                  </Text>
                </View>
              )}
              renderItem={({ item }) => (
                <View className="pb-2">
                  <BucketRowCompact
                    item={item}
                    want={wantOf(item)}
                    selecting={selection.selecting}
                    selected={selection.selected.has(item.id)}
                    onLongPress={() => selection.start(item.id)}
                    onToggle={() => selection.toggle(item.id)}
                  />
                </View>
              )}
              contentContainerClassName="px-5"
              contentContainerStyle={{ paddingBottom: listBottom }}
              ListHeaderComponent={
                awaitingHeader ? (
                  <View className="pt-4">{awaitingHeader}</View>
                ) : undefined
              }
              ListFooterComponent={footer}
              ListEmptyComponent={inProgress.length > 0 ? undefined : listEmpty}
            />
          ) : (
            <FlatList
              showsVerticalScrollIndicator={false}
              {...tabBarScroll}
              refreshControl={refreshControl}
              data={listItems}
              keyExtractor={(item) => item.id}
              extraData={{ selected: selection.selected, wants: wants.rows }}
              renderItem={({ item }) => (
                <BucketItemRow
                  compact={bucketView === 'compact'}
                  item={item}
                  want={wantOf(item)}
                  selecting={selection.selecting}
                  selected={selection.selected.has(item.id)}
                  onLongPress={() => selection.start(item.id)}
                  onToggle={() => selection.toggle(item.id)}
                />
              )}
              contentContainerClassName={cn(
                'px-5 pt-4',
                bucketView === 'compact' ? 'gap-2' : 'gap-3'
              )}
              contentContainerStyle={{ paddingBottom: listBottom }}
              ListHeaderComponent={awaitingHeader}
              ListFooterComponent={footer}
              ListEmptyComponent={inProgress.length > 0 ? undefined : listEmpty}
            />
          )}
          {selection.selecting ? (
            <SelectionDeleteBar
              count={selectedIds.length}
              onDelete={confirmDelete}
              label="지우기"
              secondaryLabel={
                sharing ? '만드는 중…' : `${selectedIds.length}개 공유하기`
              }
              onSecondary={() => void shareSelected()}
            />
          ) : bucketView === 'map' ? null : (
            addMenu
          )}
        </>
      )}
      <ActionSheet
        visible={restingOpen}
        onClose={() => setRestingOpen(false)}
        cancelLabel="닫기"
        header={
          <View className="gap-1">
            <Text weight="700" size={17}>
              내년에 다시 할 것
            </Text>
            <Text variant="muted" size={13}>
              매년 하기로 담은 것 중 올해 해낸 것들이에요. 날이 되면 목록에 다시
              올라와요.
            </Text>
          </View>
        }
        items={resting.map((it) => ({
          label: `${it.title} · ${dayjs(it.repeat?.restUntil).format('M월 D일')}부터`,
          onPress: () =>
            router.push({ pathname: '/item/[id]', params: { id: it.id } }),
        }))}
      />
      <ActionSheet
        visible={viewSheetOpen}
        onClose={() => setViewSheetOpen(false)}
        cancelLabel="닫기"
        header={
          <View className="gap-5">
            <View className="gap-2">
              <Text weight="700" size={17}>
                보기 방식
              </Text>
              <Segmented
                options={VIEW_OPTIONS}
                value={bucketView}
                onChange={(view) => {
                  selection.clear();
                  setBucketView(view);
                }}
              />
            </View>
            <View className="gap-2">
              <Text weight="700" size={17}>
                정렬
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {(Object.keys(BUCKET_SORT_META) as BucketSort[])
                  .filter(
                    (sort) => together || !BUCKET_SORT_META[sort].spaceOnly
                  )
                  .map((sort) => (
                    <Chip
                      key={sort}
                      label={BUCKET_SORT_META[sort].label}
                      selected={sort === bucketSort}
                      onPress={() => setBucketSort(sort)}
                    />
                  ))}
              </View>
            </View>
            <View className="gap-2">
              <Text weight="700" size={17}>
                골라보기
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {(Object.keys(BUCKET_EXTRA_META) as BucketExtra[])
                  .filter((e) => together || !BUCKET_EXTRA_META[e].spaceOnly)
                  .map((extra) => (
                    <Chip
                      key={extra}
                      label={BUCKET_EXTRA_META[extra].label}
                      selected={activeExtras.includes(extra)}
                      onPress={() => toggleExtra(extra)}
                    />
                  ))}
              </View>
            </View>
          </View>
        }
        items={[]}
      />
    </View>
  );
}

const VIEW_OPTIONS: { value: BucketView; label: string }[] = [
  { value: 'list', label: '목록' },
  { value: 'compact', label: '간단히' },
  { value: 'category', label: '카테고리' },
  { value: 'map', label: '지도' },
];

/** 보기 방식에 맞는 한 줄 */
function BucketItemRow({
  compact,
  ...props
}: { compact: boolean } & React.ComponentProps<typeof BucketRow>) {
  return compact ? <BucketRowCompact {...props} /> : <BucketRow {...props} />;
}

/** 지도에서 핀을 눌렀을 때 보이는 항목. 누르면 항목 화면으로 */
function MapItemCard({ item }: { item: BucketItem }) {
  const category = getCategory(item.category);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() =>
        router.push({ pathname: '/item/[id]', params: { id: item.id } })
      }
      className="flex-row items-center gap-3 active:opacity-70"
    >
      <ItemIcon item={item} size={44} iconSize={20} />
      <View className="flex-1 gap-0.5">
        <Text weight="700" size={15} numberOfLines={1}>
          {item.title}
        </Text>
        <Text variant="muted" size={12} numberOfLines={1}>
          {[category.label, item.place?.name].filter(Boolean).join(' · ')}
        </Text>
      </View>
      <Icon as={ChevronRight} size={18} className="text-muted-foreground" />
    </Pressable>
  );
}

/** 목록 아래 작은 회색 링크 (다시 담기, 가져오기) */
function FooterLink({
  icon,
  label,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={6}
      onPress={onPress}
      // 바탕을 깔아서 눈·비 오는 날 뒤에서 뛰는 강아지와 글자가 겹치지 않게 한다
      className="flex-row items-center gap-1 rounded-full bg-background px-2 py-0.5 active:opacity-60"
    >
      <Icon as={icon} size={12} className="text-muted-foreground" />
      <Text size={12} className="text-muted-foreground">
        {label}
      </Text>
    </Pressable>
  );
}
