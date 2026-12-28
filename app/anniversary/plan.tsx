import dayjs from 'dayjs';
import { router, useLocalSearchParams } from 'expo-router';
import { Plus, RefreshCw } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

import { PastRecordList } from '@/components/anniversary/PastRecordList';
import { Icon, NavBar, Text } from '@/components/atoms';
import { CategoryIcon } from '@/components/bucket/CategoryIcon';
import { EmptyState } from '@/components/bucket/EmptyState';
import { upcomingDates } from '@/lib/anniversary/dates';
import { anniversaryIdeas } from '@/lib/anniversary/ideas';
import { pastRecords } from '@/lib/anniversary/past';
import { suggestionToInput, type AiSuggestion } from '@/lib/bucket/aiDraft';
import { goalLabel } from '@/lib/bucket/calendarEvent';
import {
  DEFAULT_GOAL_REMIND,
  isResting,
  newTodoId,
  type AnniversaryLink,
  type BucketItem,
} from '@/lib/bucket/types';
import { todayKey } from '@/lib/date';
import { showAlert } from '@/lib/dialog';
import { showToast } from '@/lib/toast';
import { trackStep } from '@/lib/steps';
import {
  anniversaryKey,
  useAnniversaryStore,
} from '@/store/useAnniversaryStore';
import { LOCAL_KEY, useBucketStore } from '@/store/useBucketStore';
import { useSpace } from '@/store/useSpaceStore';

/**
 * '이날 뭐 할까요?': 그날 하기 좋은 것(기념일 종류·그날 계절에 맞춘 추천)을 담거나,
 * 담아 둔 것 하나를 골라 그날로 정한다. 지난 기념일에 한 것도 보여 준다.
 * id·space가 있으면 그 기념일에 맞춰 고른다
 */
