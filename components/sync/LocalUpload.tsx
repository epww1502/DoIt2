import { usePathname } from 'expo-router';
import { useEffect } from 'react';

import { POLICY_DATE } from '@/components/sync/PolicyNotice';
import { uploadLocal } from '@/components/space/spaceFlow';
import { useConnectionStore } from '@/lib/connection';
import { useAnniversaryStore } from '@/store/useAnniversaryStore';
import {
  LOCAL_KEY,
  useBucketStore,
  useBucketStoreHydrated,
} from '@/store/useBucketStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useSpaceStore } from '@/store/useSpaceStore';

/**
 * 화면 없이, '나만 보기'에 담은 것과 기념일을 개인 공간(서버)으로 저절로 옮긴다 (루트 레이아웃에 한 번).
 * - 고치는 화면에 있을 때 목록이 바뀌지 않게 첫 화면에서만 한다
 * - 방침이 바뀐 것을 알린 뒤에 한다
 * - 실패하면 폰에 그대로 두고, 다음에 첫 화면으로 오거나 다시 연결됐을 때 또 한다
 */
export function LocalUpload() {
  const hydrated = useBucketStoreHydrated();
  const home = usePathname() === '/';
  const online = useConnectionStore((s) => s.online);
  const ready = useSpaceStore((s) => s.status === 'ready');
  const userId = useSpaceStore((s) => s.userId);
  const allowed = useSettingsStore(
    (s) =>
      s.welcomed &&
      s.policyNoticeSeen === POLICY_DATE &&
      // 저장해 둔 계정이 아닌 임시 계정으로 들어와 있으면 거기 올리지 않는다
      (!s.accountCode || s.accountCode.userId === userId)
  );
  const items = useBucketStore((s) =>
    s.spaceId === null ? s.items.length : (s.cache[LOCAL_KEY]?.length ?? 0)
  );
  const anniversaries = useAnniversaryStore(
    (s) => s.bySpace[LOCAL_KEY]?.length ?? 0
  );
  const waiting = items + anniversaries > 0;

  useEffect(() => {
    if (!hydrated || !home || !online || !ready || !userId) return;
    if (!allowed || !waiting) return;
    uploadLocal().catch((e) => console.warn('[local] upload failed', e));
  }, [hydrated, home, online, ready, userId, allowed, waiting]);

  return null;
}
