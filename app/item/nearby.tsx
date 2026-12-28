import dayjs from 'dayjs';
import { router, useLocalSearchParams } from 'expo-router';
import { CalendarDays, Check, ChevronLeft } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

import { Icon, NavBar, Text } from '@/components/atoms';
import { CourseMap, hasCourseMap } from '@/components/bucket/CourseMap';
import { DatePickerSheet } from '@/components/bucket/DatePickerSheet';
import { EmptyState } from '@/components/bucket/EmptyState';
import { ItemIcon } from '@/components/bucket/ItemIcon';
import { SOFT_SHADOW } from '@/constants/shadow';
import {
  nearbyItems,
  placesText,
  totalWalk,
  walkBetween,
  walkOrder,
} from '@/lib/bucket/nearby';
import type { BucketItem } from '@/lib/bucket/types';
import { todayKey } from '@/lib/date';
import { hapticSelect, hapticSuccess } from '@/lib/haptics';
import { ensureReminderPermission } from '@/lib/reminders';
import { trackStep } from '@/lib/steps';
import { showToast } from '@/lib/toast';
import { cn } from '@/lib/utils';
import { useBucketItem, useBucketStore } from '@/store/useBucketStore';

const MAX_GOAL_DATE = '2099-12-31';
/** 처음에 골라 두는 근처 곳의 수 (날짜를 아직 안 잡은 가까운 곳부터) */
const PRESELECTED = 2;

/** 하루에 묶기: 근처에 담아 둔 곳을 골라 도는 순서를 보고, 같은 날로 잡는다 */
export default function NearbyScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const start = useBucketItem(id);
  if (!start?.place) {
    return (
      <SafeAreaView edges={['top']} className="flex-1 bg-background">
        <NavBar title="하루에 묶기" />
        <EmptyState
          title="묶을 곳이 없어요"
          description="장소를 뺐거나 지운 항목일 수 있어요."
        />
      </SafeAreaView>
    );
  }
  return <NearbyPicker start={start} />;
}

