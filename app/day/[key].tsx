import dayjs from 'dayjs';
import { router, useLocalSearchParams } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { FlatList, Pressable, View } from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

import { Icon, NavBar, Text } from '@/components/atoms';
import { CategoryIcon } from '@/components/bucket/CategoryIcon';
import { EmptyState } from '@/components/bucket/EmptyState';
import { suggestionToInput, type AiSuggestion } from '@/lib/bucket/aiDraft';
import { goalLabel } from '@/lib/bucket/calendarEvent';
import {
  DEFAULT_GOAL_REMIND,
  isResting,
  newTodoId,
  type BucketItem,
} from '@/lib/bucket/types';
import { todayKey } from '@/lib/date';
import { showAlert } from '@/lib/dialog';
import { nextSpecialDate, specialDayIdeas } from '@/lib/specialDays';
import { trackStep } from '@/lib/steps';
import { useBucketStore } from '@/store/useBucketStore';

/**
 * 특별한 날(설날·어버이날)에 뭐 할지: 그날 하기 좋은 것을 담거나, 담아 둔 것 하나를 그날로 정한다.
 * 담으면 지금 공간에 그날을 목표 날짜로 넣는다
 */
export default function SpecialDayScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const insets = useSafeAreaInsets();
  const items = useBucketStore((s) => s.items);
  const addItem = useBucketStore((s) => s.addItem);
  const updateItem = useBucketStore((s) => s.updateItem);
  const special = nextSpecialDate(key, todayKey());

  if (!special) {
    return (
      <SafeAreaView edges={['top']} className="flex-1 bg-background">
        <NavBar title="특별한 날" />
        <EmptyState
          title="찾을 수 없는 날이에요"
          description="앱을 새 버전으로 바꾸면 보일 수 있어요."
        />
      </SafeAreaView>
    );
  }

  const day = special.date;
  const label = dayjs(day).format('M월 D일 (dd)');
  const ideas = specialDayIdeas(
    key,
    items.map((it) => it.title)
  );
  // 이미 그날로 정한 것을 맨 위에
  const planned = (it: BucketItem) => Number(it.goal?.date === day);
  const todo = items
    .filter((it) => !it.done && !isResting(it, day))
    .sort((a, b) => planned(b) - planned(a));

  const finish = (title: string) => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
    showAlert(
      `${label}로 정했어요`,
      `'${title}'의 목표 날짜예요. 다가오는 일정에서도 볼 수 있어요.`
    );
  };

  const addIdea = (idea: AiSuggestion) => {
    addItem({
      ...suggestionToInput(idea, null, newTodoId),
      goal: { date: day, remind: DEFAULT_GOAL_REMIND },
    });
    trackStep('special_day_added', key);
    finish(idea.title);
  };

  const choose = (item: BucketItem) => {
    if (item.goal?.date === day) return;
    const apply = () => {
      updateItem(item.id, {
        goal: { date: day, remind: item.goal?.remind ?? DEFAULT_GOAL_REMIND },
      });
      finish(item.title);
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
      <NavBar title={special.title} />
      <FlatList
        showsVerticalScrollIndicator={false}
        data={todo}
        keyExtractor={(it) => it.id}
        contentContainerClassName="gap-3 px-5 pt-2"
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        ListHeaderComponent={
          <View className="gap-6 pb-1">
            {ideas.length > 0 ? (
              <View className="gap-2.5">
                <View className="gap-1">
                  <Text weight="700" size={17}>
                    {`${special.title}에 하기 좋은 것`}
                  </Text>
                  <Text variant="muted" size={14}>
                    {`담으면 ${label}로 정해요`}
                  </Text>
                </View>
                {ideas.map((idea) => (
                  <Pressable
                    key={idea.title}
                    accessibilityRole="button"
                    accessibilityLabel={`${idea.title}, ${label}로 담기`}
                    onPress={() => addIdea(idea)}
                    className="flex-row items-center gap-3 rounded-2xl p-4 bg-accent active:opacity-80"
                  >
                    <CategoryIcon category={idea.category} size={22} />
                    <Text
                      weight="600"
                      size={15}
                      numberOfLines={2}
                      className="flex-1"
                    >
                      {idea.title}
                    </Text>
                    <View className="h-8 flex-row items-center gap-1 rounded-full bg-primary px-3">
                      <Icon
                        as={Plus}
                        size={14}
                        className="text-primary-foreground"
                      />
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
            {todo.length > 0 ? (
              <Text weight="700" size={17}>
                담아 둔 것에서 고르기
              </Text>
            ) : null}
          </View>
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
