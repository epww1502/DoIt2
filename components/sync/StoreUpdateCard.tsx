import { useFocusEffect } from 'expo-router';
import { Download } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { AppState, Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/atoms';
import {
  checkStoreUpdate,
  openStore,
  type StoreUpdate,
} from '@/lib/appVersion';
import {
  installInAppUpdate,
  isInAppUpdateReady,
  onInAppUpdateReady,
  startInAppUpdate,
} from '@/lib/inAppUpdate';
import { trackStep } from '@/lib/steps';

/**
 * 설정 맨 위: 스토어에 새 버전이 있을 때만 보이는 업데이트 카드.
 * 홈의 띠(StoreUpdateNotice)를 닫은 사람도 여기서 업데이트할 수 있게, 닫기 없이 업데이트할 때까지 둔다.
 * 안드로이드에서 앱 안에서 다 받아 두었으면 '다시 시작'으로 바뀐다.
 */
export function StoreUpdateCard() {
  const [update, setUpdate] = useState<StoreUpdate | null>(null);
  const [ready, setReady] = useState(false);

  // 설정을 열 때와 앱으로 돌아올 때 확인한다
  useFocusEffect(
    useCallback(() => {
      let left = false;
      const check = () => {
        void checkStoreUpdate().then((found) => {
          if (!left) setUpdate(found);
        });
        void isInAppUpdateReady().then((found) => {
          if (!left) setReady(found);
        });
      };
      check();
      const sub = AppState.addEventListener('change', (state) => {
        if (state === 'active') check();
      });
      const stop = onInAppUpdateReady(() => setReady(true));
      return () => {
        left = true;
        sub.remove();
        stop();
      };
    }, [])
  );

  if (!update && !ready) return null;

  const press = () => {
    if (ready) {
      trackStep('store_update_notice', 'settings_install');
      void installInAppUpdate();
      return;
    }
    trackStep('store_update_notice', 'settings_open');
    void startInAppUpdate().then((started) => {
      if (!started && update) void openStore(update.storeUrl);
    });
  };
  const action = ready ? '다시 시작' : '업데이트';

  return (
    <View className="flex-row items-center gap-3 rounded-2xl px-4 py-3 bg-accent">
      <Icon as={Download} size={22} className="text-primary" />
      <View className="flex-1 gap-0.5">
        <Text weight="600" size={14}>
          {ready ? '새 버전을 다 받았어요' : '새로운 업데이트가 있어요'}
        </Text>
        <Text size={12} className="text-muted-foreground">
          {ready
            ? '다시 시작하면 바로 쓸 수 있어요'
            : '업데이트하고 새 기능을 써 보세요'}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        hitSlop={6}
        onPress={press}
        className="h-9 items-center justify-center rounded-full bg-primary px-3.5 active:opacity-70"
      >
        <Text weight="600" size={13} className="text-primary-foreground">
          {action}
        </Text>
      </Pressable>
    </View>
  );
}