function NearbyPicker({ start }: { start: BucketItem }) {
  const insets = useSafeAreaInsets();
  const items = useBucketStore((s) => s.items);
  const today = todayKey();
  const near = useMemo(
    () => nearbyItems(start, items, today),
    [start, items, today]
  );
  const [picked, setPicked] = useState<ReadonlySet<string>>(
    () =>
      new Set(
        near
          .filter((it) => !it.goal)
          .slice(0, PRESELECTED)
          .map((it) => it.id)
      )
  );
  const [picking, setPicking] = useState(false);

  const all = [start, ...near];
  const order = walkOrder(
    start,
    near.filter((it) => picked.has(it.id))
  );
  const rest = near.filter((it) => !picked.has(it.id));

  const toggle = (it: BucketItem) => {
    // 보고 있던 곳에서 시작하니 그곳은 뺄 수 없다
    if (it.id === start.id) return;
    hapticSelect();
    setPicked((prev) => {
      const next = new Set(prev);
      if (!next.delete(it.id)) next.add(it.id);
      return next;
    });
  };

  const save = (date: string) => {
    useBucketStore.getState().planDay(
      order.map((it) => it.id),
      date
    );
    trackStep('nearby_day', String(order.length));
    void ensureReminderPermission(true).catch(() => {});
    hapticSuccess();
    showToast(
      `${dayjs(date).format('M월 D일')}에 ${placesText(order.length)}을 묶었어요`
    );
    // 날짜 창이 다 닫힌 뒤에 옮긴다 (창이 떠 있는 화면을 바로 치우면 창이 남거나 오류가 난다)
    setTimeout(() => router.replace('/upcoming'), 350);
  };

  const walk =
    order.length > 1
      ? `걷는 시간은 모두 ${totalWalk(order)}분쯤이에요`
      : '같이 갈 곳을 골라 주세요';

  return (
    <SafeAreaView
      edges={hasCourseMap ? [] : ['top']}
      className="flex-1 bg-background"
    >
      {hasCourseMap ? (
        <View className="flex-1">
          <CourseMap
            points={all.map((it) => it.place!)}
            order={order.map((it) => all.indexOf(it))}
            bottomPadding={40}
            onSelect={(i) => {
              if (all[i]) toggle(all[i]);
            }}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="뒤로"
            hitSlop={6}
            onPress={() => router.back()}
            className="absolute left-4 h-11 w-11 items-center justify-center rounded-full bg-background active:opacity-80"
            style={[{ top: insets.top + 8 }, SOFT_SHADOW]}
          >
            <Icon as={ChevronLeft} size={24} />
          </Pressable>
        </View>
      ) : (
        <NavBar title="하루에 묶기" />
      )}
      <View
        className={cn(
          'bg-background px-5',
          hasCourseMap ? '-mt-6 rounded-t-3xl pt-6' : 'pt-2'
        )}
        style={{
          paddingBottom: insets.bottom + 12,
          ...(hasCourseMap ? { maxHeight: '62%' as const } : { flex: 1 }),
        }}
      >
        {hasCourseMap ? (
          <View className="gap-1">
            <Text weight="700" size={20}>
              하루에 묶기
            </Text>
            <Text variant="muted" size={13}>
              {walk}
            </Text>
          </View>
        ) : (
          <Text weight="700" size={18}>
            {walk}
          </Text>
        )}
        <ScrollView
          showsVerticalScrollIndicator={false}
          className="mt-2"
          contentContainerClassName="pb-3"
        >
          {[...order, ...rest].map((it, i) => (
            <PlaceRow
              key={it.id}
              item={it}
              number={i < order.length ? i + 1 : null}
              detail={
                i === 0
                  ? '여기부터'
                  : i < order.length
                    ? `${i}번에서 걸어서 ${walkBetween(order[i - 1], it)}분쯤`
                    : `걸어서 ${walkBetween(start, it)}분쯤`
              }
              onPress={() => toggle(it)}
            />
          ))}
        </ScrollView>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: order.length < 2 }}
          disabled={order.length < 2}
          onPress={() => setPicking(true)}
          className={cn(
            'h-14 flex-row items-center justify-center gap-2 rounded-full bg-primary active:opacity-80',
            order.length < 2 && 'opacity-40'
          )}
        >
          <Icon
            as={CalendarDays}
            size={18}
            className="text-primary-foreground"
          />
          <Text weight="600" size={16} className="text-primary-foreground">
            {order.length > 1
              ? `${placesText(order.length)} 날짜 정하기`
              : '날짜 정하기'}
          </Text>
        </Pressable>
      </View>
      <DatePickerSheet
        visible={picking}
        value={start.goal && start.goal.date >= today ? start.goal.date : today}
        maxDate={MAX_GOAL_DATE}
        onChange={save}
        onClose={() => setPicking(false)}
      />
    </SafeAreaView>
  );
}

function PlaceRow({
  item,
  number,
  detail,
  onPress,
}: {
  item: BucketItem;
  /** 도는 순서. 고르지 않았으면 null */
  number: number | null;
  detail: string;
  onPress: () => void;
}) {
  const on = number !== null;
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      onPress={onPress}
      className="flex-row items-center gap-3 py-2.5 active:opacity-60"
    >
      <ItemIcon item={item} size={40} bare />
      <View className="flex-1 gap-0.5">
        <Text weight="600" size={15} numberOfLines={1}>
          {on ? `${number}. ${item.title}` : item.title}
        </Text>
        <Text variant="muted" size={12} numberOfLines={1}>
          {detail}
          {/* 이미 잡아 둔 날이 있으면, 묶을 때 그 날짜가 바뀐다는 것을 알 수 있게 */}
          {item.goal
            ? ` · ${dayjs(item.goal.date).format('M월 D일')}로 잡아 둔 곳`
            : ''}
        </Text>
      </View>
      <View
        className={cn(
          'h-6 w-6 items-center justify-center rounded-lg',
          on ? 'bg-primary' : 'border-[1.5px] border-muted-foreground'
        )}
      >
        {on ? (
          <Icon
            as={Check}
            size={15}
            strokeWidth={3}
            className="text-primary-foreground"
          />
        ) : null}
      </View>
    </Pressable>
  );
}
