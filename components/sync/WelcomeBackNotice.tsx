import { usePathname } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { AppState, Pressable, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';

import { Icon, Text } from '@/components/atoms';
import { useTabBarHeight } from '@/components/TabBar';
import { SOFT_SHADOW } from '@/constants/shadow';
import { useAnnounceBottomNotice } from '@/hooks/useBottomNotice';
import { useDialogStore } from '@/lib/dialog';
import { cameBack } from '@/lib/welcomeBack';
import { useBucketStore, useBucketStoreHydrated } from '@/store/useBucketStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useSpaceStore } from '@/store/useSpaceStore';

const SHOW_MS = 7000;

/** 오랜만에 앱을 열면 홈 아래에 한 번: 버킷리스트가 그대로 있다고 알려 준다 (루트 레이아웃에 한 번) */
export function WelcomeBackNotice() {
  const hydrated = useBucketStoreHydrated();
  const userId = useSpaceStore((s) => (s.status === 'ready' ? s.userId : null));
  const [show, setShow] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    if (!hydrated || !userId) return;
    const opened = () => {
      const { lastOpened, setLastOpened } = useSettingsStore.getState();
      const { items, cache } = useBucketStore.getState();
      const kept =
        items.length > 0 || Object.values(cache).some((l) => l.length > 0);
      if (kept && cameBack(lastOpened, userId)) setShow(true);
      setLastOpened({ at: new Date().toISOString(), userId });
    };
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && useSettingsStore.persist.hasHydrated()) {
        opened();
      }
    });
    let stop: (() => void) | undefined;
    if (useSettingsStore.persist.hasHydrated()) opened();
    else stop = useSettingsStore.persist.onFinishHydration(opened);
    return () => {
      sub.remove();
      stop?.();
    };
  }, [hydrated, userId]);

  // 방침 안내 같은 팝업이 떠 있으면 그것을 닫은 뒤에
  const dialog = useDialogStore((s) => s.queue.length > 0);
  if (!show || dialog || pathname !== '/') return null;
  return <WelcomeBackCard onClose={() => setShow(false)} />;
}

function WelcomeBackCard({ onClose }: { onClose: () => void }) {
  const bottom = useTabBarHeight();
  useAnnounceBottomNotice(1.5);
  useEffect(() => {
    const timer = setTimeout(onClose, SHOW_MS);
    return () => clearTimeout(timer);
    // 뜬 때부터 한 번만 센다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <View
      pointerEvents="box-none"
      className="absolute inset-x-4"
      style={{ bottom }}
    >
      <Animated.View
        entering={FadeInDown.duration(220)}
        exiting={FadeOutDown.duration(150)}
      >
        <Pressable
          accessibilityRole="alert"
          accessibilityHint="누르면 닫혀요"
          onPress={onClose}
          className="overflow-hidden rounded-2xl border border-border bg-background"
          style={SOFT_SHADOW}
        >
          {/* accent는 비치는 색이라 바탕을 한 겹 깔아 뒤의 글자를 가린다 */}
          <View className="flex-row items-center gap-3 p-4 bg-accent">
            <View className="h-10 w-10 items-center justify-center rounded-full bg-card">
              <Icon as={Check} size={20} className="text-primary" />
            </View>
            <View className="flex-1 gap-0.5">
              <Text weight="700" size={15}>
                다시 와서 반가워요
              </Text>
              <Text variant="muted" size={13}>
                버킷리스트를 그대로 남겨 뒀어요
              </Text>
            </View>
          </View>
        </Pressable>
      </Animated.View>
    </View>
  );
}
