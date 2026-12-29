import dayjs from 'dayjs';
import { router } from 'expo-router';
import {
  CalendarDays,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CornerDownRight,
  Route,
} from 'lucide-react-native';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

import { Icon, NavBar, Text } from '@/components/atoms';
import { CategoryIcon } from '@/components/bucket/CategoryIcon';
import { DatePickerSheet } from '@/components/bucket/DatePickerSheet';
import { EmptyState } from '@/components/bucket/EmptyState';
import { ItemIcon } from '@/components/bucket/ItemIcon';
import { MyTodosCard } from '@/components/bucket/MyTodosCard';
import { goalDday } from '@/components/bucket/goalDday';
import { SpecialDaysToggle } from '@/components/bucket/SpecialDaysToggle';
import { SyncEmpty, useListSync } from '@/components/bucket/SyncNotice';
import { SpaceTag } from '@/components/space/SpaceTag';
import {
  enterSpaceOf,
  openPlaced,
  useAllItems,
  useAllSpacesOn,
  useAllSpacesSync,
} from '@/hooks/useAllSpaces';
import { useGoalWeather } from '@/hooks/useGoalWeather';
import { goalEnd } from '@/lib/bucket/calendarEvent';
import { clashDays, clashLabel, type PlacedItem } from '@/lib/bucket/allSpaces';
import { walkBetween } from '@/lib/bucket/nearby';
import type { BucketItem } from '@/lib/bucket/types';
import { buildUpcoming } from '@/lib/bucket/upcoming';
import { todayKey } from '@/lib/date';
import type { SpecialDate } from '@/lib/specialDays';
import { specialDayIcon } from '@/constants/specialDayIcon';
import { weatherIcon } from '@/constants/weatherIcon';
import { ANNIVERSARY_STYLE } from '@/constants/anniversaryStyle';
import { useThemeMode } from '@/contexts/ThemeModeContext';
import { useAnniversaries } from '@/hooks/useAnniversaries';
import { dday } from '@/lib/anniversary/dates';
import { lunarLabel, toLunar } from '@/lib/anniversary/lunar';
import type { Anniversary } from '@/lib/anniversary/types';
import {
  upcomingAnniversaries,
  type UpcomingAnniversary,
} from '@/lib/anniversary/upcoming';
import { upcomingPage } from '@/lib/anniversary/upcomingPage';
import { useSettingsStore } from '@/store/useSettingsStore';
import { cn } from '@/lib/utils';
import { LOCAL_KEY, useBucketStore } from '@/store/useBucketStore';

/** 한 번에 보여주는 줄 수. 끝에 가까워지면 이만큼 더 보여준다 */
const PAGE_ROWS = 20;
/** 끝에서 이만큼(px) 남으면 미리 이어 붙인다 */
const NEAR_END = 600;

/** 목표 날짜는 먼 미래까지 고를 수 있다 */
const MAX_GOAL_DATE = '2099-12-31';

/** '11월 17일 (화)' 또는 '11월 17일 (화) ~ 20일 (금)'. 올해가 아니면 연도도 */
function shortGoalLabel(item: BucketItem) {
  const goal = item.goal!;
  const start = dayjs(goal.date);
  const fmt = start.isSame(dayjs(), 'year')
    ? 'M월 D일 (dd)'
    : 'YYYY년 M월 D일 (dd)';
  const end = goalEnd(goal);
  if (end === goal.date) return start.format(fmt);
  const last = dayjs(end);
  return `${start.format(fmt)} ~ ${last.format(
    last.isSame(start, 'month') ? 'D일 (dd)' : 'M월 D일 (dd)'
  )}`;
}

/** 다가오는 일정: 목표 날짜가 잡힌 것들을 날짜순으로 (전체 보기면 모든 공간 것) */
export default function UpcomingScreen() {
  return useAllSpacesOn() ? <AllUpcoming /> : <SpaceUpcoming />;
}

