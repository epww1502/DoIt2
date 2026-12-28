import { Check } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Icon, Text } from '@/components/atoms';
import { SheetModal } from '@/components/atoms/SheetModal';
import { SheetPanel } from '@/components/atoms/SheetPanel';
import { Face, type FacePerson } from '@/components/space/Faces';
import { assignedCount, assigneesOf } from '@/lib/bucket/assignees';
import type { ItemTodo } from '@/lib/bucket/types';
import { hapticSelect } from '@/lib/haptics';
import { cn } from '@/lib/utils';

type AssignSheetProps = {
  /** 맡을 사람을 정할 할 것. null이면 닫혀 있다 */
  todo: ItemTodo | null;
  /** 이 항목의 할 것 전부 (사람마다 몇 개 맡았는지 센다) */
  todos: ItemTodo[];
  people: FacePerson[];
  onAssign: (todoId: string, userIds: string[]) => void;
  onClose: () => void;
};

/** '누가 할까요?': 할 것 하나를 맡을 사람을 여러 명 고른다 */
export function AssignSheet({ todo, onClose, ...rest }: AssignSheetProps) {
  return (
    <SheetModal visible={todo !== null} onRequestClose={onClose}>
      {todo ? (
        <AssignPanel key={todo.id} todo={todo} onClose={onClose} {...rest} />
      ) : null}
    </SheetModal>
  );
}

function AssignPanel({
  todo,
  todos,
  people,
  onAssign,
  onClose,
}: AssignSheetProps & { todo: ItemTodo }) {
  const insets = useSafeAreaInsets();
  const ids = people.map((p) => p.id);
  const [before] = useState(() => assigneesOf(todo, ids));
  const [picked, setPicked] = useState<string[]>(before);

  const toggle = (id: string) => {
    hapticSelect();
    setPicked((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };
  const save = (userIds: string[]) => {
    onAssign(todo.id, userIds);
    onClose();
  };

  return (
    <View className="flex-1 justify-end">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="닫기"
        onPress={onClose}
        className="absolute inset-0 bg-black/40"
      />
      <SheetPanel onClose={onClose} handleOnly style={{ maxHeight: '85%' }}>
        <View
          className="shrink gap-4 rounded-t-3xl bg-background px-5 pt-8"
          style={{ paddingBottom: insets.bottom + 12 }}
        >
          <View className="gap-1">
            <Text weight="700" size={20}>
              누가 할까요?
            </Text>
            <Text variant="muted" size={13} numberOfLines={2}>
              {todo.text} ·{' '}
              {before.length > 0
                ? `${before.length}명이 맡았어요`
                : '여러 명 고를 수 있어요'}
            </Text>
          </View>
          <ScrollView
            showsVerticalScrollIndicator={false}
            className="shrink"
            contentContainerClassName="gap-1.5"
          >
            {people.map((p) => {
              const on = picked.includes(p.id);
              const count = assignedCount(todos, p.id);
              return (
                <Pressable
                  key={p.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  onPress={() => toggle(p.id)}
                  className={cn(
                    'flex-row items-center gap-3 rounded-2xl px-3.5 py-2.5 active:opacity-70',
                    on && 'bg-accent'
                  )}
                >
                  <Face person={p} size={40} />
                  <View className="flex-1 gap-0.5">
                    <Text weight="600" size={15} numberOfLines={1}>
                      {p.name}
                    </Text>
                    <Text variant="muted" size={12}>
                      {count > 0 ? `${count}개 맡았어요` : '아직 없어요'}
                    </Text>
                  </View>
                  <View
                    className={cn(
                      'h-6 w-6 items-center justify-center rounded-lg',
                      on
                        ? 'bg-primary'
                        : 'border-[1.5px] border-muted-foreground'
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
            })}
          </ScrollView>
          <View className="flex-row gap-2.5">
            <Button label="다 같이" variant="soft" onPress={() => save(ids)} />
            <Button
              label={
                picked.length > 0
                  ? `${picked.length}명으로 정하기`
                  : before.length > 0
                    ? '맡은 사람 없애기'
                    : '정하기'
              }
              disabled={picked.length === 0 && before.length === 0}
              onPress={() => save(picked)}
              className="flex-1"
            />
          </View>
        </View>
      </SheetPanel>
    </View>
  );
}
