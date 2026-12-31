import React, { act } from 'react';
import { AppState, Linking } from 'react-native';
import TestRenderer from 'react-test-renderer';

import { POLICY_DATE } from '@/components/sync/PolicyNotice';
import { SeasonNotice } from '@/components/sync/SeasonNotice';
import { checkRequiredUpdate } from '@/lib/appVersion';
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
jest.mock('@/lib/appVersion', () => ({
  checkRequiredUpdate: jest.fn(async () => null),
}));
jest.mock('@/store/useBucketStore', () => ({
  useBucketStoreHydrated: () => true,
  useBucketStore: { getState: () => ({ items: [] }) },
}));
jest.mock('@/store/useSpaceStore', () => {
  const { create } = jest.requireActual('zustand');
  return { useSpaceStore: create(() => ({ status: 'ready' })) };
});

const title = '이번 크리스마스, 뭐 할지 정했어요?';
const shown = () => useDialogStore.getState().queue.map((d) => d.title);
let tree: TestRenderer.ReactTestRenderer | null = null;

/** 앱을 켜고 안내가 뜰 만큼 기다린다 */
async function openApp(before?: () => void) {
  await act(async () => {
    tree = TestRenderer.create(<SeasonNotice />);
  });
  before?.();
  await act(async () => {
    await jest.advanceTimersByTimeAsync(3000);
  });
}

beforeEach(async () => {
  jest.mocked(trackStep).mockClear();
  jest.useFakeTimers({ now: new Date('2026-12-21T09:00:00+09:00') });
  await useSettingsStore.persist.rehydrate();
  mockPath = '/';
  AppState.currentState = 'active';
  jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(null);
  jest.mocked(checkRequiredUpdate).mockResolvedValue(null);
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

describe('앱을 열 때 뜨는 크리스마스 안내', () => {
  it('첫 화면에 그냥 들어오면 뜨고, 닫은 뒤에는 다시 열어도 안 뜬다', async () => {
    await openApp();
    expect(shown()).toEqual([title]);
    const [dialog] = useDialogStore.getState().queue;
    useDialogStore.getState().shift();
    void dialog.buttons.find((b) => b.style === 'cancel')?.onPress?.();
    expect(jest.mocked(trackStep).mock.calls).toEqual([
      ['season_notice', 'shown'],
      ['season_notice', 'close'],
    ]);
    act(() => tree?.unmount());
    await openApp();
    expect(shown()).toEqual([]);
  });

  it('12월 29~31일에는 새해 안내, 1월 1~15일에는 새해 인사가 한 번씩 뜬다', async () => {
    jest.setSystemTime(new Date('2026-12-28T20:00:00+09:00'));
    await openApp();
    expect(shown()).toEqual([]);
    act(() => tree?.unmount());

    jest.setSystemTime(new Date('2026-12-30T09:00:00+09:00'));
    await openApp();
    expect(shown()).toEqual(['새해 첫날, 뭐 할지 정했어요?']);
    expect(useDialogStore.getState().queue[0].christmas).toBe(false);
    const [dialog] = useDialogStore.getState().queue;
    useDialogStore.getState().shift();
    void dialog.buttons.find((b) => b.style === 'cancel')?.onPress?.();
    expect(useSettingsStore.getState().homeCardsHidden).toEqual([
      'newyear-notice:2026',
    ]);
    act(() => tree?.unmount());

    jest.setSystemTime(new Date('2027-01-01T09:00:00+09:00'));
    await openApp();
    expect(shown()).toEqual(['새해 복 많이 받으세요~']);
    const [greeting] = useDialogStore.getState().queue;
    expect(greeting.pouch).toBe(true);
    useDialogStore.getState().shift();
    void greeting.buttons[0].onPress?.();
    expect(useSettingsStore.getState().homeCardsHidden).toContain(
      'greeting-notice:2027'
    );
    act(() => tree?.unmount());

    // 한 번 닫았으면 다음 날엔 안 뜬다
    jest.setSystemTime(new Date('2027-01-02T09:00:00+09:00'));
    await openApp();
    expect(shown()).toEqual([]);
    act(() => tree?.unmount());

    jest.setSystemTime(new Date('2027-01-16T09:00:00+09:00'));
    useSettingsStore.setState({ homeCardsHidden: [] });
    await openApp();
    expect(shown()).toEqual([]);
  });

  it('20일에는 안 뜬다', async () => {
    jest.setSystemTime(new Date('2026-12-20T20:00:00+09:00'));
    await openApp();
    expect(shown()).toEqual([]);
  });

  it('다른 안내가 먼저 떴으면 닫혔어도 이번에는 넘긴다', async () => {
    await openApp(() => {
      showAlert('다른 안내');
      useDialogStore.getState().shift();
    });
    expect(shown()).toEqual([]);
  });

  it('시작 화면, 링크로 연 것, 꼭 업데이트할 앱, 남은 방침 안내에서는 안 뜬다', async () => {
    const none = async () => {
      await openApp();
      expect(shown()).toEqual([]);
      act(() => tree?.unmount());
    };
    mockPath = '/welcome';
    await none();
    mockPath = '/';
    jest
      .mocked(Linking.getInitialURL)
      .mockResolvedValueOnce('doit2://?from=widget');
    await none();
    jest
      .mocked(checkRequiredUpdate)
      .mockResolvedValueOnce({ minVersion: '9', storeUrl: '', message: null });
    await none();
    useSettingsStore.setState({ spaceTipPending: true });
    await none();
    useSettingsStore.setState({
      spaceTipPending: false,
      policyNoticeSeen: null,
    });
    await none();
    useSettingsStore.setState({
      policyNoticeSeen: POLICY_DATE,
      welcomed: false,
    });
    await none();
    // 조건이 모두 맞으면 뜬다 (위가 다른 까닭으로 안 뜬 것이 아닌지)
    useSettingsStore.setState({ welcomed: true });
    await openApp();
    expect(shown()).toEqual([title]);
  });
});