function SpaceUpcoming() {
  const items = useBucketStore((s) => s.items);
  const spaceId = useBucketStore((s) => s.spaceId);
  const placed = useMemo(
    () => items.map((item) => ({ spaceId, item })),
    [items, spaceId]
  );
  const anniversaries = useAnniversaries();
  const own = useMemo(() => anniversaries.map((p) => p.item), [anniversaries]);
  return <UpcomingList placed={placed} anniversaries={own} />;
}

function AllUpcoming() {
  useAllSpacesSync();
  return (
    <UpcomingList
      placed={useAllItems()}
      all
      guide={<AllSpacesAnniversaries />}
    />
  );
}

function UpcomingList({
  placed,
  all = false,
  anniversaries = [],
  guide = null,
}: {
  placed: PlacedItem[];
  all?: boolean;
  /** 한 공간을 볼 때 그 공간의 기념일 (날짜 자리에 섞는다) */
  anniversaries?: Anniversary[];
  /** 전체 보기: 기념일은 공간에 들어가서 보도록 안내 */
  guide?: ReactNode;
}) {
  const updateItem = useBucketStore((s) => s.updateItem);
  const sync = useListSync();
  const insets = useSafeAreaInsets();
  const today = todayKey();
  const upcoming = useMemo(
    () =>
      buildUpcoming(
        placed.map((p) => p.item),
        today
      ),
    [placed, today]
  );
  const showSpecial = useSettingsStore((s) => s.specialDays);
  const placeOf = useMemo(
    () => new Map(placed.map((p) => [p.item, p])),
    [placed]
  );
  const [count, setCount] = useState(PAGE_ROWS);
  const page = useMemo(
    () =>
      upcomingPage({
        upcoming,
        anniversaries,
        items: placed.map((p) => p.item),
        today,
        specials: showSpecial,
        spaceOf: (item) => placeOf.get(item)?.spaceId ?? null,
        count,
      }),
    [upcoming, anniversaries, placed, today, showSpecial, placeOf, count]
  );
  // 다른 공간 일정과 겹치는 날 (한 공간만 볼 때는 겹칠 게 없다)
  const clashes = useMemo(() => clashDays(placed, today), [placed, today]);
  // 내리다가 끝에 가까워지면 더 보여준다. 화면을 다 못 채웠을 때도 (내릴 수가 없어서)
  const box = useRef({ height: 0, content: 0, y: 0 });
  const showMore = (part: Partial<typeof box.current>) => {
    Object.assign(box.current, part);
    const { height, content, y } = box.current;
    if (!height || !content || !page.more) return;
    if (content - y - height < NEAR_END) setCount(count + PAGE_ROWS);
  };
  const [overdueOpen, setOverdueOpen] = useState(false);
  // 날짜를 다시 잡는 중인 (지난) 항목
  const [redating, setRedating] = useState<PlacedItem | null>(null);

  if (page.groups.length === 0 && upcoming.overdue.length === 0) {
    return (
      <SafeAreaView edges={['top']} className="flex-1 bg-background">
        <NavBar title="다가오는 일정" />
        {/* 꺼 둔 사람도 여기서 다시 켤 수 있게 */}
        <View className="gap-6 px-5 pt-2">
          <MyTodosCard placed={placed} />
          <SpecialDaysToggle />
          {guide}
        </View>
        {sync.kind !== 'ok' ? (
          <SyncEmpty sync={sync} />
        ) : (
          <EmptyState
            icon={CalendarDays}
            title="아직 잡힌 일정이 없어요"
            description="항목에 목표 날짜를 정하면 여기에 날짜순으로 모여요."
          />
        )}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-background">
      <NavBar title="다가오는 일정" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerClassName="gap-6 px-5 pt-2"
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
        scrollEventThrottle={100}
        onLayout={(e) => showMore({ height: e.nativeEvent.layout.height })}
        onContentSizeChange={(_, content) => showMore({ content })}
        onScroll={(e) => showMore({ y: e.nativeEvent.contentOffset.y })}
      >
        <MyTodosCard placed={placed} />
        <SpecialDaysToggle />
        {clashes.length > 0 ? (
          <View className="gap-1 rounded-2xl px-4 py-3 bg-accent">
            {clashes.slice(0, 3).map((clash) => (
              <Text key={clash.day} weight="600" size={13}>
                {clashLabel(clash)}
              </Text>
            ))}
          </View>
        ) : null}
        {guide}
        {/* 목록이 계속 이어져서 맨 아래에 두면 닿기 어렵다. 위에 접어 둔다 */}
        {upcoming.overdue.length > 0 ? (
          <View className="gap-2">
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: overdueOpen }}
              onPress={() => setOverdueOpen(!overdueOpen)}
              className="min-h-11 flex-row items-center justify-between active:opacity-60"
            >
              <Text weight="700" size={15}>
                날짜가 지났어요 · {upcoming.overdue.length}
              </Text>
              <Icon
                as={overdueOpen ? ChevronUp : ChevronDown}
                size={18}
                className="text-muted-foreground"
              />
            </Pressable>
            {overdueOpen ? (
              <>
                <Text variant="muted" size={12}>
                  다녀왔으면 기록을 남기고, 못 갔으면 날짜를 다시 잡아 봐요.
                </Text>
                {upcoming.overdue.map((item) => (
                  <UpcomingRow
                    key={item.id}
                    placed={placeOf.get(item)!}
                    tagged={all}
                    overdue
                    onRedate={() => setRedating(placeOf.get(item)!)}
                  />
                ))}
              </>
            ) : null}
          </View>
        ) : null}
        {page.groups.map((group) => (
          <View key={group.key} className="gap-2">
            <Text weight="700" size={15}>
              {group.label} · {group.size}
            </Text>
            {group.rows.map((row) =>
              row.type === 'special' ? (
                <SpecialDayRow
                  key={`${row.special.key}-${row.special.date}`}
                  special={row.special}
                />
              ) : row.type === 'course' ? (
                <CourseCard
                  key={`c-${row.items[0].id}`}
                  date={row.date}
                  items={row.items}
                  spaceId={placeOf.get(row.items[0])?.spaceId ?? null}
                  tagged={all}
                />
              ) : row.type === 'item' ? (
                <UpcomingRow
                  key={row.item.id}
                  placed={placeOf.get(row.item)!}
                  tagged={all}
                />
              ) : (
                <AnniversaryRow
                  key={`a-${row.entry.anniversary.id}-${row.entry.date}`}
                  entry={row.entry}
                  today={today}
                />
              )
            )}
          </View>
        ))}
      </ScrollView>

      <DatePickerSheet
        visible={!!redating}
        value={today}
        maxDate={MAX_GOAL_DATE}
        onChange={() => {}}
        onRangeChange={(date, until) => {
          if (redating?.item.goal) {
            // 고치기는 지금 공간에만 되니 그 항목의 공간으로 먼저 바꾼다
            enterSpaceOf(redating.spaceId);
            updateItem(redating.item.id, {
              goal: { ...redating.item.goal, date, until },
            });
          }
        }}
        onClose={() => setRedating(null)}
      />
    </SafeAreaView>
  );
}

