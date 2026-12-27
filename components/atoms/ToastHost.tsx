import { Check } from 'lucide-react-native';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  FadeInDown,
  FadeOutDown,
  ZoomIn,
} from 'react-native-reanimated';

import { useTabBarHeight } from '@/components/TabBar';
import { SOFT_SHADOW } from '@/constants/shadow';
import { useAnnounceBottomNotice, useToastLift } from '@/hooks/useBottomNotice';
import { hideToast, useToastStore, type Toast } from '@/lib/toast';

import { Button } from './Button';
import { Icon } from './Icon';
import { Text } from './Text';

const SHOW_MS = 3500;

/** showToast로 띄운 알림을 그린다. 루트 레이아웃에 한 번만 둔다 */
export function ToastHost() {
  const toast = useToastStore((s) => s.toast);
  return toast ? <ToastBand key={toast.id} toast={toast} /> : null;
}

function ToastBand({ toast }: { toast: Toast }) {
  const bottom = useTabBarHeight() + useToastLift();
  useAnnounceBottomNotice();
  useEffect(() => {
    const timer = setTimeout(() => hideToast(toast.id), SHOW_MS);
    return () => clearTimeout(timer);
  }, [toast.id]);
  const { action } = toast;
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
        <View
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          className="min-h-[52px] flex-row items-center gap-2.5 rounded-full bg-border py-2 pl-3 pr-2"
          style={SOFT_SHADOW}
        >
          <Animated.View entering={ZoomIn.delay(120).springify()}>
            <View className="h-7 w-7 items-center justify-center rounded-full bg-primary">
              <Icon
                as={Check}
                size={16}
                strokeWidth={3}
                className="text-primary-foreground"
              />
            </View>
          </Animated.View>
          <Text weight="600" size={14} className="flex-1" numberOfLines={1}>
            {toast.text}
          </Text>
          {action ? (
            <Button
              label={action.label}
              size="sm"
              onPress={() => {
                hideToast(toast.id);
                action.onPress();
              }}
            />
          ) : null}
        </View>
      </Animated.View>
    </View>
  );
}
