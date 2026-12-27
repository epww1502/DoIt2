/**
 * 안드로이드 앱 안 업데이트 (Google Play In-App Updates).
 * 스토어로 나가지 않고 앱을 쓰는 동안 새 버전을 받고, 다 받으면 '다시 시작'으로 설치한다.
 * 플레이 스토어로 깐 앱에서만 된다. 모듈이 없는 빌드(0.3.0, 아이폰, 웹)에서는 늘 false라 스토어를 열면 된다.
 */
import { requireOptionalNativeModule } from 'expo';
import type { UpdateInfo } from 'expo-in-app-updates';
import { Platform } from 'react-native';

/** 쓰는 동안 뒤에서 받는 방식 (Play Core의 AppUpdateType.FLEXIBLE) */
const FLEXIBLE = 0;

type InAppUpdatesModule = {
  checkForUpdate: () => Promise<UpdateInfo>;
  startUpdate: (type: number, autoComplete: boolean) => Promise<boolean>;
  completeUpdate: () => Promise<boolean>;
  addListener: (
    event: 'updateDownloaded',
    listener: () => void
  ) => { remove: () => void };
};

// 패키지를 바로 가져오면 모듈이 없는 빌드에서 앱이 죽으므로 있을 때만 쓴다
const native = () =>
  Platform.OS === 'android'
    ? requireOptionalNativeModule<InAppUpdatesModule>('ExpoInAppUpdates')
    : null;

/** 받기를 묻는 구글 창을 띄운다. 띄우지 못했으면 false (그때는 스토어를 연다) */
export async function startInAppUpdate(): Promise<boolean> {
  try {
    // 다 받자마자 앱이 꺼지지 않게 autoComplete를 끈다
    return (await native()?.startUpdate(FLEXIBLE, false)) ?? false;
  } catch {
    return false;
  }
}

/** 다 받아 두고 설치만 남았는지 (받는 중에 앱을 껐다 켠 경우) */
export async function isInAppUpdateReady(): Promise<boolean> {
  try {
    return (await native()?.checkForUpdate())?.readyToInstall ?? false;
  } catch {
    return false;
  }
}

/** 받아 둔 새 버전을 설치한다. 앱이 다시 켜지므로 잘 되면 돌아오지 않는다 */
export async function installInAppUpdate(): Promise<boolean> {
  try {
    return (await native()?.completeUpdate()) ?? false;
  } catch {
    return false;
  }
}

/** 다 받으면 알려 준다. 그만 듣는 함수를 돌려준다 */
export function onInAppUpdateReady(listener: () => void): () => void {
  const sub = native()?.addListener('updateDownloaded', listener);
  return () => sub?.remove();
}
