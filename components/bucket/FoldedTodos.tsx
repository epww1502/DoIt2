import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/atoms';
import { TodoPills } from '@/components/bucket/TodoPills';
import type { ItemTodo } from '@/lib/bucket/types';

type FoldedTodosProps = {
  todos: ItemTodo[];
  /** 여러 개 고르는 중이면 누른 것이 카드로 넘어가게 한다 */
  disabled?: boolean;
  onLongPress?: () => void;
};

/** 일지 카드의 할 것: '할 것 3' 한 줄로 접어 두고, 누르면 모두 보여준다 */
export function FoldedTodos({
  todos,
  disabled,
  onLongPress,
}: FoldedTodosProps) {
  const [open, setOpen] = useState(false);
  if (todos.length === 0) return null;
  return (
    <View>
      <Pressable
        // 카드 자체가 버튼이라 안에 또 버튼 역할을 주지 않는다
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`할 것 ${todos.length}개, ${open ? '접기' : '펼치기'}`}
        disabled={disabled}
        onPress={() => setOpen(!open)}
        onLongPress={onLongPress}
        className="-mb-2 min-h-[44px] flex-row items-center gap-1.5 active:opacity-60"
      >
        <Text weight="600" size={13} className="text-muted-foreground">
          할 것
        </Text>
        <Text weight="700" size={13} className="flex-1 text-primary">
          {todos.length}
        </Text>
        <Icon
          as={open ? ChevronUp : ChevronDown}
          size={18}
          className="text-muted-foreground"
        />
      </Pressable>
      {open ? (
        <TodoPills todos={todos} max={todos.length} className="mt-2" />
      ) : null}
    </View>
  );
}
