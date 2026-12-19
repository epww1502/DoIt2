import { useEffect, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { BULBS, Snowflake } from '@/components/christmas/ChristmasArt';
import { useCelebration } from '@/lib/christmas';

const FALL_MS = 2200;
const MAX_DELAY_MS = 500;
/** Started longer ago than this: too late to show (a screen or popup that opened afterwards) */
const FRESH_MS = 600;

/** Spread over the width by hand, so it never clumps. x: 0–1 */
const FLAKES = [
  { x: 0.05, size: 18, delay: 120, drift: 18 },
  { x: 0.15, size: 12, delay: 0, drift: -12 },
  { x: 0.24, size: 22, delay: 300, drift: 14 },
  { x: 0.34, size: 14, delay: 90, drift: -20 },
  { x: 0.43, size: 18, delay: 420, drift: 10 },
  { x: 0.52, size: 12, delay: 40, drift: 16 },
  { x: 0.6, size: 24, delay: 220, drift: -14 },
  { x: 0.7, size: 14, delay: 360, drift: 20 },
  { x: 0.79, size: 18, delay: 60, drift: -10 },
  { x: 0.88, size: 12, delay: 260, drift: 12 },
  { x: 0.95, size: 20, delay: 160, drift: -18 },
];

/**
 * A short snowfall over everything after something was added or done (celebrateChristmas).
 * Touches go straight through. With 'reduce motion' on, nothing moves and nothing is shown.
 */
export function ChristmasSnow() {
  const startedAt = useCelebration((s) => s.startedAt);
  const reduced = useReducedMotion();
  if (reduced || startedAt === 0) return null;
  return <Snowfall key={startedAt} startedAt={startedAt} />;
}

function Snowfall({ startedAt }: { startedAt: number }) {
  const { width, height } = useWindowDimensions();
  const [on, setOn] = useState(() => Date.now() - startedAt < FRESH_MS);
  useEffect(() => {
    const timer = setTimeout(() => setOn(false), FALL_MS + MAX_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);
  if (!on) return null;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="absolute inset-0 overflow-hidden"
    >
      {FLAKES.map((flake, i) => (
        <Flake
          key={flake.x}
          {...flake}
          left={flake.x * width - flake.size / 2}
          distance={height * 0.75}
          color={BULBS[i % BULBS.length]}
        />
      ))}
    </View>
  );
}

function Flake({
  size,
  delay,
  drift,
  left,
  distance,
  color,
}: (typeof FLAKES)[number] & {
  left: number;
  distance: number;
  color: string;
}) {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withDelay(
      delay,
      withTiming(1, { duration: FALL_MS, easing: Easing.out(Easing.quad) })
    );
  }, [delay, progress]);
  const style = useAnimatedStyle(() => ({
    opacity: progress.value < 0.6 ? 1 : (1 - progress.value) / 0.4,
    transform: [
      { translateY: -size + progress.value * (distance + size) },
      { translateX: Math.sin(progress.value * Math.PI * 2) * drift },
      { rotate: `${progress.value * drift * 8}deg` },
    ],
  }));
  return (
    <Animated.View style={[{ position: 'absolute', top: 0, left }, style]}>
      <Snowflake size={size} color={color} />
    </Animated.View>
  );
}
