import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Snowflake } from '@/components/christmas/ChristmasArt';
import { useThemeMode } from '@/contexts/ThemeModeContext';
import type { RainIntensity, WeatherScene } from '@/lib/weather';

/** 한 바퀴. 눈송이와 빗방울마다 이 안에 cycles번 내려와서, 처음으로 돌아가도 끊겨 보이지 않는다 */
const LOOP_MS = 24000;

/** x: 0~1, at: 시작 자리(0~1). 뭉치지 않게 손으로 흩어 놓았다 */
const FLAKES = [
  { x: 0.04, at: 0.1, size: 6, cycles: 2, drift: 12 },
  { x: 0.1, at: 0.62, size: 14, cycles: 2, drift: -10 },
  { x: 0.17, at: 0.33, size: 5, cycles: 3, drift: 8 },
  { x: 0.24, at: 0.85, size: 7, cycles: 2, drift: -14 },
  { x: 0.31, at: 0.05, size: 5, cycles: 3, drift: 10 },
  { x: 0.38, at: 0.48, size: 6, cycles: 2, drift: -8 },
  { x: 0.45, at: 0.22, size: 16, cycles: 2, drift: 12 },
  { x: 0.51, at: 0.74, size: 5, cycles: 3, drift: -10 },
  { x: 0.58, at: 0.4, size: 7, cycles: 2, drift: 14 },
  { x: 0.64, at: 0.93, size: 5, cycles: 3, drift: -8 },
  { x: 0.7, at: 0.15, size: 6, cycles: 2, drift: 10 },
  { x: 0.77, at: 0.56, size: 13, cycles: 2, drift: -12 },
  { x: 0.83, at: 0.28, size: 5, cycles: 3, drift: 8 },
  { x: 0.89, at: 0.8, size: 7, cycles: 2, drift: -10 },
  { x: 0.95, at: 0.44, size: 5, cycles: 2, drift: 12 },
];
/** 이보다 크면 눈 결정 모양, 작으면 동그라미 */
const CRYSTAL_SIZE = 10;

/** 눈이 약하면 셋 중 하나를 빼고, 많으면 사이사이에 작은 눈을 더한다 */
const SNOW: Record<RainIntensity, typeof FLAKES> = {
  light: FLAKES.filter((_, i) => i % 3 !== 2),
  normal: FLAKES,
  heavy: [
    ...FLAKES,
    ...FLAKES.map((flake) => ({
      ...flake,
      x: flake.x - 0.03,
      at: (flake.at + 0.5) % 1,
      size: 6,
      drift: -flake.drift,
    })),
  ],
};

/** 황금비로 흩어서 뭉치지 않는다. cycles: 24초에 내려오는 횟수 (빗방울마다 조금씩 다르게) */
function makeDrops(count: number, cycles: number, length: number) {
  return Array.from({ length: count }, (_, i) => ({
    x: (i * 0.618 + 0.05) % 1.1,
    at: (i * 0.382) % 1,
    length: length + (i % 4) * 3,
    cycles: cycles + (i % 3),
  }));
}
/** 많이 올수록 촘촘하고 빠르다. 한 번 내려오는 데 약하면 3.4초, 많으면 2초쯤 */
const RAIN = {
  light: makeDrops(14, 6, 8),
  normal: makeDrops(22, 8, 11),
  heavy: makeDrops(36, 11, 14),
};
/** 비스듬히 내리는 만큼 (dp) */
const SLANT = 70;

const SKY = {
  snow: { light: ['#bfdcf5', '#d9eafa'], dark: '#21456b' },
  rain: { light: ['#b4cbe0', '#d5e3ef'], dark: '#2a4058' },
} as const;

/** 눈·비 오는 날 화면 뒤에 깔리는 하늘빛과 내리는 눈·비. 누르는 것은 그대로 지나간다 */
export function WeatherBackdrop({
  scene,
  intensity,
}: {
  scene: WeatherScene;
  intensity: RainIntensity;
}) {
  // 창 높이는 안드로이드에서 화면 맨 아래를 빼고 알려줘서, 실제로 깔린 크기를 잰다
  const [{ width, height }, setSize] = useState<{
    width: number;
    height: number;
  }>(useWindowDimensions());
  const dark = useThemeMode().colorScheme === 'dark';
  const reduced = useReducedMotion();
  const clock = useSharedValue(0);
  const sky = SKY[scene];

  useEffect(() => {
    if (reduced) return;
    clock.set(
      withRepeat(
        withTiming(1, { duration: LOOP_MS, easing: Easing.linear }),
        -1
      )
    );
    return () => cancelAnimation(clock);
  }, [clock, reduced]);

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(e) => setSize(e.nativeEvent.layout)}
      style={StyleSheet.absoluteFill}
      className="overflow-hidden"
    >
      <Svg width={width} height={height}>
        <Defs>
          <LinearGradient id="weatherSky" x1="0" y1="0" x2="0" y2="1">
            <Stop
              offset="0"
              stopColor={dark ? sky.dark : sky.light[0]}
              stopOpacity={dark ? 0.6 : 0.9}
            />
            <Stop
              offset="1"
              stopColor={dark ? sky.dark : sky.light[1]}
              stopOpacity={dark ? 0.2 : 0.7}
            />
          </LinearGradient>
        </Defs>
        <Rect width={width} height={height} fill="url(#weatherSky)" />
      </Svg>
      {scene === 'snow'
        ? SNOW[intensity].map((flake) => (
            <Flake
              key={flake.x}
              {...flake}
              clock={clock}
              left={flake.x * width - flake.size / 2}
              distance={height}
            />
          ))
        : RAIN[intensity].map((drop) => (
            <Drop
              key={drop.at}
              {...drop}
              clock={clock}
              left={drop.x * width}
              distance={height}
            />
          ))}
    </View>
  );
}

function Flake({
  at,
  size,
  cycles,
  drift,
  clock,
  left,
  distance,
}: (typeof FLAKES)[number] & {
  clock: SharedValue<number>;
  left: number;
  distance: number;
}) {
  const style = useAnimatedStyle(() => {
    const p = (clock.get() * cycles + at) % 1;
    return {
      transform: [
        { translateY: -size + p * (distance + size) },
        { translateX: Math.sin(p * Math.PI * 4) * drift },
        { rotate: `${p * drift * 20}deg` },
      ],
    };
  });
  return (
    <Animated.View style={[{ position: 'absolute', top: 0, left }, style]}>
      {size > CRYSTAL_SIZE ? (
        <Snowflake size={size} color="#ffffff" />
      ) : (
        <View
          className="rounded-full bg-white"
          style={{ width: size, height: size }}
        />
      )}
    </Animated.View>
  );
}

function Drop({
  at,
  length,
  cycles,
  clock,
  left,
  distance,
}: (typeof RAIN)['light'][number] & {
  clock: SharedValue<number>;
  left: number;
  distance: number;
}) {
  const style = useAnimatedStyle(() => {
    const p = (clock.get() * cycles + at) % 1;
    return {
      transform: [
        { translateY: -length + p * (distance + length) },
        { translateX: -p * SLANT },
        { rotate: '5deg' },
      ],
    };
  });
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          top: 0,
          left,
          width: 2,
          height: length,
          borderRadius: 1,
          backgroundColor: '#6fa3d1',
          opacity: 0.55,
        },
        style,
      ]}
    />
  );
}
