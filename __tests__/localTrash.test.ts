import { deletePhoto } from '@/lib/bucket/photo';
import type { BucketItem } from '@/lib/bucket/types';
import { useBucketStore } from '@/store/useBucketStore';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
jest.mock('@/lib/supabase/client', () => ({
  isSupabaseConfigured: false,
  supabase: {},
}));
jest.mock('@/lib/bucket/photo', () => ({ deletePhoto: jest.fn() }));

const item = (id: string, createdAt: string) =>
  ({
    id,
    kind: 'place',
    title: id,
    createdAt,
    done: null,
    photos: [{ uri: `file://${id}.jpg`, path: null }],
  }) as unknown as BucketItem;
const a = item('a', '2026-12-03T00:00:00Z');
const b = item('b', '2026-12-02T00:00:00Z');
const store = () => useBucketStore.getState();
const HOUR = 60 * 60 * 1000;

beforeEach(() => {
  jest.clearAllMocks();
  useBucketStore.setState({
    spaceId: null,
    items: [a, b],
    cache: {},
    localTrash: [],
  });
});

describe("'나만 보기' 휴지통", () => {
  it('지우면 사진을 남긴 채 휴지통으로 가고, 되살리면 원래 자리로 온다', () => {
    store().removeItems(['a']);
    expect(store().items).toEqual([b]);
    expect(store().localTrash.map((t) => t.item.id)).toEqual(['a']);
    expect(deletePhoto).not.toHaveBeenCalled();

    expect(store().restoreLocal('a')).toBe(true);
    expect(store().items).toEqual([a, b]);
    expect(store().localTrash).toEqual([]);
  });

  it('48시간이 지나면 사진까지 지우고, 되살릴 수 없다', () => {
    useBucketStore.setState({
      localTrash: [
        { item: a, deletedAt: new Date(Date.now() - 49 * HOUR).toISOString() },
        { item: b, deletedAt: new Date(Date.now() - 47 * HOUR).toISOString() },
      ],
    });
    expect(store().restoreLocal('a')).toBe(false);
    expect(store().localTrash.map((t) => t.item.id)).toEqual(['b']);
    expect(deletePhoto).toHaveBeenCalledTimes(1);
    expect(deletePhoto).toHaveBeenCalledWith('file://a.jpg');
  });

  it('영영 지우면 그것의 사진만 지운다', () => {
    store().removeItems(['a', 'b']);
    store().removeLocalForever(['b']);
    expect(deletePhoto).toHaveBeenCalledTimes(1);
    expect(deletePhoto).toHaveBeenCalledWith('file://b.jpg');
    expect(store().localTrash.map((t) => t.item.id)).toEqual(['a']);
  });

  it('공간을 보는 중에 되살려도 나만 보기 목록으로 간다', () => {
    store().removeItems(['a']);
    useBucketStore.setState({
      spaceId: 's',
      items: [],
      cache: { local: [b] },
    });
    store().restoreLocal('a');
    expect(store().items).toEqual([]);
    expect(store().cache.local).toEqual([a, b]);
  });
});
