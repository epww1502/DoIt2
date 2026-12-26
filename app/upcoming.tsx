import dayjs from 'dayjs';
import { router } from 'expo-router';
import { CalendarDays } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

import { Icon, NavBar, Text } from '@/components/atoms';
import { CategoryIcon } from '@/components/bucket/CategoryIcon';
import { DatePickerSheet } from '@/components/bucket/DatePickerSheet';
import { EmptyState } from '@/components/bucket/EmptyState';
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
import type { BucketItem } from '@/lib/bucket/types';
import { buildUpcoming, mixSpecialDates } from '@/lib/bucket/upcoming';
import { todayKey } from '@/lib/date';
import { type SpecialDate, upcomingSpecialDates } from '@/lib/specialDays';
import { specialDayIcon } from '@/constants/specialDayIcon';
import { weatherIcon } from '@/constants/weatherIcon';
import { cn } from '@/lib/utils';
import { useBucketStore } from '@/store/useBucketStore';
import { useSettingsStore } from '@/store/useSettingsStore';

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
  return <UpcomingList placed={placed} />;
}

function AllUpcoming() {
  useAllSpacesSync();
  return <UpcomingList placed={useAllItems()} all />;
}

function UpcomingList({
  placed,
  all = false,
}: {
  placed: PlacedItem[];
  all?: boolean;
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
  const groups = useMemo(
    () =>
      mixSpecialDates(
        upcoming.groups,
        showSpecial ? upcomingSpecialDates(today) : [],
        today
      ),
    [upcoming, showSpecial, today]
  );
  const placeOf = useMemo(
    () => new Map(placed.map((p) => [p.item, p])),
    [placed]
  );
  // 다른 공간 일정과 겹치는 날 (한 공간만 볼 때는 겹칠 게 없다)
  const clashes = useMemo(() => clashDays(placed, today), [placed, today]);
  // 날짜를 다시 잡는 중인 (지난) 항목
  const [redating, setRedating] = useState<PlacedItem | null>(null);

  if (upcoming.total === 0 && groups.length === 0) {
    return (
      <SafeAreaView edges={['top']} className="flex-1 bg-background">
        <NavBar title="다가오는 일정" />
        {/* 꺼 둔 사람도 여기서 다시 켤 수 있게 */}
        <View className="px-5 pt-2">
          <SpecialDaysToggle />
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
        contentContainerClassName="gap-6 px-5 pt-2"
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
      >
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
        {groups.map((group) => (
          <View key={group.key} className="gap-2">
            <Text weight="700" size={15}>
              {group.label} · {group.rows.length}
            </Text>
            {group.rows.map((row) =>
              row.type === 'special' ? (
                <SpecialDayRow key={row.special.key} special={row.special} />
              ) : (
                <UpcomingRow
                  key={row.item.id}
                  placed={placeOf.get(row.item)!}
                  tagged={all}
                />
              )
            )}
          </View>
        ))}

        {upcoming.overdue.length > 0 ? (
          <View className="gap-2">
            <Text weight="700" size={15}>
              날짜가 지났어요 · {upcoming.overdue.length}
            </Text>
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
          </View>
        ) : null}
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
