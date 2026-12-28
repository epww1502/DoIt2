import { useLocalSearchParams } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useMemo } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

import { Icon, NavBar, Text } from '@/components/atoms';
import { EmptyState } from '@/components/bucket/EmptyState';
import { CourseMap, hasCourseMap } from '@/components/bucket/CourseMap';
import { itemTodos, type PlaceInfo } from '@/lib/bucket/types';
import { openPlace } from '@/lib/openPlace';
import { cn } from '@/lib/utils';
import { useBucketItem, useBucketStore } from '@/store/useBucketStore';

/** 아래 목록이 가리는 높이 (핀들을 이만큼 위로 모은다) */
const LIST_HEIGHT = 260;

type Stop = { id: string; text: string; done: boolean; place: PlaceInfo };

/**
 * 코스 보기: 위치를 정한 할 것을 순서대로 번호 핀으로 찍고 선으로 잇는다.
 * 핀이나 아래 목록을 누르면 그곳을 지도 앱으로 연다.
 * 순서는 수정 화면의 '순서 바꾸기'로 바꾼다.
 * ids로 열면 하루에 묶은 항목들(다가오는 일정)을 그 순서대로 보여준다.
 */
export default function CourseScreen() {
  const { id, ids } = useLocalSearchParams<{ id?: string; ids?: string }>();
  const item = useBucketItem(id ?? '');
  const items = useBucketStore((s) => s.items);
  const insets = useSafeAreaInsets();

  const stops = useMemo((): Stop[] => {
    if (ids) {
      const byId = new Map(items.map((it) => [it.id, it]));
      return ids.split(',').flatMap((key): Stop[] => {
        const it = byId.get(key);
        return it?.place
          ? [{ id: it.id, text: it.title, done: !!it.done, place: it.place }]
          : [];
      });
    }
    return itemTodos(item).flatMap((t): Stop[] =>
      t.place ? [{ id: t.id, text: t.text, done: t.done, place: t.place }] : []
    );
  }, [ids, items, item]);

  const title = ids ? '하루 코스' : item ? `${item.title} 코스` : '코스';

  if (stops.length === 0 || !hasCourseMap) {
    return (
      <SafeAreaView edges={['top']} className="flex-1 bg-background">
        <NavBar title={title} />
        <EmptyState
          title="코스로 볼 곳이 없어요"
          description={
            ids
              ? '장소를 뺐거나 지운 항목일 수 있어요.'
              : '수정 화면에서 할 것마다 핀을 눌러\n위치를 정해보세요.'
          }
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-background">
      <NavBar title={title} />
      <View className="flex-1">
        <CourseMap
          points={stops.map((t) => t.place)}
          bottomPadding={LIST_HEIGHT}
          onSelect={(i) => {
            if (stops[i]) openPlace(stops[i].place);
          }}
        />

        <View
          className="absolute bottom-0 left-0 right-0 rounded-t-3xl bg-background px-5 pt-4"
          style={{ paddingBottom: insets.bottom + 12 }}
        >
          <ScrollView
            showsVerticalScrollIndicator={false}
            style={{ maxHeight: LIST_HEIGHT - 40 }}
            contentContainerClassName="gap-1"
          >
            {stops.map((todo, i) => (
              <Pressable
                key={todo.id}
                accessibilityRole="button"
                accessibilityLabel={`${i + 1}번 ${todo.text} 지도에서 보기`}
                onPress={() => openPlace(todo.place)}
                className="flex-row items-center gap-3 rounded-2xl py-2 active:opacity-60"
              >
                <View
                  className={cn(
                    'h-7 w-7 items-center justify-center rounded-full',
                    todo.done ? 'bg-accent' : 'bg-primary'
                  )}
                >
                  {/* 번호는 늘 보이고, 한 곳은 옅게 */}
                  <Text
                    weight="700"
                    size={13}
                    className={todo.done ? 'text-primary' : 'text-white'}
                  >
                    {i + 1}
                  </Text>
                </View>
                <View className="flex-1 gap-0.5">
                  <Text
                    weight="600"
                    size={15}
                    numberOfLines={1}
                    className={cn(
                      todo.done && 'line-through text-muted-foreground'
                    )}
                  >
                    {todo.text}
                  </Text>
                  <Text variant="muted" size={12} numberOfLines={1}>
                    {todo.place.name}
                  </Text>
                </View>
                <Icon
                  as={ChevronRight}
                  size={18}
                  className="text-muted-foreground"
                />
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </View>
    </SafeAreaView>
  );
}
