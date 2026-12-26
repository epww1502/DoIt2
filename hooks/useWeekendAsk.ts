import { useEffect, useState } from 'react';

import { canAskReminderPermission } from '@/lib/reminders';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useSpaceStore } from '@/store/useSpaceStore';

/**
 * 주말 추천 알림을 받을지 물어볼 사람인지.
 * 공간에 들어가 있으면 PushSync가 권한을 묻는다. 혼자 쓰는 사람은 물을 기회가 없어서,
 * 주말 추천이 켜져 있어도 알림이 오지 않았다.
 */
export function useWeekendAsk() {
  const weekend = useSettingsStore((s) => s.weekendReminder);
  const dismissed = useSettingsStore((s) => s.weekendTipDismissed);
  const alone = useSpaceStore(
    (s) => s.status === 'ready' && s.spaces.length === 0
  );
  const wanted = weekend && !dismissed && alone;
  const [canAsk, setCanAsk] = useState(false);

  useEffect(() => {
    if (!wanted) return;
    let cancelled = false;
    canAskReminderPermission()
      .then((can) => {
        if (!cancelled) setCanAsk(can);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [wanted]);

  return wanted && canAsk;
}
