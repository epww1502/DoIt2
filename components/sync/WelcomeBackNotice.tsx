import { usePathname } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { AppState, Pressable, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';

import { Icon, Text } from '@/components/atoms';
import { useTabBarHeight } from '@/components/TabBar';
import { SOFT_SHADOW } from '@/constants/shadow';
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
  const bottom = useTabBarHeight();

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

  const visible = show && pathname === '/';
  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(() => setShow(false), SHOW_MS);
    return () => clearTimeout(timer);
  }, [visible]);

  if (!visible) return null;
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
          onPress={() => setShow(false)}
          className="flex-row items-center gap-3 rounded-2xl border border-border p-4 bg-accent"
          style={SOFT_SHADOW}
        >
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
        </Pressable>
      </Animated.View>
    </View>
  );
}