/** 특별한 날 한 줄. 담은 일정과 구분되게 테두리만 두르고, 누르면 그날 할 것을 고른다 */
function SpecialDayRow({ special }: { special: SpecialDate }) {
  const day = dayjs(special.date);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${special.title}, ${goalDday(special.date)}, 그날 뭐 할지 고르기`}
      onPress={() =>
        router.push({ pathname: '/day/[key]', params: { key: special.key } })
      }
      className="flex-row items-center gap-3 rounded-2xl border border-border p-4 active:opacity-80"
    >
      <Icon
        as={specialDayIcon(special.key)}
        size={20}
        className="text-primary"
      />
      <View className="flex-1 gap-0.5">
        <Text weight="600" size={15} numberOfLines={1}>
          {special.title}
        </Text>
        <Text variant="muted" size={12} numberOfLines={1}>
          {day.format(
            day.isSame(dayjs(), 'year') ? 'M월 D일 (dd)' : 'YYYY년 M월 D일 (dd)'
          )}
          {' · 뭐 할지 골라 봐요'}
        </Text>
      </View>
      <Text weight="700" size={15} className="text-muted-foreground">
        {goalDday(special.date)}
      </Text>
    </Pressable>
  );
}

/** 같은 날로 잡은 가까운 곳들: 도는 순서대로 한 묶음으로 */
function CourseCard({
  date,
  items,
  spaceId,
  tagged,
}: {
  date: string;
  items: BucketItem[];
  spaceId: string | null;
  tagged: boolean;
}) {
  const day = dayjs(date);
  return (
    <View className="gap-1 rounded-2xl border border-border bg-card p-4">
      <View className="flex-row items-center justify-between pb-1">
        <View className="gap-0.5">
          <Text weight="700" size={15}>
            {day.format(
              day.isSame(dayjs(), 'year')
                ? 'M월 D일 (dd)'
                : 'YYYY년 M월 D일 (dd)'
            )}
          </Text>
          {tagged ? <SpaceTag spaceId={spaceId} /> : null}
        </View>
        <Text weight="700" size={15} className="text-primary">
          {goalDday(date)}
        </Text>
      </View>
      {items.map((item, i) => (
        <Pressable
          key={item.id}
          accessibilityRole="button"
          onPress={() => openPlaced({ spaceId, item })}
          className="flex-row items-center gap-3 py-2 active:opacity-60"
        >
          <ItemIcon item={item} size={40} bare />
          <View className="flex-1 gap-0.5">
            <Text weight="600" size={15} numberOfLines={1}>
              {item.title}
            </Text>
            <Text variant="muted" size={12} numberOfLines={1}>
              {i === 0
                ? '처음 갈 곳'
                : `걸어서 ${walkBetween(items[i - 1], item)}분쯤 뒤`}
            </Text>
          </View>
          <Icon as={ChevronRight} size={16} className="text-muted-foreground" />
        </Pressable>
      ))}
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          // 코스 화면은 지금 공간의 항목을 읽는다
          enterSpaceOf(spaceId);
          router.push({
            pathname: '/item/course',
            params: { ids: items.map((it) => it.id).join(',') },
          });
        }}
        className="mt-1 h-11 flex-row items-center justify-center gap-2 rounded-full bg-accent active:opacity-70"
      >
        <Icon as={Route} size={16} className="text-primary" />
        <Text weight="600" size={14}>
          코스 보기
        </Text>
      </Pressable>
    </View>
  );
}

function UpcomingRow({
  placed,
  tagged,
  overdue,
  onRedate,
}: {
  placed: PlacedItem;
  /** 어느 공간 것인지 보여줄지 (전체 보기) */
  tagged: boolean;
  overdue?: boolean;
  onRedate?: () => void;
}) {
  const { item } = placed;
  const weather = useGoalWeather(overdue ? undefined : item);
  const first = weather?.[0];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => openPlaced(placed)}
      className="gap-2.5 rounded-2xl p-4 bg-accent active:opacity-80"
    >
      <View className="flex-row items-center gap-3">
        <CategoryIcon category={item.category} size={20} />
        <View className="flex-1 gap-0.5">
          <Text weight="600" size={15} numberOfLines={1}>
            {item.title}
          </Text>
          <Text variant="muted" size={12} numberOfLines={1}>
            {shortGoalLabel(item)}
            {item.place?.name ? ` · ${item.place.name}` : ''}
          </Text>
          {tagged ? <SpaceTag spaceId={placed.spaceId} /> : null}
        </View>
        <View className="items-end gap-0.5">
          <Text
            weight="700"
            size={15}
            className={cn(overdue ? 'text-muted-foreground' : 'text-primary')}
          >
            {goalDday(item.goal!.date)}
          </Text>
          {first ? (
            <View className="flex-row items-center gap-1">
              <Icon
                as={weatherIcon(first.emoji)}
                size={14}
                className="text-primary"
              />
              <Text size={12} className="text-muted-foreground">
                {first.max}° / {first.min}°
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      {overdue ? (
        <View className="flex-row gap-2">
          <RowButton label="날짜 다시 잡기" onPress={onRedate} />
          <RowButton
            label="기록 남기기"
            primary
            onPress={() => {
              enterSpaceOf(placed.spaceId);
              router.push({
                pathname: '/record/[id]',
                params: { id: item.id },
              });
            }}
          />
        </View>
      ) : null}
    </Pressable>
  );
}

function RowButton({
  label,
  primary,
  onPress,
}: {
  label: string;
  primary?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className={cn(
        'flex-1 items-center rounded-xl py-2.5 active:opacity-70',
        primary ? 'bg-primary' : 'bg-background'
      )}
    >
      <Text
        weight="600"
        size={13}
        className={primary ? 'text-primary-foreground' : 'text-primary'}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** 기념일 한 줄. 그날로 정해 둔 것이 있으면 밑에 붙이고, 없으면 '이날 뭐 할까요?' */
function AnniversaryRow({
  entry: { anniversary: a, date, label, planned },
  today,
}: {
  entry: UpcomingAnniversary;
  today: string;
}) {
  const spaceId = useBucketStore((s) => s.spaceId);
  const { colorScheme } = useThemeMode();
  const { icon, ramp } = ANNIVERSARY_STYLE[a.kind];
  const tint = ramp[colorScheme];
  const day = dayjs(date);
  const when = day.format(
    day.isSame(dayjs(today), 'year') ? 'M월 D일 (dd)' : 'YYYY년 M월 D일 (dd)'
  );
  const name = label === a.title ? a.title : `${a.title} · ${label}`;
  // 음력 생일은 양력 날짜가 해마다 바뀌어서 음력 날도 같이 쓴다
  const born = a.rules.some((r) => r.type === 'lunar') ? toLunar(a.date) : null;
  const whenFull = born ? `${when} · ${lunarLabel(born)}` : when;
  return (
    <View
      className="gap-2 rounded-2xl p-4"
      style={{ backgroundColor: tint.bg }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name}, ${when}, ${dday(date, today)}`}
        onPress={() =>
          router.push({
            pathname: '/anniversary/edit',
            params: { id: a.id, space: spaceId ?? LOCAL_KEY },
          })
        }
        className="flex-row items-center gap-3 active:opacity-80"
      >
        <View
          className="h-8 w-8 items-center justify-center rounded-full"
          style={{ backgroundColor: tint.fg }}
        >
          <Icon as={icon} size={16} color={tint.bg} />
        </View>
        <View className="flex-1 gap-0.5">
          <Text
            weight="600"
            size={15}
            numberOfLines={1}
            style={{ color: tint.fg }}
          >
            {name}
          </Text>
          <Text
            size={12}
            numberOfLines={1}
            style={{ color: tint.fg, opacity: 0.8 }}
          >
            {/* 음력 날까지 쓰면 길어서 '아직 정한 것 없음'은 뺀다 (밑의 '이날 뭐 할까요?'가 알려 준다) */}
            {planned.length || born ? whenFull : `${when} · 아직 정한 것 없음`}
          </Text>
        </View>
        <Text weight="700" size={15} style={{ color: tint.fg }}>
          {dday(date, today)}
        </Text>
      </Pressable>
      {planned.length ? (
        planned.map((item) => (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            onPress={() => openPlaced({ spaceId, item })}
            className="flex-row items-center gap-2 rounded-xl bg-background px-3 py-2.5 active:opacity-80"
          >
            <Icon as={CornerDownRight} size={14} color={tint.fg} />
            <CategoryIcon category={item.category} size={16} />
            <Text weight="600" size={14} numberOfLines={1} className="flex-1">
              {item.title}
            </Text>
            {/* 가까운 주말처럼 다른 날로 잡은 것 */}
            {item.goal?.date !== date ? (
              <Text variant="muted" size={12}>
                {item.goal
                  ? dayjs(item.goal.date).format('M월 D일 (dd)')
                  : '날짜 미정'}
              </Text>
            ) : null}
          </Pressable>
        ))
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            router.push({
              pathname: '/anniversary/plan',
              params: { day: date, id: a.id, space: spaceId ?? LOCAL_KEY },
            })
          }
          hitSlop={6}
          className="flex-row items-center gap-1 self-start pl-11 active:opacity-60"
        >
          <Text weight="600" size={13} style={{ color: tint.fg }}>
            이날 뭐 할까요?
          </Text>
          <Icon as={ChevronRight} size={14} color={tint.fg} />
        </Pressable>
      )}
    </View>
  );
}

