import { clashDays, clashLabel, mergeSpaces } from '@/lib/bucket/allSpaces';
import type { BucketItem } from '@/lib/bucket/types';
import * as remote from '@/lib/supabase/bucketRemote';
import { useBucketStore } from '@/store/useBucketStore';
import { useOutboxStore } from '@/store/useOutboxStore';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
jest.mock('@/lib/supabase/client', () => ({
  isSupabaseConfigured: false,
  supabase: {},
}));
jest.mock('@/lib/push', () => ({ notifySpace: jest.fn() }));
jest.mock('@/lib/supabase/bucketRemote', () => ({
  ...jest.requireActual('@/lib/supabase/bucketRemote'),
  fetchItems: jest.fn(),
  updateItemFields: jest.fn(),
}));

const fetchItems = remote.fetchItems as jest.Mock;
const updateItemFields = remote.updateItemFields as jest.Mock;

const item = (id: string, over: Partial<BucketItem> = {}): BucketItem => ({
  id,
  kind: 'place',
  title: id,
  category: 'culture',
  setting: 'outdoor',
  location: '',
  memo: '',
  createdAt: '2026-11-13T00:00:00.000Z',
  done: null,
  ...over,
});
const goal = (date: string, until?: string) =>
  ({ goal: { date, until, remind: [] } }) as unknown as Partial<BucketItem>;
/** 서버 행 */
const row = ({ createdAt, ...it }: BucketItem, space: string) => ({
  ...it,
  space_id: space,
  created_at: createdAt,
});

describe('모든 공간 모으기', () => {
  it('지금 공간은 화면의 목록으로, 나머지는 저장해 둔 목록으로 모은다', () => {
    const placed = mergeSpaces({
      items: [item('a-new')],
      cache: { a: [item('a-old')], b: [item('b1')], local: [item('mine')] },
      current: 'a',
      spaceIds: ['a', 'b'],
    });
    expect(placed.map((p) => [p.spaceId, p.item.id])).toEqual([
      [null, 'mine'],
      ['a', 'a-new'],
      ['b', 'b1'],
    ]);
  });

  it('나간 공간의 목록이 폰에 남아 있어도 섞지 않는다', () => {
    const placed = mergeSpaces({
      items: [],
      cache: { left: [item('x')] },
      current: null,
      spaceIds: [],
    });
    expect(placed).toEqual([]);
  });
});

describe('겹치는 날', () => {
  const today = '2026-12-23';
  it('다른 공간의 일정과 같은 날이면 알려준다 (기간도)', () => {
    const days = clashDays(
      [
        { spaceId: 'a', item: item('1', goal('2026-12-26')) },
        { spaceId: 'b', item: item('2', goal('2026-12-25', '2026-12-27')) },
      ],
      today
    );
    expect(days).toEqual([{ day: '2026-12-26', count: 2 }]);
    expect(clashLabel(days[0])).toContain('12월 26일');
  });

  it('같은 공간끼리, 지난 날, 해낸 것은 겹침이 아니다', () => {
    const done = { date: today, rating: 5, review: '' } as never;
    expect(
      clashDays(
        [
          { spaceId: 'a', item: item('1', goal('2026-12-26')) },
          { spaceId: 'a', item: item('2', goal('2026-12-26')) },
          { spaceId: 'b', item: item('3', goal('2026-12-20')) },
          { spaceId: 'a', item: item('4', goal('2026-12-20')) },
          {
            spaceId: 'b',
            item: item('5', { ...goal('2026-12-26'), done }),
          },
        ],
        today
      )
    ).toEqual([]);
  });
});

describe('다른 공간 목록 받기', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useOutboxStore.getState().clear();
    useBucketStore.setState({ spaceId: 'a', items: [item('a1')], cache: {} });
  });

  it('지금 공간은 두고 나머지만 받는다. 하나가 실패해도 다른 것은 받는다', async () => {
    fetchItems.mockImplementation(async (id: string) => {
      if (id === 'c') throw new Error('down');
      return [row(item('b1'), 'b')];
    });
    await useBucketStore.getState().pullOthers(['a', 'b', 'c']);
    const { items, cache, othersSync } = useBucketStore.getState();
    expect(fetchItems).not.toHaveBeenCalledWith('a');
    expect(items.map((it) => it.id)).toEqual(['a1']);
    expect(cache.b.map((it) => it.id)).toEqual(['b1']);
    expect(othersSync).toEqual({ status: 'idle', failed: ['c'] });
  });

  it('아직 못 올린 내 수정은 서버 목록이 덮어쓰지 않는다', async () => {
    // 인터넷이 끊겨 올리지 못한다
    updateItemFields.mockRejectedValue(new TypeError('Network request failed'));
    useBucketStore.setState({
      cache: { b: [item('b1', { memo: '내가 고침' })] },
    });
    useOutboxStore
      .getState()
      .queueUpsert('b', ['b1'], undefined, false, ['memo']);
    fetchItems.mockResolvedValue([
      row(item('b1', { memo: '예전 메모', title: '상대가 고침' }), 'b'),
    ]);
    await useBucketStore.getState().pullOthers(['b']);
    expect(useBucketStore.getState().cache.b[0]).toMatchObject({
      memo: '내가 고침',
      title: '상대가 고침',
    });
  });

  it('받는 사이에 그 공간을 열었으면 화면 목록을 건드리지 않는다', async () => {
    useBucketStore.setState({ cache: { b: [item('b-old')] } });
    fetchItems.mockImplementation(async () => {
      useBucketStore.getState().showSpace('b');
      return [row(item('b-late'), 'b')];
    });
    await useBucketStore.getState().pullOthers(['b']);
    expect(useBucketStore.getState().items.map((it) => it.id)).toEqual([
      'b-old',
    ]);
  });
});
