import { router, usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState, Linking } from 'react-native';

import { POLICY_DATE } from '@/components/sync/PolicyNotice';
import { checkRequiredUpdate } from '@/lib/appVersion';
import { seasonPicks } from '@/lib/bucket/templates';
import {
  openedForSomething,
  seasonNoticeDue,
  seasonNoticeKey,
} from '@/lib/christmas';
import { showAlert, useDialogStore } from '@/lib/dialog';
import { trackStep } from '@/lib/steps';
import { useBucketStore, useBucketStoreHydrated } from '@/store/useBucketStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useSpaceStore } from '@/store/useSpaceStore';

/** 다른 안내, 공유·바로가기로 열린 화면이 먼저 자리를 잡게 기다리는 시간 */
const SETTLE_MS = 1500;

/**
 * 화면 없이, 계절 추천(크리스마스, 새해)이 있다는 것을 앱을 열었을 때 한 번 알린다 (루트 레이아웃에 한 번).
 * 크리스마스는 12월 21~25일, 새해는 12월 29~31일 (SEASON_NOTICES).
 * 1월 1~15일에는 추천 대신 복주머니로 새해 인사를 한다. 닫거나 누르면 이 폰에서는 그해에 다시 뜨지 않는다.
 * 첫 화면에 그냥 들어왔을 때만 띄우고, 다른 안내가 떴거나 시작 화면·링크·공유·위젯·바로가기로
 * 열렸으면 이번에는 넘기고 다음에 열 때 본다.
 */
export function SeasonNotice() {
  const hydrated = useBucketStoreHydrated();
  const settled = useSpaceStore((s) => s.status !== 'loading');
  const pathname = usePathname();
  const path = useRef(pathname);
  useEffect(() => {
    path.current = pathname;
  }, [pathname]);
  /** 이번에 앱을 연 뒤로 다른 안내가 떴거나 주소로 열렸는지 */
  const taken = useRef(false);

  useEffect(() => {
    const offDialog = useDialogStore.subscribe((s) => {
      if (s.queue.length > 0) taken.current = true;
    });
    const link = Linking.addEventListener('url', () => {
      taken.current = true;
    });
    return () => {
      offDialog();
      link.remove();
    };
  }, []);

  useEffect(() => {
    if (!hydrated || !settled) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;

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
        welcomed &&
        // 홈의 '함께 쓰기' 도움말이 떠 있으면 겹치지 않게
        !spaceTipPending &&
        // 방침 안내가 아직 남았으면 (서버에 연결되면 뜬다) 그것부터
        (status === 'unconfigured' || policyNoticeSeen === POLICY_DATE) &&
        seasonNoticeDue(new Date(), homeCardsHidden) !== null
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
      // 꼭 업데이트해야 하는 앱이면 그 화면이 덮는다
      if (await checkRequiredUpdate()) return;
      const notice = seasonNoticeDue(
        new Date(),
        useSettingsStore.getState().homeCardsHidden
      );
      const saved = useBucketStore.getState().items.map((it) => it.title);
      const ready =
        notice !== null &&
        (notice.collection === null ||
          seasonPicks(saved).some(
            (s) => s.collection.key === notice.collection
          ));
      if (!notice || !ready || !mayShow()) return;

      const close = () =>
        useSettingsStore
          .getState()
          .hideHomeCard(seasonNoticeKey(notice, new Date()));
      if (notice.collection === null) {
        trackStep('season_notice', 'greeting');
        showAlert(
          notice.title,
          notice.body,
          [{ text: '잘 받았어요', style: 'cancel', onPress: close }],
          { pouch: true }
        );
        return;
      }
      trackStep('season_notice', 'shown');
      showAlert(
        notice.title,
        notice.body,
        [
          {
            text: '보러 가기',
            onPress: () => {
              close();
              trackStep('season_notice', 'open');
              router.push({
                pathname: '/item/ai',
                params: { mode: 'suggest', season: '1' },
              });
            },
          },
          {
            text: '닫기',
            style: 'cancel',
            onPress: () => {
              close();
              trackStep('season_notice', 'close');
            },
          },
        ],
        { christmas: notice.christmas }
      );
    };

    timer = setTimeout(() => void open(true), SETTLE_MS);
    // 켜 둔 채로 두었다가 다시 들어온 것도 연 것으로 본다
    let away = false;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        away = true;
        taken.current = useDialogStore.getState().queue.length > 0;
        clearTimeout(timer);
      } else if (state === 'active' && away) {
        away = false;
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
