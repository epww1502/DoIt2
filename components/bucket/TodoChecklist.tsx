import { router } from 'expo-router';
import {
  Check,
  ChevronDown,
  ChevronUp,
  MapPin,
  Plus,
  Route,
  UserPlus,
} from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { Icon, Text } from '@/components/atoms';
import { AssignSheet } from '@/components/bucket/AssignSheet';
import { FaceStack, type FacePerson } from '@/components/space/Faces';
import { useSpacePeople } from '@/hooks/useSpacePeople';
import { assigneesOf } from '@/lib/bucket/assignees';
import { trackStep } from '@/lib/steps';
import { MAX_TODOS } from '@/components/bucket/TodoListField';
import { colors } from '@/constants/colors';
import { fontStyle } from '@/constants/fonts';
import { showAlert } from '@/lib/dialog';
import { hapticSelect, hapticSuccess } from '@/lib/haptics';
import { openPlace } from '@/lib/openPlace';
import {
  itemTodos,
  KIND_META,
  type BucketItem,
  type ItemTodo,
} from '@/lib/bucket/types';
import { cn } from '@/lib/utils';
import { useBucketStore } from '@/store/useBucketStore';

type TodoChecklistProps = {
  item: BucketItem;
  /** 다 체크했을 때 '기록 남길까요?'에서 '남기기'를 누르면 */
  onRecord: () => void;
};

/**
 * 상세 화면의 '할 것' 카드: 눌러서 하나씩 체크하고, 아래 '+ 할 것 추가'로 바로 더 적는다.
 * 기록을 남긴 항목이면 한 줄로 접어 두고, 누르면 펼친다.
 * 할 것이 없으면 '+ 할 것 추가' 줄만 보인다. 위치를 붙인 할 것은 오른쪽 장소 이름을 누르면 지도 앱으로 연다.
 */
