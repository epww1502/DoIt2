import {
  askLocalMove,
  backupLocal,
  enterSpace,
} from '@/components/space/spaceFlow';
import type { Anniversary } from '@/lib/anniversary/types';
import type { BucketItem } from '@/lib/bucket/types';
import { useDialogStore } from '@/lib/dialog';
import { useAnniversaryStore } from '@/store/useAnniversaryStore';
import { LOCAL_KEY, useBucketStore } from '@/store/useBucketStore';
import { type Space, useSpaceStore } from '@/store/useSpaceStore';

const mockPinned = jest.fn();
const mockUpsert = jest.fn();

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
jest.mock('@/lib/supabase/client', () => ({
  isSupabaseConfigured: false,
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({ eq: () => ({ limit: () => mockPinned() }) }),
      }),
      upsert: (rows: unknown, options: unknown) => mockUpsert(rows, options),
    }),
  },
}));

const ann = (id: string, pinned = false): Anniversary => ({
  id,
  kind: 'couple',
  title: id,
  date: '2026-01-01',
  rules: [],
  remind: [],
  pinned,
  createdAt: '',
});
const item = { id: 'i', title: '케이크', done: null } as BucketItem;
const linked = {
  ...item,
  anniversary: { id: 'us', date: '2027-01-01', label: '1주년', added: true },
} as BucketItem;

const moveItems = jest.fn(async () => {});
const local = () => useAnniversaryStore.getState().bySpace[LOCAL_KEY];
const dialog = () => useDialogStore.getState().queue.at(-1)!;
const buttons = () => dialog().buttons.map((b) => b.text);
const press = (text: string) =>
  dialog()
    .buttons.find((b) => b.text === text)!
    .onPress?.();

beforeEach(() => {
  jest.clearAllMocks();
  mockPinned.mockResolvedValue({ data: [], error: null });
  mockUpsert.mockResolvedValue({ error: null });
  moveItems.mockResolvedValue(undefined);
  useDialogStore.setState({ queue: [] });
  useAnniversaryStore.setState({ bySpace: { [LOCAL_KEY]: [ann('us', true)] } });
  useBucketStore.setState({
    spaceId: null,
    items: [linked],
    cache: {},
    moveLocalTo: moveItems,
    switchSpace: jest.fn(async () => {}),
  });
});

describe('옮길 때 기념일도 옮길지 물어보기', () => {
  it('둘 다 있으면 셋 중에 고르게 하고, 이어 둔 것이 있으면 풀린다고 알린다', () => {
    void enterSpace('s', '우리 둘');
    expect(buttons()).toEqual([
      '그대로 두기',
      '버킷리스트만 옮기기',
      '모두 옮기기',
    ]);
    expect(dialog().message).toContain('버킷리스트 1개와 기념일 1개');
    expect(dialog().message).toContain('연결은 풀려요');
  });

  it('모두 옮기면 둘 다, 버킷리스트만 고르면 기념일은 남는다', async () => {
    let done = enterSpace('s', '우리 둘');
    press('버킷리스트만 옮기기');
    await done;
    expect(moveItems).toHaveBeenCalledWith('s');
    expect(mockUpsert).not.toHaveBeenCalled();
    expect(local()).toHaveLength(1);

    done = enterSpace('s', '우리 둘');
    press('모두 옮기기');
    await done;
    expect(mockUpsert).toHaveBeenCalledTimes(1);
    expect(local()).toEqual([]);
    expect(useAnniversaryStore.getState().bySpace.s).toEqual([ann('us', true)]);
  });

  it('그대로 두면 아무것도 옮기지 않는다', async () => {
    const done = enterSpace('s', '우리 둘');
    press('그대로 두기');
    await done;
    expect(moveItems).not.toHaveBeenCalled();
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it('기념일만 있어도 물어보고, 아무것도 없으면 묻지 않는다', async () => {
    useBucketStore.setState({ items: [] });
    const done = enterSpace('s', '우리 둘');
    expect(buttons()).toEqual(['그대로 두기', '옮기기']);
    press('옮기기');
    await done;
    expect(moveItems).not.toHaveBeenCalled();
    expect(local()).toEqual([]);

    useDialogStore.setState({ queue: [] });
    const nothing = await askLocalMove({
      title: '',
      message: String,
      verb: '',
      cancel: '',
    });
    expect(nothing).toBeNull();
    expect(useDialogStore.getState().queue).toEqual([]);
  });
});

describe('기념일을 공간으로 옮기기', () => {
  it('그 공간에 맨 위에 둔 기념일이 있으면 옮긴 것은 내려서 올린다', async () => {
    mockPinned.mockResolvedValue({ data: [{ id: 'x' }], error: null });
    await useAnniversaryStore.getState().moveLocalTo('s');
    expect(mockUpsert.mock.calls[0][0]).toMatchObject([
      { id: 'us', space_id: 's', pinned: false },
    ]);
  });

  it('올리지 못하면 기념일도 버킷리스트도 그대로 남는다', async () => {
    mockUpsert.mockResolvedValue({ error: { message: 'boom', code: '42501' } });
    useSpaceStore.setState({
      spaces: [{ id: 's', name: 's', is_personal: true } as Space],
    });
    await expect(
      backupLocal({ items: true, anniversaries: true })
    ).rejects.toThrow("'나만 보기'에 그대로 남아 있어요");
    expect(moveItems).not.toHaveBeenCalled();
    expect(local()).toHaveLength(1);
  });

  it('버킷리스트만 실패하면 기념일은 옮겼다고 알린다', async () => {
    moveItems.mockRejectedValueOnce(new Error('사진을 올리지 못했어요.'));
    await expect(
      backupLocal({ items: true, anniversaries: true })
    ).rejects.toThrow('기념일은 옮겼고, 버킷리스트는');
  });
});
