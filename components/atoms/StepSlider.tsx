import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { SOFT_SHADOW } from '@/constants/shadow';
import { hapticSelect } from '@/lib/haptics';
import { cn } from '@/lib/utils';

const THUMB = 28;

type StepSliderProps = {
  /** 눈금 수 */
  count: number;
  /** 지금 눈금 (0부터) */
  value: number;
  onChange: (value: number) => void;
  accessibilityLabel: string;
  /** 지금 값을 읽어 줄 말 ('5km 안') */
  valueText: string;
  disabled?: boolean;
};

/**
 * 좌우로 밀어 눈금을 고르는 조절바. 손가락을 따라 움직이고, 놓으면 가까운 눈금에 붙는다.
 * 네이티브 부품 없이 만들어서 앱 업데이트(OTA)로도 나갈 수 있다.
 * Modal 안에서는 GestureHandlerRootView가 필요하다 (SheetPanel이 감싸 준다)
 */
export function StepSlider({
  count,
  value,
  onChange,
  accessibilityLabel,
  valueText,
  disabled = false,
}: StepSliderProps) {
  const last = count - 1;
  const [width, setWidth] = useState(0);
  const track = Math.max(0, width - THUMB);
  /** 손잡이 자리 (0~1) */
  const at = useSharedValue(value / last);
  const dragging = useSharedValue(false);

  useEffect(() => {
    if (!dragging.get()) at.set(withTiming(value / last, { duration: 140 }));
  }, [value, last, at, dragging]);

  const move = (x: number) => {
    if (track <= 0) return;
    const ratio = Math.min(1, Math.max(0, (x - THUMB / 2) / track));
    at.set(ratio);
    const next = Math.round(ratio * last);
    if (next === value) return;
    hapticSelect();
    onChange(next);
  };
  const settle = (x: number) => {
    dragging.set(false);
    if (track <= 0) return;
    const ratio = Math.min(1, Math.max(0, (x - THUMB / 2) / track));
    at.set(withTiming(Math.round(ratio * last) / last, { duration: 140 }));
  };

  const pan = Gesture.Pan()
    .runOnJS(true)
    .enabled(!disabled)
    // 옆으로 밀 때만 잡는다 (위아래는 시트 스크롤)
    .activeOffsetX([-4, 4])
    .failOffsetY([-14, 14])
    .onStart((e) => {
      dragging.set(true);
      move(e.x);
    })
    .onUpdate((e) => move(e.x))
    .onFinalize((e) => {
      if (dragging.get()) settle(e.x);
    });
  const tap = Gesture.Tap()
    .runOnJS(true)
    .enabled(!disabled)
    .onEnd((e) => {
      move(e.x);
      settle(e.x);
    });

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: at.get() * track }],
  }));
  const fillStyle = useAnimatedStyle(() => ({
    width: at.get() * track + THUMB / 2,
  }));

  return (
    <GestureDetector gesture={Gesture.Race(pan, tap)}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={accessibilityLabel}
        accessibilityValue={{ text: valueText }}
        accessibilityState={{ disabled }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => {
          if (disabled) return;
          const step = e.nativeEvent.actionName === 'increment' ? 1 : -1;
          onChange(Math.min(last, Math.max(0, value + step)));
        }}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        className={cn('h-11 justify-center', disabled && 'opacity-40')}
      >
        <View className="h-1.5 overflow-hidden rounded-full bg-accent">
          <Animated.View style={[{ height: '100%' }, fillStyle]}>
            <View className="h-full w-full rounded-full bg-primary" />
          </Animated.View>
        </View>
        <Animated.View
          pointerEvents="none"
          style={[{ position: 'absolute', left: 0 }, thumbStyle]}
        >
          <View
            className="rounded-full border-[3px] border-primary bg-card"
            style={[{ width: THUMB, height: THUMB }, SOFT_SHADOW]}
          />
        </Animated.View>
      </View>
    </GestureDetector>
  );
}
