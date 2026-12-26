import React, { act } from 'react';
import { AppState, Linking } from 'react-native';
import TestRenderer from 'react-test-renderer';

import { POLICY_DATE } from '@/components/sync/PolicyNotice';
import { StoreUpdateNotice } from '@/components/sync/StoreUpdateNotice';
import { checkRequiredUpdate, openStore } from '@/lib/appVersion';
import { showAlert, useDialogStore } from '@/lib/dialog';
import { trackStep } from '@/lib/steps';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useSpaceStore } from '@/store/useSpaceStore';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual(
    '@react-native-async-storage/async-storage/jest/async-storage-mock'
  )
);
let mockPath = '/';
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  usePathname: () => mockPath,
}));
jest.mock('@/lib/steps', () => ({ trackStep: jest.fn() }));

/** 서버 app_versions 표의 한 줄. null이면 새 칸이 아직 없는 서버처럼 오류를 준다 */
let mockRow: { latest_version: string | null; store_url: string } | null;
jest.mock('expo-updates', () => ({ runtimeVersion: '0.3.0' }));
jest.mock('@/lib/supabase/client', () => ({
  isSupabaseConfigured: true,
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () =>
            mockRow
              ? { data: mockRow, error: null }
              : { data: null, error: { message: 'column does not exist' } },
        }),
      }),
    }),
  },
}));
jest.mock('@/lib/appVersion', () => ({
  ...jest.requireActual('@/lib/appVersion'),
  checkRequiredUpdate: jest.fn(async () => null),
  openStore: jest.fn(async () => {}),
}));
jest.mock('@/store/useBucketStore', () => ({
  useBucketStoreHydrated: () => true,
  useBucketStore: { getState: () => ({ items: [] }) },
}));
jest.mock('@/store/useSpaceStore', () => {
  const { create } = jest.requireActual('zustand');
  return { useSpaceStore: create(() => ({ status: 'ready' })) };
});

const title = '새 버전이 나왔어요';
const store = 'https://example.com/store';
const shown = () => useDialogStore.getState().queue.map((d) => d.title);
let tree: TestRenderer.ReactTestRenderer | null = null;

/** 앱을 켜고 알림이 뜰 만큼 기다린다 */
async function openApp(before?: () => void) {
  await act(async () => {
    tree = TestRenderer.create(<StoreUpdateNotice />);
  });
  before?.();
  await act(async () => {
    await jest.advanceTimersByTimeAsync(3000);
  });
}

function press(text: string) {
  const [dialog] = useDialogStore.getState().queue;
  useDialogStore.getState().shift();
  void dialog.buttons.find((b) => b.text === text)?.onPress?.();
}

beforeEach(async () => {
  jest.mocked(trackStep).mockClear();
  jest.mocked(openStore).mockClear();
  jest.useFakeTimers();
  await useSettingsStore.persist.rehydrate();
  mockPath = '/';
  mockRow = { latest_version: '0.3.1', store_url: store };
  AppState.currentState = 'active';
  jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(null);
  useDialogStore.setState({ queue: [] });
  useSpaceStore.setState({ status: 'ready' });
  useSettingsStore.setState({
    welcomed: true,
    homeCardsHidden: [],
    spaceTipPending: false,
    policyNoticeSeen: POLICY_DATE,
  });
});
afterEach(() => {
  act(() => tree?.unmount());
  jest.useRealTimers();
});

describe('스토어 새 버전 알림', () => {
  it("'업데이트'를 누르면 스토어를 열고, 같은 버전은 다시 알리지 않는다", async () => {
    await openApp();
    expect(shown()).toEqual([title]);
    press('업데이트');
    expect(openStore).toHaveBeenCalledWith(store);
    act(() => tree?.unmount());
    await openApp();
    expect(shown()).toEqual([]);
  });

  it("'나중에'를 눌러도 다음 버전이 나오면 다시 알린다", async () => {
    await openApp();
    press('나중에');
    expect(openStore).not.toHaveBeenCalled();
    act(() => tree?.unmount());
    mockRow = { latest_version: '0.3.2', store_url: store };
    await openApp();
    expect(shown()).toEqual([title]);
  });

  it('값이 비었거나, 이미 그 버전이거나, 서버에 칸이 없으면 안 뜬다', async () => {
    for (const row of [
      { latest_version: null, store_url: store },
      { latest_version: '0.3.0', store_url: store },
      null,
    ]) {
      mockRow = row;
      await openApp();
      expect(shown()).toEqual([]);
      act(() => tree?.unmount());
    }
  });

  it('꼭 해야 하는 업데이트, 링크로 연 것, 다른 화면, 남은 방침 안내에서는 안 뜬다', async () => {
    const none = async () => {
      await openApp();
      expect(shown()).toEqual([]);
      act(() => tree?.unmount());
    };
    jest
      .mocked(checkRequiredUpdate)
      .mockResolvedValueOnce({ minVersion: '9', storeUrl: '', message: null });
    await none();
    jest
      .mocked(Linking.getInitialURL)
      .mockResolvedValueOnce('doit2://?from=widget');
    await none();
    mockPath = '/settings';
    await none();
    mockPath = '/';
    useSettingsStore.setState({ policyNoticeSeen: null });
    await none();
    // 조건이 맞으면 뜬다 (위가 다른 까닭으로 안 뜬 것이 아닌지)
    useSettingsStore.setState({ policyNoticeSeen: POLICY_DATE });
    await openApp();
    expect(shown()).toEqual([title]);
  });

  it('다른 안내가 떠 있으면 겹치지 않고, 다음에 열 때 뜬다', async () => {
    await openApp(() => showAlert('다른 안내'));
    expect(shown()).toEqual(['다른 안내']);
    act(() => tree?.unmount());
    useDialogStore.setState({ queue: [] });
    await openApp();
    expect(shown()).toEqual([title]);
  });
});
