/**
 * 할 것을 맡은 사람. 할 것마다 user id 목록(assignees)으로 두고, 나간 사람은 없는 것으로 본다.
 * 여럿이 맡아도 한 사람이 체크하면 끝난 것이다.
 */
import { isResting, itemTodos, type BucketItem, type ItemTodo } from './types';

/** 맡은 사람들: 나를 맨 앞에, 나머지는 공간 멤버 순서로 */
export function assigneesOf(
  todo: Pick<ItemTodo, 'assignees'>,
  memberIds: string[],
  me: string | null = null
): string[] {
  const on = new Set(Array.isArray(todo.assignees) ? todo.assignees : []);
  return memberIds
    .filter((id) => on.has(id))
    .sort((a, b) => Number(b === me) - Number(a === me));
}

/** 이 항목에서 그 사람이 맡은 할 것 수 */
export function assignedCount(todos: ItemTodo[], userId: string) {
  return todos.filter((t) => t.assignees?.includes(userId)).length;
}

export type MyTodo = {
  spaceId: string;
  item: BucketItem;
  todo: ItemTodo;
};

/**
 * 내가 맡은 아직 안 한 것. 날짜가 가까운 항목부터, 날짜가 없는 것은 뒤로.
 * keep: 방금 체크한 것 ('항목:할 것'). 바로 사라지면 잘못 눌렀을 때 되돌릴 수 없어서 남겨 둔다
 */
export function myTodos(
  placed: { spaceId: string | null; item: BucketItem }[],
  me: string | null,
  today: string,
  keep: ReadonlySet<string> = new Set()
): MyTodo[] {
  if (!me) return [];
  const day = (item: BucketItem) => item.goal?.date ?? '9999';
  return placed
    .flatMap(({ spaceId, item }): MyTodo[] => {
      if (!spaceId || item.done || isResting(item, today)) return [];
      return itemTodos(item)
        .filter(
          (t) =>
            t.assignees?.includes(me) &&
            (!t.done || keep.has(todoKey(item.id, t.id)))
        )
        .map((todo) => ({ spaceId, item, todo }));
    })
    .sort((a, b) => day(a.item).localeCompare(day(b.item)));
}

export const todoKey = (itemId: string, todoId: string) =>
  `${itemId}:${todoId}`;

/** '지우 님과 같이', 셋부터 '지우 님 외 1명과 같이'. 나 혼자면 null */
export function withWhom(names: string[]) {
  if (names.length === 0) return null;
  return names.length === 1
    ? `${names[0]} 님과 같이`
    : `${names[0]} 님 외 ${names.length - 1}명과 같이`;
}

/** 새로 맡은 사람들을, 같은 것을 맡은 사람끼리 묶는다 (알림을 한 번에 보내려고) */
export function groupByTodos(assigned: Map<string, Set<string>>) {
  const byUser = new Map<string, string[]>();
  for (const [todoId, users] of assigned) {
    for (const u of users) byUser.set(u, [...(byUser.get(u) ?? []), todoId]);
  }
  const groups = new Map<string, { todoIds: string[]; userIds: string[] }>();
  for (const [userId, todoIds] of byUser) {
    const key = [...todoIds].sort().join();
    const group = groups.get(key) ?? { todoIds, userIds: [] };
    group.userIds.push(userId);
    groups.set(key, group);
  }
  return [...groups.values()];
}
