import { notifySpace } from '@/lib/push';
import * as remote from '@/lib/supabase/bucketRemote';
import { useBucketStore } from '@/store/useBucketStore';
import { useOutboxStore } from '@/store/useOutboxStore';
import { useSpaceStore } from '@/store/useSpaceStore';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
jest.mock('@/lib/supabase/client', () => ({
  isSupabaseConfigured: false,
  supabase: {},
}));
jest.mock('@/lib/push', () => ({ notifySpace: jest.fn() }));
// 서버에 올리는 부분만 가짜로 바꾼다
jest.mock('@/lib/supabase/bucketRemote', () => ({
  ...jest.requireActual('@/lib/supabase/bucketRemote'),
  upsertItems: jest.fn().mockResolvedValue(undefined),
  updateItemFields: jest.fn().mockResolvedValue(undefined),
  upsertReview: jest.fn().mockResolvedValue(undefined),
}));

const input = {
  kind: 'place' as const,
  title: '강릉 바다',
  category: 'trip' as const,
  setting: 'outdoor' as const,
  location: '',
  place: null,
  memo: '',
};
const record = {
  date: '2026-12-27',
  startDate: '2026-12-25',
  rating: 5,
  review: '좋았다',
  photoUri: null,
};
const photos = [{ uri: null, path: 'space-1/a.jpg' }];

beforeEach(() => {
  jest.clearAllMocks();
  useOutboxStore.getState().clear();
});

describe('바로 기록하기', () => {
  it('공간에서는 사진을 내 평가에 넣고, 알림은 기록 알림 하나만 보낸다', async () => {
    useSpaceStore.setState({ userId: 'me' });
    useBucketStore.setState({ spaceId: 'space-1', items: [], cache: {} });
    const id = await useBucketStore.getState().addDone(input, record, photos);
    await useBucketStore.getState().flushPending();

    const { items } = useBucketStore.getState();
    expect(items).toHaveLength(1);
    expect(items[0].id).toBe(id);
    expect(items[0].done).toMatchObject({
      date: '2026-12-27',
      startDate: '2026-12-25',
    });
    expect(items[0].reviews?.[0]).toMatchObject({ rating: 5, photos });
    expect(
      (remote.upsertItems as jest.Mock).mock.calls.at(-1)[0][0].done.date
    ).toBe('2026-12-27');
    const kinds = (notifySpace as jest.Mock).mock.calls.map((c) =>
      JSON.stringify(c)
    );
    expect(kinds).toHaveLength(1);
    expect(kinds[0]).toContain('"done"');
  });

  it("'나만 보기'에서는 사진을 기록에 넣는다", async () => {
    useBucketStore.setState({ spaceId: null, items: [], cache: {} });
    await useBucketStore.getState().addDone(input, record, photos);
    const { items } = useBucketStore.getState();
    expect(items).toHaveLength(1);
    expect(items[0].done?.photos).toEqual(photos);
    expect(notifySpace).not.toHaveBeenCalled();
  });
});
