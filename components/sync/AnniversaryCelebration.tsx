import { router, usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState, Linking } from 'react-native';

import { POLICY_DATE } from '@/components/sync/PolicyNotice';
import { useAnniversaries } from '@/hooks/useAnniversaries';
import { checkRequiredUpdate } from '@/lib/appVersion';
import { celebrateKey, pickCelebration } from '@/lib/anniversary/celebrate';
import { openedForSomething } from '@/lib/christmas';
import { todayKey } from '@/lib/date';
import { useDialogStore } from '@/lib/dialog';
import { useAnniversaryStore } from '@/store/useAnniversaryStore';
import { LOCAL_KEY, useBucketStoreHydrated } from '@/store/useBucketStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useSpaceStore } from '@/store/useSpaceStore';

/** 다른 안내(방침·크리스마스)가 먼저 뜰 수 있게, 그보다 조금 더 기다린다 */
const SETTLE_MS = 2500;

/**
 * 화면 없이, 큰 기념일 날(100일 단위, N주년, 생일) 처음 앱을 열면 축하 화면을 한 번 띄운다 (루트 레이아웃에 한 번).
 * 하루에 한 기념일만. 다른 안내 팝업이 떠 있으면 그것이 닫힌 뒤에 띄우고,
 * 시작 화면·링크·공유·위젯·바로가기로 열렸으면 이번에는 넘기고 다음에 열 때 본다.
 */
export function AnniversaryCelebration() {
  const hydrated = useBucketStoreHydrated();
  const settled = useSpaceStore((s) => s.status !== 'loading');
  const placed = useAnniversaries();
  const latest = useRef(placed);
  useEffect(() => {
    latest.current = placed;
  }, [placed]);
  const pathname = usePathname();
  const path = useRef(pathname);
  useEffect(() => {
    path.current = pathname;
  }, [pathname]);
  /** 이번에 앱을 연 뒤로 주소(링크·공유)로 열렸는지 */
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
    let offDialog: (() => void) | undefined;
    let cancelled = false;

    const candidate = () => pickCelebration(latest.current, todayKey());

    const mayShow = () => {
      const { welcomed, spaceTipPending, homeCardsHidden, policyNoticeSeen } =
        useSettingsStore.getState();
      const { status } = useSpaceStore.getState();
      return (
        !cancelled &&
        !taken.current &&
        path.current === '/' &&
        AppState.currentState === 'active' &&
        useSettingsStore.persist.hasHydrated() &&
        useAnniversaryStore.persist.hasHydrated() &&
        welcomed &&
        !spaceTipPending &&
        (status === 'unconfigured' || policyNoticeSeen === POLICY_DATE) &&
        !homeCardsHidden.includes(celebrateKey(todayKey())) &&
        candidate() !== null
      );
    };

    /** 다른 팝업이 떠 있으면 다 닫힌 뒤에 다시 */
    const afterDialogs = (then: () => void) => {
      if (useDialogStore.getState().queue.length === 0) return then();
      offDialog?.();
      offDialog = useDialogStore.subscribe((s) => {
        if (s.queue.length > 0) return;
        offDialog?.();
        offDialog = undefined;
        clearTimeout(timer);
        timer = setTimeout(then, 600);
      });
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
      if (await checkRequiredUpdate()) return;
      afterDialogs(() => {
        const pick = candidate();
        if (!pick || !mayShow()) return;
        useSettingsStore.getState().hideHomeCard(celebrateKey(todayKey()));
        router.push({
          pathname: '/anniversary/celebrate',
          params: { id: pick.item.id, space: pick.spaceId ?? LOCAL_KEY },
        });
      });
    };

    timer = setTimeout(() => void open(true), SETTLE_MS);
    // 켜 둔 채로 두었다가 (날이 바뀐 뒤) 다시 들어온 것도 연 것으로 본다
    let away = false;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        away = true;
        clearTimeout(timer);
        offDialog?.();
        offDialog = undefined;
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
      offDialog?.();
      sub.remove();
    };
  }, [hydrated, settled]);

  return null;
}
