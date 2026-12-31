/**
 * 폰 안 알림 예약을 지금 목록과 설정에 맞춰 다시 거는 일.
 * 앱이 켜져 있을 때(ReminderSync)와 화면 없이 깨어났을 때(backgroundReminders) 같이 쓴다.
 */
import '@/lib/date';

import {
  applyReminders,
  ensureReminderPermission,
  planReminders,
} from '@/lib/reminders';
import { reminderSources } from '@/lib/reminderSources';
import { isSupabaseConfigured, supabase } from '@/lib/supabase/client';
import { useAnniversaryStore } from '@/store/useAnniversaryStore';
import { LOCAL_KEY, useBucketStore } from '@/store/useBucketStore';
import { useLocalInboxStore } from '@/store/useLocalInboxStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useSpaceStore } from '@/store/useSpaceStore';

type Saved = {
  persist: {
    hasHydrated: () => boolean;
    onFinishHydration: (fn: () => void) => () => void;
  };
};

function hydrated({ persist }: Saved) {
  if (persist.hasHydrated()) return Promise.resolve();
  return new Promise<void>((resolve) => {
    const off = persist.onFinishHydration(() => {
      off();
      resolve();
    });
  });
}

/** 폰에 저장해 둔 것을 다 읽을 때까지. 읽기 전에 걸면 빈 목록으로 알고 걸려 있던 알림을 지운다 */
async function savedReady() {
  await Promise.all(
    [
      useBucketStore,
      useAnniversaryStore,
      useSettingsStore,
      useLocalInboxStore,
    ].map(hydrated)
  );
}

async function replan(background: boolean) {
  await savedReady();
  // 화면 없이는 권한이 없다고 나와도 예약을 지우지 않는다 (앱을 열 때 정리한다)
  if (background && !(await ensureReminderPermission(false))) return;
  const { spaceId, items, cache } = useBucketStore.getState();
  const { spaces, status } = useSpaceStore.getState();
  const { knownSpaces, weekendReminder, weekendAnswered, specialDays } =
    useSettingsStore.getState();
  const ready = status === 'ready';
  const plan = planReminders(
    reminderSources({
      localKey: LOCAL_KEY,
      spaceId,
      items,
      cache,
      anniversaries: useAnniversaryStore.getState().bySpace,
      // 화면 없이 깨어나면 공간 목록을 받지 않는다. 마지막으로 앱을 열었을 때의 것을 쓴다
      spaces: ready ? spaces : knownSpaces,
      complete: ready || background,
    }),
    { weekend: weekendReminder, weekendAnswered, specialDays }
  );
  const placed = await applyReminders(plan);
  // 권한이 없으면 알림센터 기록도 그대로 둔다
  if (placed) useLocalInboxStore.getState().replaceUpcoming(placed);
}

/** 두 번이 겹쳐서 서로의 예약을 지우지 않게 차례로 한다 */
let last: Promise<void> = Promise.resolve();

function enqueue(background: boolean) {
  const run = last.then(() => replan(background));
  last = run.catch(() => {});
  return run;
}

/** 예약을 다시 건다 (알림 권한을 막 받았을 때도 부른다) */
export function syncReminders() {
  enqueue(false).catch((e) => console.warn('[reminders] sync failed', e));
}

/**
 * 화면 없이 깨어났을 때: 상대가 넣거나 바꾼 기념일을 받고 예약을 다시 건다.
 * 인터넷이 안 되거나 로그인이 없으면 폰에 있는 것으로만 다시 건다.
 */
export async function refreshInBackground() {
  await savedReady();
  if (isSupabaseConfigured) {
    try {
      // 로그인 없이 받으면 빈 목록이 와서 받아 둔 기념일이 지워진다.
      // 여기서 새로 로그인하지도 않는다 (새 익명 계정이 생긴다)
      const { data } = await supabase.auth.getSession();
      if (data.session) await useAnniversaryStore.getState().load();
    } catch (e) {
      console.warn('[reminders] background load failed', e);
    }
  }
  await enqueue(true);
}