export default function PlanAnniversaryScreen() {
  const params = useLocalSearchParams<{
    day?: string;
    id?: string;
    space?: string;
  }>();
  const day = params.day ?? todayKey();
  const today = todayKey();
  const insets = useSafeAreaInsets();
  const items = useBucketStore((s) => s.items);
  const currentSpace = useBucketStore((s) => s.spaceId);
  const addItem = useBucketStore((s) => s.addItem);
  const updateItem = useBucketStore((s) => s.updateItem);
  const spaceId = params.space
    ? params.space === LOCAL_KEY
      ? null
      : params.space
    : currentSpace;
  const anniversary = useAnniversaryStore((s) =>
    s.bySpace[anniversaryKey(spaceId)]?.find((a) => a.id === params.id)
  );
  const space = useSpace(spaceId);
  const together = !!space && !space.is_personal;
  const label = dayjs(day).format('M월 D일 (dd)');
  // 그날의 이름 ('1주년', '지우 생일'). 기념일을 모르면 날짜로
  const occasion = anniversary
    ? (upcomingDates(anniversary, day, 1).find((o) => o.date === day)?.label ??
      anniversary.title)
    : null;

  const todo = useMemo(() => {
    const open = items.filter((it) => !it.done && !isResting(it, day));
    // 이미 그날로 정한 것을 맨 위에
    const planned = (it: BucketItem) => Number(isChosen(it, day, params.id));
    return open.sort((a, b) => planned(b) - planned(a));
  }, [items, day, params.id]);

  /** 이 기념일에 할 것으로 잇는다. added: 이 화면에서 새로 담았는지 */
  const linkTo = (added: boolean): AnniversaryLink | null =>
    anniversary && occasion
      ? { id: anniversary.id, date: day, label: occasion, added }
      : null;

  // 다시 뽑을 때마다 바뀐다
  const [round, setRound] = useState(0);
  const ideas = useMemo(
    () =>
      anniversary
        ? anniversaryIdeas({
            kind: anniversary.kind,
            day,
            existing: items.map((it) => it.title),
            together,
            count: 4,
          })
        : [],
    // round가 바뀌면 새로 뽑는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [anniversary, day, together, round]
  );
  const past = useMemo(
    () => (anniversary ? pastRecords(anniversary, items, today) : []),
    [anniversary, items, today]
  );

  const doneMessage = (title: string) =>
    showAlert(
      `${label}로 정했어요`,
      `'${title}'의 목표 날짜예요. 다가오는 일정에서도 볼 수 있어요.`
    );

  const addIdea = (idea: AiSuggestion) => {
    addItem({
      ...suggestionToInput(idea, null, newTodoId),
      goal: { date: day, remind: DEFAULT_GOAL_REMIND },
      anniversary: linkTo(true),
    });
    if (anniversary) trackStep('anniversary_idea_added', anniversary.kind);
    router.back();
    doneMessage(idea.title);
  };

  const choose = (item: BucketItem) => {
    // 이 기념일에 담은 것을 다른 해로 옮긴 것이면 '새로 담은 것'을 그대로 둔다
    const added =
      item.anniversary?.id === params.id && !!item.anniversary?.added;
    const link = linkTo(added);
    const linked = link ? { anniversary: link } : {};
    if (isChosen(item, day, params.id)) {
      // 날짜만 같던 것도 이제 이 기념일에 잇는다
      if (link && item.anniversary?.id !== link.id) {
        updateItem(item.id, linked);
      }
      router.back();
      return;
    }
    const apply = () => {
      updateItem(item.id, {
        ...linked,
        goal: {
          date: day,
          remind: item.goal?.remind ?? DEFAULT_GOAL_REMIND,
        },
      });
      router.back();
      doneMessage(item.title);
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
        // 기념일이 평일이면 가까운 주말로 잡아 둔 채 잇는다
        ...(link
          ? [
              {
                text: '날짜는 두고 기념일에만 잇기',
                onPress: () => {
                  updateItem(item.id, linked);
                  router.back();
                  showToast(`'${link.label}'에 할 것으로 이었어요`);
                },
              },
            ]
          : []),
        { text: `${label}로 옮기기`, onPress: apply },
      ]
    );
  };

  const header = (
    <View className="gap-6 pb-1">
      {ideas.length > 0 ? (
        <View className="gap-2.5">
          <View className="flex-row items-center justify-between">
            <Text weight="700" size={17}>
              {`${occasion}에 하기 좋은 것`}
            </Text>
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => setRound((r) => r + 1)}
              className="flex-row items-center gap-1 active:opacity-60"
            >
              <Icon as={RefreshCw} size={14} className="text-primary" />
              <Text weight="600" size={13} className="text-primary">
                다시 뽑기
              </Text>
            </Pressable>
          </View>
          {ideas.map((idea) => (
            <Pressable
              key={idea.title}
              accessibilityRole="button"
              accessibilityLabel={`${idea.title}, ${label}로 담기`}
              onPress={() => addIdea(idea)}
              className="flex-row items-center gap-3 rounded-2xl border border-border bg-card p-4 active:opacity-80"
            >
              <CategoryIcon category={idea.category} size={22} />
              <Text weight="600" size={15} numberOfLines={1} className="flex-1">
                {idea.title}
              </Text>
              <View className="h-8 flex-row items-center gap-1 rounded-full bg-primary px-3">
                <Icon as={Plus} size={14} className="text-primary-foreground" />
                <Text
                  weight="600"
                  size={13}
                  className="text-primary-foreground"
                >
                  담기
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      ) : null}

      {past.length > 0 ? (
        <View className="gap-2.5">
          <Text weight="700" size={17}>
            지난 기념일에 한 것
          </Text>
          <PastRecordList records={past} max={3} />
        </View>
      ) : null}

      {todo.length > 0 ? (
        <View className="gap-1">
          {ideas.length > 0 || past.length > 0 ? (
            <Text weight="700" size={17}>
              담아 둔 것에서 고르기
            </Text>
          ) : null}
          <Text variant="muted" size={14}>
            {`버킷리스트에서 고르면 ${label}로 정해요`}
          </Text>
        </View>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-background">
      <NavBar title="이날 뭐 할까요?" />
      <FlatList
        showsVerticalScrollIndicator={false}
        data={todo}
        keyExtractor={(it) => it.id}
        contentContainerClassName="grow gap-3 px-5 pt-2"
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        ListHeaderComponent={header}
        ListEmptyComponent={
          ideas.length > 0 ? undefined : (
            <EmptyState
              title="아직 담은 게 없어요"
              description="하고 싶은 걸 담으면 여기서 고를 수 있어요."
              actionLabel="버킷리스트 담기"
              onAction={() => router.replace('/item/new')}
            />
          )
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
            {isChosen(item, day, params.id) ? (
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

/** 이미 이날(이 기념일)에 하기로 했는지 */
function isChosen(item: BucketItem, day: string, anniversaryId?: string) {
  const link = item.anniversary;
  if (link && link.id === anniversaryId && link.date === day) return true;
  return item.goal?.date === day;
}
