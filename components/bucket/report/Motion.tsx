import { useEffect, useState, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

export type MotionKind =
  | 'rise'
  | 'drop'
  | 'pop'
  | 'fall'
  | 'grow'
  | 'fillLeft'
  | 'fillRight'
  | 'zoomOut'
  | 'fade';

/** 장이 처음 보일 때 한 번 움직인다 (다시 넘겨 와도 그대로 둔다) */
export function Motion({
  kind,
  active,
  delay = 0,
  rotate = 0,
  style,
  children,
}: {
  kind: MotionKind;
  active: boolean;
  /** ms */
  delay?: number;
  /** 'fall'이 끝났을 때 기울기 (도) */
  rotate?: number;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const p = useSharedValue(0);
  useEffect(() => {
    if (!active || p.value > 0) return;
    const springy = kind === 'drop' || kind === 'pop' || kind === 'fall';
    p.value = withDelay(
      delay,
      springy
        ? withSpring(1, { damping: 11, stiffness: 140, mass: 0.8 })
        : withTiming(1, {
            duration:
              kind === 'zoomOut' ? 6000 : kind.startsWith('fill') ? 800 : 520,
            easing: Easing.out(Easing.cubic),
          })
    );
  }, [active, delay, kind, p]);

  const animated = useAnimatedStyle(() => {
    const v = p.value;
    const fadeIn = Math.min(1, v * 1.6);
    switch (kind) {
      case 'rise':
        return { opacity: fadeIn, transform: [{ translateY: (1 - v) * 14 }] };
      case 'drop':
        return {
          opacity: fadeIn,
          transform: [
            { translateY: (1 - v) * -24 },
            { scale: interpolate(v, [0, 1], [1.15, 1]) },
          ],
        };
      case 'pop':
        return {
          opacity: fadeIn,
          transform: [{ scale: interpolate(v, [0, 1], [0.4, 1]) }],
        };
      case 'fall':
        return {
          opacity: fadeIn,
          transform: [
            { translateY: (1 - v) * -60 },
            { rotate: `${rotate * (2 - v)}deg` },
            { scale: interpolate(v, [0, 1], [1.2, 1]) },
          ],
        };
      case 'grow':
        return { transform: [{ scaleY: v }] };
      case 'fillLeft':
      case 'fillRight':
        return { transform: [{ scaleX: v }] };
      case 'zoomOut':
        return { transform: [{ scale: interpolate(v, [0, 1], [1.15, 1]) }] };
      default:
        return { opacity: v };
    }
  });

  const origin =
    kind === 'grow'
      ? { transformOrigin: 'bottom' as const }
      : kind === 'fillLeft'
        ? { transformOrigin: 'left' as const }
        : kind === 'fillRight'
          ? { transformOrigin: 'right' as const }
          : null;
  return (
    <Animated.View style={[style, origin, animated]}>{children}</Animated.View>
  );
}

/** 0부터 올라가는 숫자 */
export function useCountUp(target: number, active: boolean, delay = 500) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!active) return;
    let frame = 0;
    const start = Date.now() + delay;
    const tick = () => {
      const t = Math.min(1, Math.max(0, (Date.now() - start) / 1000));
      setValue(Math.round(target * (1 - Math.pow(1 - t, 3))));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [active, target, delay]);
  return active ? value : 0;
}

/** 장의 움직임이 모두 끝나는 데 걸리는 시간 (저장·공유는 그 뒤에) */
export const SETTLE_MS = 2800;
