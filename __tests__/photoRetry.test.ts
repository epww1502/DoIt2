import { canRetryUpload } from '@/lib/connection';
import { notifySpace } from '@/lib/push';
import * as remote from '@/lib/supabase/bucketRemote';
import { useBucketStore } from '@/store/useBucketStore';
import { useOutboxStore } from '@/store/useOutboxStore';
import { useSpaceStore } from '@/store/useSpaceStore';
import { useToastStore } from '@/lib/toast';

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
  uploadPhoto: jest.fn(),
  upsertItems: jest.fn().mockResolvedValue(undefined),
  updateItemFields: jest.fn().mockResolvedValue(undefined),
  upsertReview: jest.fn().mockResolvedValue(undefined),
}));

const uploadPhoto = remote.uploadPhoto as jest.Mock;
const upsertReview = remote.upsertReview as jest.Mock;
const serverDown = {
  name: 'StorageApiError',
  message: 'Internal',
  status: 500,
};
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
  startDate: null,
  rating: 5,
  review: '좋았다',
  photoUri: null,
};
const photo = (name: string) => ({ uri: `file:///${name}.jpg`, path: null });
const flush = () => useBucketStore.getState().flushPending();
const pending = () => Object.values(useOutboxStore.getState().entries);

beforeEach(() => {
  uploadPhoto.mockReset();
  upsertReview.mockClear();
  (notifySpace as jest.Mock).mockClear();
  useOutboxStore.getState().clear();
  useToastStore.setState({ toast: null });
  useSpaceStore.setState({ userId: 'me' });
  useBucketStore.setState({ spaceId: 'space-1', items: [], cache: {} });
});

describe('사진을 못 올렸을 때', () => {
  it('서버가 잠깐 이상하면 사진 없이 보내지 않고, 다음에 다시 올린다', async () => {
    // 첫 장은 올라가고 둘째 장에서 실패
    uploadPhoto.mockImplementation(async (uri: string) => {
      if (uri.includes('b1')) throw serverDown;
      return 'space-1/a1.jpg';
    });
    await useBucketStore
      .getState()
      .addDone(input, record, [photo('a1'), photo('b1')]);
    expect(await flush()).toBe(false);
    expect(upsertReview).not.toHaveBeenCalled();
    expect(notifySpace).not.toHaveBeenCalled();
    expect(pending().map((e) => e.op)).toEqual(['review']);

    uploadPhoto.mockClear();
    uploadPhoto.mockResolvedValue('space-1/b1.jpg');
    expect(await flush()).toBe(true);
    // 이미 올린 첫 장은 다시 올리지 않는다
    expect(uploadPhoto).toHaveBeenCalledTimes(1);
    expect(
      upsertReview.mock.calls[0][3].photos.map((p: { path: string }) => p.path)
    ).toEqual(['space-1/a1.jpg', 'space-1/b1.jpg']);
    expect(notifySpace).toHaveBeenCalledTimes(1);
  });

  it('한 사진이 막혀도 다른 기록은 올라간다', async () => {
    uploadPhoto.mockImplementation(async (uri: string) => {
      if (uri.includes('bad')) throw serverDown;
      return 'space-1/ok.jpg';
    });
    const { addDone } = useBucketStore.getState();
    const bad = await addDone(input, record, [photo('bad')]);
    const ok = await addDone(input, record, [photo('ok')]);
    await flush();
    expect(upsertReview.mock.calls.map((c) => c[0])).toEqual([ok]);
    expect(pending().map((e) => e.itemId)).toEqual([bad]);
  });

  it('다시 해도 안 되는 사진은 알려 주고 나머지를 저장한다', async () => {
    uploadPhoto.mockRejectedValue(new Error('File does not exist'));
    await useBucketStore.getState().addDone(input, record, [photo('gone')]);
    expect(await flush()).toBe(true);
    expect(upsertReview).toHaveBeenCalledTimes(1);
    expect(useToastStore.getState().toast?.text).toContain('사진 1장');
  });

  it('다시 해 볼 실패를 가린다', () => {
    expect(canRetryUpload(serverDown)).toBe(true);
    expect(canRetryUpload({ status: 400, statusCode: '503' })).toBe(true);
    expect(canRetryUpload({ status: 400, statusCode: '413' })).toBe(false);
    expect(canRetryUpload({ status: 400, message: 'jwt expired' })).toBe(true);
    expect(canRetryUpload(new Error('Network request failed'))).toBe(true);
    expect(canRetryUpload(new Error('File does not exist'))).toBe(false);
  });
});
