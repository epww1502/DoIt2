import React, { act } from 'react';
import TestRenderer from 'react-test-renderer';

import { StoreUpdateCard } from '@/components/sync/StoreUpdateCard';
import { checkStoreUpdate, openStore } from '@/lib/appVersion';
import {
  installInAppUpdate,
  isInAppUpdateReady,
  startInAppUpdate,
} from '@/lib/inAppUpdate';

jest.mock('expo-router', () => ({
  useFocusEffect: (run: () => void) =>
    jest.requireActual('react').useEffect(run, [run]),
}));
jest.mock('@/components/atoms', () => ({
  Icon: () => null,
  Text: ({ children }: { children: string }) => children,
}));
jest.mock('@/lib/steps', () => ({ trackStep: jest.fn() }));
jest.mock('@/lib/appVersion', () => ({
  checkStoreUpdate: jest.fn(async () => null),
  openStore: jest.fn(async () => {}),
}));
jest.mock('@/lib/inAppUpdate', () => ({
  startInAppUpdate: jest.fn(async () => false),
  isInAppUpdateReady: jest.fn(async () => false),
  installInAppUpdate: jest.fn(async () => true),
  onInAppUpdateReady: jest.fn(() => () => {}),
}));

const found = { latestVersion: '0.3.2', storeUrl: 'https://example.com/store' };

async function open() {
  let tree!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    tree = TestRenderer.create(<StoreUpdateCard />);
  });
  return tree;
}
const press = (tree: TestRenderer.ReactTestRenderer) =>
  act(async () =>
    tree.root
      .findAll((n) => n.props.accessibilityRole === 'button')[0]
      .props.onPress()
  );

beforeEach(() => jest.clearAllMocks());

it('새 버전이 없으면 안 보인다', async () => {
  expect((await open()).toJSON()).toBeNull();
});

it('새 버전이 있으면 보이고, 버전 숫자는 적지 않는다. 앱 안에서 못 받으면 스토어를 연다', async () => {
  jest.mocked(checkStoreUpdate).mockResolvedValueOnce(found);
  const tree = await open();
  const shown = JSON.stringify(tree.toJSON());
  expect(shown).toContain('새로운 업데이트가 있어요');
  expect(shown).not.toContain('0.3.2');
  await press(tree);
  expect(openStore).toHaveBeenCalledWith(found.storeUrl);
});

it('앱 안에서 받기 시작했으면 스토어를 열지 않는다', async () => {
  jest.mocked(checkStoreUpdate).mockResolvedValueOnce(found);
  jest.mocked(startInAppUpdate).mockResolvedValueOnce(true);
  await press(await open());
  expect(openStore).not.toHaveBeenCalled();
});

it("다 받아 두었으면 '다시 시작'으로 설치한다", async () => {
  jest.mocked(isInAppUpdateReady).mockResolvedValueOnce(true);
  const tree = await open();
  expect(JSON.stringify(tree.toJSON())).toContain('다시 시작');
  await press(tree);
  expect(installInAppUpdate).toHaveBeenCalled();
});
