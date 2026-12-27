import React, { act } from 'react';
import { AppState, Linking } from 'react-native';
import TestRenderer from 'react-test-renderer';

import { BottomNotice } from '@/components/sync/BottomNotice';
import { POLICY_DATE } from '@/components/sync/PolicyNotice';
import { StoreUpdateNotice } from '@/components/sync/StoreUpdateNotice';
import { checkRequiredUpdate, openStore } from '@/lib/appVersion';
import { showAlert, useDialogStore } from '@/lib/dialog';
import {
  installInAppUpdate,
  isInAppUpdateReady,
  onInAppUpdateReady,
  startInAppUpdate,
} from '@/lib/inAppUpdate';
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
let mockPending = false;
jest.mock('expo-updates', () => ({
  runtimeVersion: '0.3.0',
  useUpdates: () => ({ isUpdatePending: mockPending }),
}));
jest.mock('@/components/sync/BottomNotice', () => ({
  BottomNotice: () => null,
}));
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
// 기본은 앱 안에서 받을 수 없는 폰 (아이폰, 스토어로 깔지 않은 앱)
jest.mock('@/lib/inAppUpdate', () => ({
  startInAppUpdate: jest.fn(async () => false),
  isInAppUpdateReady: jest.fn(async () => false),
  installInAppUpdate: jest.fn(async () => true),
  onInAppUpdateReady: jest.fn(() => () => {}),
}));
jest.mock('@/store/useBucketStore', () => ({
  useBucketStoreHydrated: () => true,
  useBucketStore: { getState: () => ({ items: [] }) },
}));
jest.mock('@/store/useSpaceStore', () => {
  const { create } = jest.requireActual('zustand');
  return { useSpaceStore: create(() => ({ status: 'ready' })) };
});

const store = 'https://example.com/store';
let tree: TestRenderer.ReactTestRenderer | null = null;
/** 띠가 떠 있는지 */
const band = () => tree?.root.findAllByType(BottomNotice)[0] ?? null;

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

const update = () => act(async () => band()?.props.onAction());
const close = () => act(() => band()?.props.onClose());

beforeEach(async () => {
  jest.mocked(trackStep).mockClear();
  jest.mocked(openStore).mockClear();
  jest.mocked(installInAppUpdate).mockClear();
  jest.useFakeTimers();
  await useSettingsStore.persist.rehydrate();
  mockPath = '/';
  mockPending = false;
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

describe('스토어 새 버전 띠', () => {
  it("'업데이트'를 누르면 스토어를 열고 띠를 치운다. 안 받았으면 다음에 켤 때 다시 뜬다", async () => {
    await openApp();
    expect(band()).not.toBeNull();
    await update();
    expect(openStore).toHaveBeenCalledWith(store);
    expect(band()).toBeNull();
    act(() => tree?.unmount());
    await openApp();
    expect(band()).not.toBeNull();
  });

  it('닫으면 그 버전은 다시 안 뜨고, 다음 버전이 나오면 다시 뜬다', async () => {
    await openApp();
    close();
    expect(openStore).not.toHaveBeenCalled();
    expect(band()).toBeNull();
    act(() => tree?.unmount());
    await openApp();
    expect(band()).toBeNull();
    act(() => tree?.unmount());
    mockRow = { latest_version: '0.3.2', store_url: store };
    await openApp();
    expect(band()).not.toBeNull();
  });

  it('값이 비었거나, 이미 그 버전이거나, 서버에 칸이 없으면 안 뜬다', async () => {
    for (const row of [
      { latest_version: null, store_url: store },
      { latest_version: '0.3.0', store_url: store },
      null,
    ]) {
      mockRow = row;
      await openApp();
      expect(band()).toBeNull();
      act(() => tree?.unmount());
    }
  });

  it('꼭 해야 하는 업데이트, 링크로 연 것, 다른 화면, 남은 방침 안내, 받아 둔 OTA가 있으면 안 뜬다', async () => {
    const none = async () => {
      await openApp();
      expect(band()).toBeNull();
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
    mockPending = true;
    await none();
    mockPending = false;
    useSettingsStore.setState({ policyNoticeSeen: null });
    await none();
    // 조건이 맞으면 뜬다 (위가 다른 까닭으로 안 뜬 것이 아닌지)
    useSettingsStore.setState({ policyNoticeSeen: POLICY_DATE });
    await openApp();
    expect(band()).not.toBeNull();
  });

  it('다른 안내가 떠 있으면 이번에는 넘기고, 다음에 열 때 뜬다', async () => {
    await openApp(() => showAlert('다른 안내'));
    expect(band()).toBeNull();
    act(() => tree?.unmount());
    useDialogStore.setState({ queue: [] });
    await openApp();
    expect(band()).not.toBeNull();
  });

  it('안드로이드: 앱 안에서 받으면 스토어를 열지 않고, 다 받으면 다시 시작 띠가 뜬다', async () => {
    jest.mocked(startInAppUpdate).mockResolvedValueOnce(true);
    let downloaded = () => {};
    jest.mocked(onInAppUpdateReady).mockImplementationOnce((listener) => {
      downloaded = listener;
      return () => {};
    });
    await openApp();
    await update();
    expect(openStore).not.toHaveBeenCalled();
    expect(band()).toBeNull();
    act(() => downloaded());
    expect(band()?.props.action).toBe('다시 시작');
    expect(installInAppUpdate).not.toHaveBeenCalled();
    await update();
    expect(installInAppUpdate).toHaveBeenCalledTimes(1);
  });

  it('받아 두고 껐다 켜면 업데이트 대신 다시 시작 띠가 뜨고, 닫으면 이번에는 안 뜬다', async () => {
    jest.mocked(isInAppUpdateReady).mockResolvedValueOnce(true);
    await openApp();
    expect(band()?.props.action).toBe('다시 시작');
    close();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(3000);
    });
    expect(band()).toBeNull();
    expect(installInAppUpdate).not.toHaveBeenCalled();
  });
});