export function TodoChecklist({ item, onRecord }: TodoChecklistProps) {
  const checkTodo = useBucketStore((s) => s.checkTodo);
  const addTodo = useBucketStore((s) => s.addTodo);
  const todos = itemTodos(item);
  const doneCount = todos.filter((t) => t.done).length;
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  // 함께 쓰는 공간이면 할 것마다 맡을 사람을 정한다 (혼자면 빈 목록이라 보이지 않는다)
  const spaceId = useBucketStore((s) => s.spaceId);
  const assignTodo = useBucketStore((s) => s.assignTodo);
  const people = useSpacePeople(spaceId);
  const [assigning, setAssigning] = useState<string | null>(null);
  const foldable = !!item.done;
  const [unfolded, setUnfolded] = useState(false);
  const open = !foldable || unfolded;

  const toggle = (id: string) => {
    const next = todos.map((t) => (t.id === id ? { ...t, done: !t.done } : t));
    hapticSelect();
    checkTodo(item.id, id, !todos.find((t) => t.id === id)?.done);
    // 마지막 하나까지 체크했고 아직 기록이 없으면, 기록을 남길지 물어본다
    const allDone = next.length > 0 && next.every((t) => t.done);
    const justFinished = allDone && doneCount < todos.length;
    if (justFinished && !item.done) {
      hapticSuccess();
      showAlert(
        '할 것을 다 했어요! 🎉',
        `${KIND_META[item.kind].doneLabel} 기록을 남길까요?`,
        [
          { text: '나중에', style: 'cancel' },
          { text: '기록 남기기', onPress: onRecord },
        ]
      );
    }
  };

  // 이미 기록을 남긴 항목에 할 것도 없으면 카드를 숨긴다
  if (todos.length === 0 && item.done) return null;

  const add = () => {
    const text = draft.trim();
    if (!text) {
      setAdding(false);
      return;
    }
    addTodo(item.id, text);
    setDraft('');
  };

  // 위치를 정한 할 것이 둘 이상이면 순서대로 이은 코스 지도
  const course =
    todos.filter((t) => t.place).length >= 2 ? (
      <Pressable
        accessibilityRole="button"
        hitSlop={6}
        onPress={() =>
          router.push({ pathname: '/item/course', params: { id: item.id } })
        }
        className="flex-row items-center gap-1 self-start rounded-full px-2.5 py-1 bg-accent active:opacity-60"
      >
        <Icon as={Route} size={13} className="text-primary" />
        <Text weight="600" size={12} className="text-primary">
          코스 보기
        </Text>
      </Pressable>
    ) : null;

  return (
    <View className="gap-1 rounded-2xl border border-border bg-card p-4">
      <Pressable
        accessible={foldable}
        accessibilityRole={foldable ? 'button' : undefined}
        accessibilityState={foldable ? { expanded: open } : undefined}
        accessibilityLabel={
          foldable
            ? `할 것 ${todos.length}개, ${open ? '접기' : '펼치기'}`
            : undefined
        }
        disabled={!foldable}
        hitSlop={12}
        onPress={() => setUnfolded(!unfolded)}
        className={cn(
          'flex-row items-center justify-between',
          open && 'mb-1',
          foldable && 'active:opacity-60'
        )}
      >
        <Text weight="600" size={13} className="text-muted-foreground">
          할 것
        </Text>
        <View className="flex-row items-center gap-3">
          {foldable ? null : course}
          {todos.length > 0 ? (
            <Text weight="700" size={13} className="text-primary">
              {doneCount}/{todos.length}
            </Text>
          ) : null}
          {foldable ? (
            <Icon
              as={open ? ChevronUp : ChevronDown}
              size={18}
              className="text-muted-foreground"
            />
          ) : null}
        </View>
      </Pressable>

      {foldable && open ? course : null}
      {(open ? todos : []).map((todo) => (
        <Pressable
          key={todo.id}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: todo.done }}
          onPress={() => toggle(todo.id)}
          className="flex-row items-center gap-3 py-2 active:opacity-60"
        >
          <View
            className={cn(
              'h-5 w-5 items-center justify-center rounded-md border-[1.5px]',
              todo.done ? 'border-primary bg-primary' : 'border-primary/50'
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
          </View>
          <Text
            size={15}
            className={cn(
              'flex-1',
              todo.done && 'line-through text-muted-foreground'
            )}
          >
            {todo.text}
          </Text>
          {todo.place ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${todo.place.name} 지도에서 보기`}
              hitSlop={6}
              onPress={() => openPlace(todo.place!)}
              className="max-w-[128px] flex-row items-center gap-1 rounded-full px-2.5 py-1 bg-accent active:opacity-60"
            >
              <Icon as={MapPin} size={12} className="text-primary" />
              <Text
                weight="600"
                size={12}
                numberOfLines={1}
                className="shrink text-primary"
              >
                {todo.place.name}
              </Text>
            </Pressable>
          ) : null}
          {people.length > 0 ? (
            <Assignees
              todo={todo}
              people={people}
              onPress={() => setAssigning(todo.id)}
            />
          ) : null}
        </Pressable>
      ))}

      {!open ? null : adding ? (
        <View className="flex-row items-center gap-3 py-1.5">
          <View className="h-5 w-5 rounded-md border-[1.5px] border-dashed border-primary/50" />
          <TextInput
            autoFocus
            value={draft}
            onChangeText={setDraft}
            placeholder="할 것을 적고 엔터"
            placeholderTextColor={colors.gray[400]}
            maxLength={60}
            returnKeyType="done"
            // 엔터로 하나 담고 바로 다음 것을 적는다. 비어 있으면 닫는다
            submitBehavior={draft.trim() ? 'submit' : 'blurAndSubmit'}
            onSubmitEditing={add}
            onBlur={() => {
              if (draft.trim()) add();
              setAdding(false);
            }}
            className="flex-1 text-foreground"
            style={{
              ...fontStyle('400'),
              fontSize: 15,
              paddingVertical: 0,
            }}
          />
        </View>
      ) : todos.length < MAX_TODOS ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => setAdding(true)}
          className="flex-row items-center gap-3 py-2 active:opacity-60"
        >
          <Icon as={Plus} size={20} className="text-primary" />
          <Text weight="600" size={14} className="text-primary">
            할 것 추가
          </Text>
        </Pressable>
      ) : null}

      <AssignSheet
        todo={todos.find((t) => t.id === assigning) ?? null}
        todos={todos}
        people={people}
        onAssign={(todoId, userIds) => {
          assignTodo(item.id, todoId, userIds);
          trackStep('todo_assigned', String(userIds.length));
        }}
        onClose={() => setAssigning(null)}
      />
    </View>
  );
}

/** 할 것 오른쪽: 맡은 사람들의 얼굴. 아직 없으면 점선 동그라미 */
function Assignees({
  todo,
  people,
  onPress,
}: {
  todo: ItemTodo;
  people: FacePerson[];
  onPress: () => void;
}) {
  const on = assigneesOf(
    todo,
    people.map((p) => p.id)
  ).map((id) => people.find((p) => p.id === id)!);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        on.length > 0
          ? `${on.map((p) => p.name).join(', ')} 맡음, 바꾸기`
          : '맡을 사람 정하기'
      }
      hitSlop={8}
      onPress={onPress}
      className="active:opacity-60"
    >
      {on.length > 0 ? (
        <FaceStack people={on} size={26} />
      ) : (
        <View className="h-7 w-7 items-center justify-center rounded-full border border-dashed border-muted-foreground">
          <Icon as={UserPlus} size={14} className="text-muted-foreground" />
        </View>
      )}
    </Pressable>
  );
}
