import { Check } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/atoms';
import { Face } from '@/components/space/Faces';
import { openPlaced } from '@/hooks/useAllSpaces';
import { useSpacePeople } from '@/hooks/useSpacePeople';
import type { PlacedItem } from '@/lib/bucket/allSpaces';
import {
  assigneesOf,
  myTodos,
  todoKey,
  withWhom,
  type MyTodo,
} from '@/lib/bucket/assignees';
import { goalDday } from '@/components/bucket/goalDday';
import { todayKey } from '@/lib/date';
import { hapticSelect } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { useBucketStore } from '@/store/useBucketStore';
import { useSpaceStore } from '@/store/useSpaceStore';

/** 다가오는 일정 맨 위: 내가 맡은 것. 여기서 바로 체크한다 (없으면 보이지 않는다) */
export function MyTodosCard({ placed }: { placed: PlacedItem[] }) {
  const me = useSpaceStore((s) => s.userId);
  const spaces = useSpaceStore((s) => s.spaces);
  // 이 화면에 있는 동안 체크한 것은 남겨 둔다 (잘못 눌렀으면 다시 풀 수 있게)
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set());
  const mine = useMemo(() => {
    const shared = new Set(
      spaces.filter((s) => !s.is_personal).map((s) => s.id)
    );
    return myTodos(
      placed.filter((p) => p.spaceId && shared.has(p.spaceId)),
      me,
      todayKey(),
      kept
    );
  }, [placed, spaces, me, kept]);
  if (mine.length === 0) return null;

  const toggle = ({ spaceId, item, todo }: MyTodo) => {
    hapticSelect();
    setKept((prev) => new Set(prev).add(todoKey(item.id, todo.id)));
    useBucketStore.getState().checkTodo(item.id, todo.id, !todo.done, spaceId);
  };

  return (
    <View className="gap-1 rounded-2xl p-4 bg-accent">
      <View className="flex-row items-center gap-2.5 pb-1">
        <Face
          person={{
            id: 'me',
            index: 0,
            name: '나',
            avatarPath: null,
            isMe: true,
          }}
          size={28}
        />
        <Text weight="700" size={15} className="flex-1">
          내가 맡은 것
        </Text>
        <Text weight="700" size={15} className="text-primary">
          {mine.filter((m) => !m.todo.done).length}
        </Text>
      </View>
      {mine.map((m) => (
        <MyTodoRow
          key={todoKey(m.item.id, m.todo.id)}
          mine={m}
          onToggle={() => toggle(m)}
        />
      ))}
    </View>
  );
}

function MyTodoRow({ mine, onToggle }: { mine: MyTodo; onToggle: () => void }) {
  const { spaceId, item, todo } = mine;
  const people = useSpacePeople(spaceId);
  const names = assigneesOf(
    todo,
    people.filter((p) => !p.isMe).map((p) => p.id)
  ).map((id) => people.find((p) => p.id === id)!.name);
  const detail = [
    withWhom(names) ?? item.title,
    item.goal ? goalDday(item.goal.date) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <View className="flex-row items-center gap-3">
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={todo.text}
        accessibilityState={{ checked: todo.done }}
        hitSlop={10}
        onPress={onToggle}
        className={cn(
          'h-[22px] w-[22px] items-center justify-center rounded-md border-[1.5px] active:opacity-60',
          todo.done ? 'border-primary bg-primary' : 'border-primary bg-card'
        )}
      >
        {todo.done ? (
          <Icon
            as={Check}
            size={14}
            strokeWidth={3}
            className="text-primary-foreground"
          />
        ) : null}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() => openPlaced({ spaceId, item })}
        className="flex-1 gap-0.5 py-2 active:opacity-60"
      >
        <Text
          weight="500"
          size={15}
          numberOfLines={1}
          className={cn(todo.done && 'line-through text-muted-foreground')}
        >
          {todo.text}
        </Text>
        <Text variant="muted" size={12} numberOfLines={1}>
          {detail}
        </Text>
      </Pressable>
    </View>
  );
}
