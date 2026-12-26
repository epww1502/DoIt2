import { usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState, Linking } from 'react-native';

import { POLICY_DATE } from '@/components/sync/PolicyNotice';
import {
  checkRequiredUpdate,
  checkStoreUpdate,
  openStore,
} from '@/lib/appVersion';
import { openedForSomething } from '@/lib/christmas';
import { showAlert, useDialogStore } from '@/lib/dialog';
import { trackStep } from '@/lib/steps';
import { useBucketStoreHydrated } from '@/store/useBucketStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useSpaceStore } from '@/store/useSpaceStore';

/** 방침·크리스마스 안내가 먼저 뜰 수 있게 조금 기다린다 (기념일 축하 화면보다는 먼저) */
const SETTLE_MS = 2000;

/** 이 버전은 이미 알렸다는 표시 (버전마다 한 번) */
export const storeUpdateKey = (version: string) => `store-update:${version}`;

/**
 * 화면 없이, 스토어에 새 버전이 나왔으면 앱을 열 때 한 번 권한다 (루트 레이아웃에 한 번).
 * 막지는 않는다: '나중에'를 누르면 그 버전은 다시 묻지 않는다. 꼭 해야 하는 업데이트는 VersionGate가 따로 막는다.
 * 첫 화면에 그냥 들어왔을 때만, 다른 안내가 떠 있지 않을 때만 띄운다.
 */
export function StoreUpdateNotice() {
  const hydrated = useBucketStoreHydrated();
  const settled = useSpaceStore((s) => s.status !== 'loading');
  const pathname = usePathname();
  const path = useRef(pathname);
  useEffect(() => {
    path.current = pathname;
  }, [pathname]);
  const taken = useRef(false);

  useEffect(() => {
    const link = Linking.addEventListener('url', () => {
      taken.current = true;
    });
    return () => link.remove();
  }, []);

  useEffect(() => {
    if (!hydrated || !settled) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;

    const mayShow = () => {
      const { welcomed, spaceTipPending, policyNoticeSeen } =
        useSettingsStore.getState();
      const { status } = useSpaceStore.getState();
      return (
        !cancelled &&
        !taken.current &&
        path.current === '/' &&
        AppState.currentState === 'active' &&
        useSettingsStore.persist.hasHydrated() &&
        welcomed &&
        !spaceTipPending &&
        (status === 'unconfigured' || policyNoticeSeen === POLICY_DATE) &&
        // 다른 안내가 떠 있으면 이번에는 넘긴다
        useDialogStore.getState().queue.length === 0
      );
    };

    const open = async (coldStart: boolean) => {
      if (!mayShow()) return;
      if (
        coldStart &&
        openedForSomething(
          (await Linking.getInitialURL().catch(() => null)) ?? null
        )
      ) {
        return;
      }
      // 꼭 해야 하는 업데이트면 그 화면이 덮는다
      if (await checkRequiredUpdate()) return;
      const update = await checkStoreUpdate();
      if (!update || !mayShow()) return;
      const key = storeUpdateKey(update.latestVersion);
      const { homeCardsHidden, hideHomeCard } = useSettingsStore.getState();
      if (homeCardsHidden.includes(key)) return;

      hideHomeCard(key);
      trackStep('store_update_notice', 'shown');
      showAlert(
        '새 버전이 나왔어요',
        `스토어에서 ${update.latestVersion} 버전으로 업데이트하면\n새 기능을 쓸 수 있어요.`,
        [
          {
            text: '업데이트',
            onPress: () => {
              trackStep('store_update_notice', 'open');
              void openStore(update.storeUrl);
            },
          },
          {
            text: '나중에',
            style: 'cancel',
            onPress: () => trackStep('store_update_notice', 'later'),
          },
        ]
      );
    };

    timer = setTimeout(() => void open(true), SETTLE_MS);
    let away = false;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        away = true;
        clearTimeout(timer);
      } else if (state === 'active' && away) {
        away = false;
        taken.current = false;
        clearTimeout(timer);
        timer = setTimeout(() => void open(false), SETTLE_MS);
      }
    });
    return () => {
      cancelled = true;
      clearTimeout(timer);
      sub.remove();
    };
  }, [hydrated, settled]);

  return null;
}