/** 전체 보기: 기념일은 공간마다 따로라서, 그 공간으로 들어가 보도록 안내한다 */
function AllSpacesAnniversaries() {
  const placed = useAnniversaries();
  const today = todayKey();
  const { colorScheme } = useThemeMode();
  const setAllSpaces = useSettingsStore((s) => s.setAllSpaces);
  const switchSpace = useBucketStore((s) => s.switchSpace);
  const soon = useMemo(() => {
    const list = upcomingAnniversaries(
      placed.map((p) => p.item),
      [],
      today
    );
    return list.map((e) => ({
      entry: e,
      spaceId: placed.find((p) => p.item === e.anniversary)?.spaceId ?? null,
    }));
  }, [placed, today]);
  if (soon.length === 0) return null;
  return (
    <View className="gap-2 rounded-2xl p-4 bg-accent">
      <Text weight="700" size={14}>
        다가오는 기념일 · {soon.length}
      </Text>
      <Text variant="muted" size={12}>
        기념일은 공간마다 따로 있어요. 눌러서 그 공간으로 가면 일정과 같이
        보여요.
      </Text>
      {soon.map(({ entry, spaceId }) => {
        const tint =
          ANNIVERSARY_STYLE[entry.anniversary.kind].ramp[colorScheme];
        return (
          <Pressable
            key={entry.anniversary.id}
            accessibilityRole="button"
            onPress={() => {
              // 공간 고르기와 같이: 전체 보기를 끄고 그 공간으로
              setAllSpaces(false);
              void switchSpace(spaceId).catch(() => {});
            }}
            className="flex-row items-center gap-2 rounded-xl px-3 py-2.5 active:opacity-80"
            style={{ backgroundColor: tint.bg }}
          >
            <Icon
              as={ANNIVERSARY_STYLE[entry.anniversary.kind].icon}
              size={16}
              color={tint.fg}
            />
            <Text
              weight="600"
              size={14}
              numberOfLines={1}
              className="shrink"
              style={{ color: tint.fg }}
            >
              {entry.label === entry.anniversary.title
                ? entry.label
                : `${entry.anniversary.title} · ${entry.label}`}
            </Text>
            {/* 제목이 길면 제목을 줄이고 이름표는 그대로 둔다 */}
            <View className="shrink-0 grow">
              <SpaceTag spaceId={spaceId} />
            </View>
            <Text weight="700" size={13} style={{ color: tint.fg }}>
              {dday(entry.date, today)}
            </Text>
            <Icon as={ChevronRight} size={14} color={tint.fg} />
          </Pressable>
        );
      })}
    </View>
  );
}
