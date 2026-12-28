import { router } from 'expo-router';

import { openFromNotification } from '@/components/sync/PushSync';
import { useBucketStore } from '@/store/useBucketStore';
import { spacesSettled, useSpaceStore } from '@/store/useSpaceStore';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn() },
}));
jest.mock('@/lib/push', () => ({}));
jest.mock('@/store/useSettingsStore', () => ({ useSettingsStore: jest.fn() }));
jest.mock('@/store/useSpaceStore', () => {
  const { create } = jest.requireActual('zustand');
  return {
    useSpaceStore: create(() => ({ status: 'ready', spaces: [] })),
    spacesSettled: jest.fn(async () => {}),
  };
});
jest.mock('@/store/useBucketStore', () => {
  const { create } = jest.requireActual('zustand');
  return { LOCAL_KEY: 'local', useBucketStore: create(() => ({})) };
});

/** 끝나지 않는 서버 요청: 이것을 기다리면 화면이 열리지 않는다 */
const never = () => new Promise<void>(() => {});
const switchSpace = jest.fn(never);
const pull = jest.fn(never);
const showSpace = jest.fn();
const item = { pathname: '/item/[id]', params: { id: 'i1' } };

function setup(
  status: string,
  spaces: string[],
  bucket: { spaceId: string | null; cache?: object; items?: object[] }
) {
  jest.clearAllMocks();
  useSpaceStore.setState({
    status,
    spaces: spaces.map((id) => ({ id })),
  } as never);
  useBucketStore.setState({
    cache: {},
    items: [],
    switchSpace,
    pull,
    showSpace,
    ...bucket,
  } as never);
}

describe('알림을 눌러 열기', () => {
  it('꺼진 앱을 켰을 때 보던 공간이면 로그인을 기다리지 않고 연다', async () => {
    setup('loading', [], { spaceId: 'a', items: [{ id: 'i1' }] });
    await openFromNotification({ spaceId: 'a', itemId: 'i1' });
    expect(router.push).toHaveBeenCalledWith(item);
    expect(spacesSettled).not.toHaveBeenCalled();
    expect(pull).not.toHaveBeenCalled();
  });

  it('날짜를 묻는 알림이면 되는 날 고르는 창까지 열게 한다', async () => {
    setup('ready', ['a'], { spaceId: 'a', items: [{ id: 'i1' }] });
    await openFromNotification({ spaceId: 'a', itemId: 'i1', pickDates: true });
    expect(router.push).toHaveBeenCalledWith({
      ...item,
      params: { id: 'i1', pick: '1' },
    });
  });

  it('꺼진 앱을 켰을 때 다른 공간이면 저장해 둔 목록으로 바꾸고 연다 (로그인 전에는 서버에 묻지 않는다)', async () => {
    setup('loading', [], { spaceId: 'a', cache: { b: [] } });
    await openFromNotification({ spaceId: 'b', itemId: 'i1' });
    expect(showSpace).toHaveBeenCalledWith('b');
    expect(switchSpace).not.toHaveBeenCalled();
    expect(router.push).toHaveBeenCalledWith(item);
  });

  it('인터넷이 안 되면 저장해 둔 목록으로 연다', async () => {
    setup('error', [], { spaceId: 'a', cache: { b: [] } });
    await openFromNotification({ spaceId: 'b', itemId: 'i1' });
    expect(showSpace).toHaveBeenCalledWith('b');
    expect(router.push).toHaveBeenCalledWith(item);
  });

  it('켜 둔 앱에서 다른 공간이면 목록을 다 받기 전에 연다', async () => {
    setup('ready', ['a', 'b'], { spaceId: 'a', cache: { b: [] } });
    await openFromNotification({ spaceId: 'b', itemId: 'i1' });
    expect(switchSpace).toHaveBeenCalledWith('b');
    expect(router.push).toHaveBeenCalledWith(item);
  });

  it('방금 담겨 폰에 없는 항목이면 열면서 새로 받는다', async () => {
    setup('ready', ['a'], { spaceId: 'a' });
    await openFromNotification({ spaceId: 'a', itemId: 'i1' });
    expect(pull).toHaveBeenCalled();
    expect(router.push).toHaveBeenCalledWith(item);
  });

  it('나간 공간으로는 바꾸지 않고, 처음 보는 공간은 목록을 받아 확인한다', async () => {
    setup('ready', ['a'], { spaceId: 'a', cache: { b: [] } });
    await openFromNotification({ spaceId: 'b', itemId: 'i1' });
    expect(switchSpace).not.toHaveBeenCalled();
    setup('loading', [], { spaceId: 'a' });
    jest.mocked(spacesSettled).mockImplementationOnce(async () => {
      useSpaceStore.setState({
        status: 'ready',
        spaces: [{ id: 'c' }],
      } as never);
    });
    await openFromNotification({ spaceId: 'c', itemId: 'i1' });
    expect(switchSpace).toHaveBeenCalledWith('c');
  });

  it('나만 보기 항목의 알림은 나만 보기로 바꾸고 연다', async () => {
    setup('ready', ['a'], { spaceId: 'a' });
    await openFromNotification({ spaceId: null, itemId: 'i1' });
    expect(switchSpace).toHaveBeenCalledWith(null);
    expect(router.push).toHaveBeenCalledWith(item);
  });

  it("'나만 보기' 기념일 알림이면 나만 보기로 바꾸고 모아보기를 연다", async () => {
    setup('ready', ['a'], { spaceId: 'a' });
    await openFromNotification({
      spaceId: null,
      itemId: null,
      kind: 'anniversary',
    });
    expect(switchSpace).toHaveBeenCalledWith(null);
    expect(router.push).toHaveBeenCalledWith('/anniversary');
  });
});
