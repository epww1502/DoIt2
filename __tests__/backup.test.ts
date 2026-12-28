import { backupLocal, uploadLocal } from '@/components/space/spaceFlow';
import type { BucketItem } from '@/lib/bucket/types';
import { pingServer } from '@/lib/connection';
import { LOCAL_KEY, useBucketStore } from '@/store/useBucketStore';
import { type Space, useSpaceStore } from '@/store/useSpaceStore';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

// 서버 연결은 만들지 않는다 (백업 동작이 무엇을 부르는지만 본다)
jest.mock('@/lib/supabase/client', () => ({
  isSupabaseConfigured: false,
  supabase: {},
}));

jest.mock('@/lib/connection', () => ({
  ...jest.requireActual('@/lib/connection'),
  pingServer: jest.fn(async () => true),
}));

const space = (id: string, personal: boolean) =>
  ({ id, name: id, is_personal: personal }) as Space;

const ITEMS = { items: true, anniversaries: false };

/** 서버를 부르는 동작을 가짜로 바꾸고, 무엇을 불렀는지 돌려준다 */
function fake(spaces: Space[]) {
  const createSpace = jest.fn(async () => space('new', true));
  const moveLocalTo = jest.fn(async () => {});
  const switchSpace = jest.fn(async () => {});
  useSpaceStore.setState({ spaces, createSpace });
  useBucketStore.setState({ moveLocalTo, switchSpace });
  return { createSpace, moveLocalTo, switchSpace };
}

describe("'나만 보기' 백업", () => {
  it('개인 공간이 없으면 하나 만들어 거기로 옮기고, 그 공간으로 넘어간다', async () => {
    const calls = fake([space('shared', false)]);
    await backupLocal(ITEMS);
    expect(calls.createSpace).toHaveBeenCalledTimes(1);
    expect(calls.moveLocalTo).toHaveBeenCalledWith('new');
    expect(calls.switchSpace).toHaveBeenCalledWith('new');
  });

  it('개인 공간이 이미 있으면 새로 만들지 않고 그 공간에 올린다 (다시 눌러도 공간이 늘지 않는다)', async () => {
    const calls = fake([space('shared', false), space('mine', true)]);
    await backupLocal(ITEMS);
    expect(calls.createSpace).not.toHaveBeenCalled();
    expect(calls.moveLocalTo).toHaveBeenCalledWith('mine');
  });

  it('올리다 실패하면 공간을 바꾸지 않는다 (나만 보기에 그대로 남는다)', async () => {
    const calls = fake([space('mine', true)]);
    calls.moveLocalTo.mockRejectedValueOnce(new Error('offline'));
    await expect(backupLocal(ITEMS)).rejects.toThrow('그대로 남아 있어요');
    expect(calls.switchSpace).not.toHaveBeenCalled();
  });
});

describe("'나만 보기' 저절로 올리기", () => {
  const item = (id: string) => ({ id }) as BucketItem;
  const local = () => {
    const { spaceId, items, cache } = useBucketStore.getState();
    return (spaceId === null ? items : (cache[LOCAL_KEY] ?? [])).map(
      (it) => it.id
    );
  };
  /** 폰에 담아 둔 것에서 하나(또는 전부)를 뺀다. bad는 못 올린다 */
  function setup(spaces: Space[], ids: string[], bad?: string) {
    const calls = fake(spaces);
    const refreshSpaces = jest.fn(async () => {});
    useSpaceStore.setState({ refreshSpaces });
    useBucketStore.setState({ spaceId: null, items: ids.map(item), cache: {} });
    const moveLocalTo = jest.fn(async (_to: string, onlyId?: string) => {
      const going = local().filter((id) => !onlyId || id === onlyId);
      if (bad && going.includes(bad)) throw new Error('사진');
      useBucketStore.setState({
        items: useBucketStore
          .getState()
          .items.filter((it) => !going.includes(it.id)),
      });
    });
    useBucketStore.setState({ moveLocalTo });
    return { ...calls, moveLocalTo, refreshSpaces };
  }

  it('목록을 다시 받은 뒤 있던 개인 공간에 올리고 그 공간을 보여준다', async () => {
    const calls = setup([], ['a', 'b']);
    // 폰은 몰랐지만 서버에는 개인 공간이 이미 있다
    calls.refreshSpaces.mockImplementation(async () => {
      useSpaceStore.setState({ spaces: [space('mine', true)] });
    });
    await uploadLocal();
    expect(calls.createSpace).not.toHaveBeenCalled();
    expect(local()).toEqual([]);
    expect(calls.switchSpace).toHaveBeenCalledWith('mine');
  });

  it('못 올리는 것 하나가 나머지를 막지 않고, 그것만 폰에 남는다', async () => {
    setup([space('mine', true)], ['a', 'bad', 'b'], 'bad');
    await uploadLocal();
    expect(local()).toEqual(['bad']);
  });

  it('인터넷이 끊겼으면 아무것도 빼지 않고 화면도 그대로 둔다', async () => {
    const calls = setup([space('mine', true)], ['a', 'bad'], 'bad');
    (pingServer as jest.Mock).mockResolvedValueOnce(false);
    await expect(uploadLocal()).rejects.toThrow();
    expect(local()).toEqual(['a', 'bad']);
    expect(calls.switchSpace).not.toHaveBeenCalled();
  });

  it('동시에 두 번 불러도 한 번만 올린다', async () => {
    const calls = setup([space('mine', true)], ['a']);
    await Promise.all([uploadLocal(), uploadLocal()]);
    expect(calls.moveLocalTo).toHaveBeenCalledTimes(1);
  });

  it('담은 것이 없으면 공간을 만들지 않는다', async () => {
    const calls = setup([], []);
    await uploadLocal();
    expect(calls.createSpace).not.toHaveBeenCalled();
  });
});
