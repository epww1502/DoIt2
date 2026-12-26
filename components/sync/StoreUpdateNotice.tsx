import { usePathname } from 'expo-router';
import * as Updates from 'expo-updates';
import { Download } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';

import { useTabBarHeight } from '@/components/TabBar';
import { BottomNotice } from '@/components/sync/BottomNotice';
import { POLICY_DATE } from '@/components/sync/PolicyNotice';
import {
  checkRequiredUpdate,
  checkStoreUpdate,
  openStore,
  type StoreUpdate,
} from '@/lib/appVersion';
import { openedForSomething } from '@/lib/christmas';
import { useDialogStore } from '@/lib/dialog';
import { trackStep } from '@/lib/steps';
import { useBucketStoreHydrated } from '@/store/useBucketStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useSpaceStore } from '@/store/useSpaceStore';

/** 방침·계절 안내가 먼저 뜰 수 있게 조금 기다린다 */
const SETTLE_MS = 2000;

/** 홈의 + 버튼(60)을 가리지 않게 그 위에 띄운다: 버튼 아래 여백 12 + 버튼 60 + 사이 12 */
const ABOVE_FAB = 84;

/** 이 버전은 닫았다는 표시 (버전마다 한 번) */
export const storeUpdateKey = (version: string) => `store-update:${version}`;

/**
 * 스토어에 새 버전이 나왔으면 홈 화면 아래에 '업데이트' 띠를 띄운다 (루트 레이아웃에 한 번).
 * 막지는 않는다: 닫으면 그 버전은 다시 알리지 않는다. 꼭 해야 하는 업데이트는 VersionGate가 따로 막는다.
 * '업데이트'를 누르고 받지 않았으면 다음에 앱을 켤 때 다시 보인다.
 * 첫 화면에 그냥 들어왔을 때만, 다른 안내가 떠 있지 않을 때만 띄운다.
 */
export function StoreUpdateNotice() {
  const [update, setUpdate] = useState<StoreUpdate | null>(null);
  /** '업데이트'를 눌렀으면 앱을 껐다 켤 때까지 다시 띄우지 않는다 */
  const handled = useRef(false);
  const { isUpdatePending } = Updates.useUpdates();
  const tabBarHeight = useTabBarHeight();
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
        !handled.current &&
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
      const found = await checkStoreUpdate();
      if (!found || !mayShow()) return;
      const { homeCardsHidden } = useSettingsStore.getState();
      if (homeCardsHidden.includes(storeUpdateKey(found.latestVersion))) return;

      trackStep('store_update_notice', 'shown');
      setUpdate(found);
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

  // OTA를 받아 둔 띠(UpdateReadyBanner)가 먼저다
  if (!update || isUpdatePending || pathname !== '/') return null;

  return (
    <BottomNotice
      icon={Download}
      text="새 버전이 나왔어요"
      action="업데이트"
      onAction={() => {
        trackStep('store_update_notice', 'open');
        handled.current = true;
        setUpdate(null);
        void openStore(update.storeUrl);
      }}
      onClose={() => {
        trackStep('store_update_notice', 'later');
        useSettingsStore
          .getState()
          .hideHomeCard(storeUpdateKey(update.latestVersion));
        setUpdate(null);
      }}
      bottom={tabBarHeight + ABOVE_FAB}
    />
  );
}
