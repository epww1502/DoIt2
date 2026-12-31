import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { registerBackgroundReminders } from '@/lib/backgroundReminders';
import { syncReminders } from '@/lib/reminderSync';
import { useAnniversaryStore } from '@/store/useAnniversaryStore';
import { useBucketStore } from '@/store/useBucketStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useSpaceStore } from '@/store/useSpaceStore';

/** 항목을 연달아 바꿀 때 매번 다시 걸지 않게 잠깐 기다린다 */
const DEBOUNCE_MS = 1500;

/**
 * 화면 없이 폰 안 알림(목표 날짜·주말 추천·기념일·특별한 날)을 맞추는 컴포넌트 (루트 레이아웃에 한 번).
 * 항목·설정이 바뀌거나 앱으로 돌아오면 예약을 다시 건다.
 */
export function ReminderSync() {
  const items = useBucketStore((s) => s.items);
  const cache = useBucketStore((s) => s.cache);
  const spaces = useSpaceStore((s) => s.spaces);
  const status = useSpaceStore((s) => s.status);
  const anniversaries = useAnniversaryStore((s) => s.bySpace);
  const weekend = useSettingsStore((s) => s.weekendReminder);
  const weekendAnswered = useSettingsStore((s) => s.weekendAnswered);
  const specialDays = useSettingsStore((s) => s.specialDays);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(syncReminders, DEBOUNCE_MS);

    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') syncReminders();
    });
    return () => {
      sub.remove();
      if (timer.current) clearTimeout(timer.current);
    };
  }, [
    items,
    cache,
    spaces,
    anniversaries,
    weekend,
    weekendAnswered,
    specialDays,
  ]);

  // 화면 없이 깨어났을 때 쓸 공간 이름을 적어 둔 뒤에 맡긴다
  useEffect(() => {
    if (status !== 'ready') return;
    useSettingsStore.getState().setKnownSpaces(
      spaces.map(({ id, name, emoji, memberCount }) => ({
        id,
        name,
        emoji,
        memberCount,
      }))
    );
    void registerBackgroundReminders();
  }, [status, spaces]);

  return null;
}
