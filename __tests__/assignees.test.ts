import {
  assignedCount,
  assigneesOf,
  groupByTodos,
  myTodos,
  withWhom,
} from '@/lib/bucket/assignees';
import {
  applyTodoOps,
  copiedTodos,
  type BucketItem,
  type ItemTodo,
} from '@/lib/bucket/types';

const TODAY = '2026-12-28';
const todo = (id: string, assignees?: string[], done = false): ItemTodo => ({
  id,
  text: id,
  done,
  ...(assignees ? { assignees } : {}),
});
const item = (
  id: string,
  todos: ItemTodo[],
  extra: Partial<BucketItem> = {}
): BucketItem => ({ id, title: id, todos, done: null, ...extra }) as BucketItem;

describe('맡을 사람', () => {
  it('나를 맨 앞에 두고, 나간 사람은 뺀다', () => {
    expect(
      assigneesOf(todo('a', ['c', 'gone', 'me']), ['b', 'c', 'me'], 'me')
    ).toEqual(['me', 'c']);
    expect(assigneesOf(todo('a'), ['me'], 'me')).toEqual([]);
  });

  it('정하기는 그 할 것만 바꾸고, 빈 목록이면 칸을 뺀다', () => {
    const list = [todo('a', undefined, true), todo('b')];
    const on = applyTodoOps(list, [
      { type: 'assign', todoId: 'a', assignees: ['me', 'x'] },
    ]);
    expect(on).toEqual([todo('a', ['me', 'x'], true), todo('b')]);
    expect(assignedCount(on, 'x')).toBe(1);
    expect(
      applyTodoOps(on, [{ type: 'assign', todoId: 'a', assignees: [] }])
    ).toEqual(list);
  });

  it('정하는 사이 상대가 체크해도 둘 다 남는다', () => {
    const next = applyTodoOps(
      [todo('a')],
      [
        { type: 'check', todoId: 'a', done: true },
        { type: 'assign', todoId: 'a', assignees: ['me'] },
      ]
    );
    expect(next).toEqual([todo('a', ['me'], true)]);
  });

  it('베낄 때는 체크와 맡은 사람을 빼고 새 id로', () => {
    const [copy] = copiedTodos(item('i', [todo('a', ['me'], true)]));
    expect(copy).toEqual({ id: expect.any(String), text: 'a', done: false });
    expect(copy.id).not.toBe('a');
  });

  it('내가 맡은 안 한 것만, 날짜가 가까운 것부터. 방금 체크한 것은 남긴다', () => {
    const goal = (date: string) => ({ goal: { date, remind: [] } });
    const placed = [
      { spaceId: 's', item: item('none', [todo('n', ['me'])]) },
      {
        spaceId: 's',
        item: item('late', [todo('l', ['me'])], goal('2027-02-01')),
      },
      {
        spaceId: 's',
        item: item(
          'soon',
          [
            todo('x', ['you']),
            todo('s', ['me', 'you']),
            todo('d', ['me'], true),
          ],
          goal('2027-01-02')
        ),
      },
      { spaceId: null, item: item('local', [todo('z', ['me'])]) },
    ];
    const ids = (keep?: Set<string>) =>
      myTodos(placed, 'me', TODAY, keep).map((m) => m.todo.id);
    expect(ids()).toEqual(['s', 'l', 'n']);
    expect(ids(new Set(['soon:d']))).toEqual(['s', 'd', 'l', 'n']);
  });

  it('같이 맡은 사람은 한 명만 이름으로', () => {
    expect(withWhom([])).toBeNull();
    expect(withWhom(['지우'])).toBe('지우 님과 같이');
    expect(withWhom(['지우', '민호'])).toBe('지우 님 외 1명과 같이');
  });

  it('같은 것을 맡은 사람끼리 한 번에 알린다', () => {
    expect(
      groupByTodos(
        new Map([
          ['a', new Set(['x', 'y'])],
          ['b', new Set(['x', 'y', 'z'])],
        ])
      )
    ).toEqual([
      { todoIds: ['a', 'b'], userIds: ['x', 'y'] },
      { todoIds: ['b'], userIds: ['z'] },
    ]);
  });
});
