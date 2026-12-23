import dayjs from 'dayjs';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

import { NavBar, Text } from '@/components/atoms';
import { CategoryIcon } from '@/components/bucket/CategoryIcon';
import { EmptyState } from '@/components/bucket/EmptyState';
import { goalLabel } from '@/lib/bucket/calendarEvent';
import {
  DEFAULT_GOAL_REMIND,
  isResting,
  type BucketItem,
} from '@/lib/bucket/types';
import { todayKey } from '@/lib/date';
import { showAlert } from '@/lib/dialog';
import { useBucketStore } from '@/store/useBucketStore';

/** '이날 뭐 할까요?': 담아 둔 것 하나를 골라 그날로 정한다 */
export default function PlanAnniversaryScreen() {
  const { day = todayKey() } = useLocalSearchParams<{ day?: string }>();
  const insets = useSafeAreaInsets();
  const items = useBucketStore((s) => s.items);
  const updateItem = useBucketStore((s) => s.updateItem);
  const label = dayjs(day).format('M월 D일 (dd)');
  const todo = useMemo(() => {
    const open = items.filter((it) => !it.done && !isResting(it, day));
    // 이미 그날로 정한 것을 맨 위에
    const planned = (it: BucketItem) => Number(it.goal?.date === day);
    return open.sort((a, b) => planned(b) - planned(a));
  }, [items, day]);

  const choose = (item: BucketItem) => {
    if (item.goal?.date === day) {
      router.back();
      return;
    }
    const apply = () => {
      updateItem(item.id, {
        goal: {
          date: day,
          remind: item.goal?.remind ?? DEFAULT_GOAL_REMIND,
        },
      });
      router.back();
      showAlert(
        `${label}로 정했어요`,
        `'${item.title}'의 목표 날짜예요. 다가오는 일정에서도 볼 수 있어요.`
      );
    };
    if (!item.goal) {
      apply();
      return;
    }
    showAlert(
      '날짜를 옮길까요?',
      `지금은 ${goalLabel(item.goal)}로 정해져 있어요.`,
      [
        { text: '그대로 두기', style: 'cancel' },
        { text: `${label}로 옮기기`, onPress: apply },
      ]
    );
  };

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-background">
      <NavBar title="이날 뭐 할까요?" />
      <FlatList
        data={todo}
        keyExtractor={(it) => it.id}
        contentContainerClassName="grow gap-3 px-5 pt-2"
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        ListHeaderComponent={
          todo.length > 0 ? (
            <Text variant="muted" size={14} className="pb-1">
              {`버킷리스트에서 고르면 ${label}로 정해요`}
            </Text>
          ) : undefined
        }
        ListEmptyComponent={
          <EmptyState
            title="아직 담은 게 없어요"
            description="하고 싶은 걸 담으면 여기서 고를 수 있어요."
            actionLabel="버킷리스트 담기"
            onAction={() => router.replace('/item/new')}
          />
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => choose(item)}
            className="flex-row items-center gap-3 rounded-2xl border border-border bg-card p-4 active:opacity-80"
          >
            <CategoryIcon category={item.category} size={22} />
            <View className="flex-1 gap-0.5">
              <Text weight="600" size={16} numberOfLines={1}>
                {item.title}
              </Text>
              {item.goal ? (
                <Text variant="muted" size={12} numberOfLines={1}>
                  {goalLabel(item.goal)}
                </Text>
              ) : null}
            </View>
            {item.goal?.date === day ? (
              <Text weight="600" size={13} className="text-primary">
                정했어요
              </Text>
            ) : null}
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}
