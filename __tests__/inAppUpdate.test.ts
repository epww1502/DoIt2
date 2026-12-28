import { Platform } from 'react-native';

import {
  installInAppUpdate,
  isInAppUpdateReady,
  onInAppUpdateReady,
  startInAppUpdate,
} from '@/lib/inAppUpdate';

let mockNative: Record<string, jest.Mock> | null = null;
jest.mock('expo', () => ({ requireOptionalNativeModule: () => mockNative }));

const as = (os: 'android' | 'ios') => jest.replaceProperty(Platform, 'OS', os);
afterEach(() => jest.restoreAllMocks());

describe('앱 안 업데이트', () => {
  it('모듈이 없거나 아이폰이면 아무것도 하지 않는다 (스토어를 열게 된다)', async () => {
    as('android');
    mockNative = null;
    expect(await startInAppUpdate()).toBe(false);
    expect(await isInAppUpdateReady()).toBe(false);
    expect(await installInAppUpdate()).toBe(false);
    expect(() => onInAppUpdateReady(() => {})()).not.toThrow();
    as('ios');
    mockNative = { startUpdate: jest.fn(async () => true) };
    expect(await startInAppUpdate()).toBe(false);
    expect(mockNative.startUpdate).not.toHaveBeenCalled();
  });

  it('쓰는 동안 받게 하고, 다 받아도 저절로 다시 켜지지 않게 부른다', async () => {
    as('android');
    mockNative = { startUpdate: jest.fn(async () => true) };
    expect(await startInAppUpdate()).toBe(true);
    expect(mockNative.startUpdate).toHaveBeenCalledWith(0, false);
  });

  it('플레이 스토어로 깔지 않아 오류가 나면 스토어를 열게 한다', async () => {
    as('android');
    const fail = jest.fn(async () => {
      throw new Error('ERR_CHECK_FOR_UPDATE');
    });
    mockNative = { startUpdate: fail, checkForUpdate: fail };
    expect(await startInAppUpdate()).toBe(false);
    expect(await isInAppUpdateReady()).toBe(false);
  });
});
