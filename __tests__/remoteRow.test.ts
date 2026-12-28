import type { BucketItem } from '@/lib/bucket/types';
import * as remote from '@/lib/supabase/bucketRemote';
import type { BucketItemRow } from '@/lib/supabase/database.types';
import { useBucketStore } from '@/store/useBucketStore';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
jest.mock('@/lib/supabase/client', () => ({
  isSupabaseConfigured: false,
  supabase: {},
}));
jest.mock('@/lib/supabase/bucketRemote', () => ({
  ...jest.requireActual('@/lib/supabase/bucketRemote'),
  fetchItems: jest.fn(),
}));

const fetchItems = remote.fetchItems as jest.Mock;
const todos = [
  { id: 't1', text: '강릉역 도착', done: false },
  { id: 't2', text: '길감자 먹기', done: false },
];
const trip: BucketItem = {
  id: '00000000-0000-4000-8000-000000000001',
  kind: 'place',
  title: '여행',
  category: 'trip',
  setting: 'outdoor',
  location: '',
  memo: '메모',
  createdAt: '2026-12-27T00:00:00.000Z',
  done: null,
  photos: [],
  todos,
};
/** 기록을 남긴 뒤 실시간으로 오는 행 (모든 칸이 있을 때) */
const row = {
  id: trip.id,
  space_id: 'space-1',
  kind: 'place',
  title: '여행',
  category: 'trip',
  setting: 'outdoor',
  location: '',
  place: null,
  memo: '메모',
  photos: null,
  todos,
  links: null,
  done: { date: '2026-12-25', rating: 5, review: '', photoPath: null },
  goal: null,
  repeat: null,
  started: null,
  anniversary: null,
  created_at: trip.createdAt,
  created_by: null,
  updated_at: trip.createdAt,
} as unknown as BucketItemRow;

const without = (key: keyof BucketItemRow) => {
  const copy = { ...row };
  delete copy[key];
  return copy;
};

beforeEach(() => {
  jest.clearAllMocks();
  fetchItems.mockResolvedValue([]);
  useBucketStore.setState({ spaceId: 'space-1', items: [trip], cache: {} });
});

describe('실시간으로 받은 항목', () => {
  it('서버가 안 바뀐 큰 칸(할 것)을 빼고 보내면 폰의 할 것을 그대로 둔다', () => {
    useBucketStore.getState().applyRemoteRow(without('todos'));
    const [item] = useBucketStore.getState().items;
    expect(item.done?.date).toBe('2026-12-25');
    expect(item.todos).toEqual(todos);
  });

  it('할 것을 정말 비웠으면(null) 비운다', () => {
    useBucketStore.getState().applyRemoteRow({ ...row, todos: null });
    expect(useBucketStore.getState().items[0].todos).toEqual([]);
  });

  it('폰에 없던 항목인데 칸이 빠졌으면 빈 채로 넣지 않고 새로 받는다', async () => {
    useBucketStore.setState({ items: [] });
    useBucketStore.getState().applyRemoteRow(without('todos'));
    expect(useBucketStore.getState().items).toEqual([]);
    // 새로 받기 전에 못 올린 변경부터 올려서 조금 뒤에 부른다
    await new Promise((r) => setTimeout(r, 0));
    expect(fetchItems).toHaveBeenCalledWith('space-1');
  });
});
