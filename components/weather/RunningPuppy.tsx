import { Image } from 'expo-image';
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Ellipse } from 'react-native-svg';

import { hopCount, lapMs, puppyAt } from '@/lib/puppyRun';
import type { WeatherScene } from '@/lib/weather';

/** 축: 꼬리가 몸에 붙은 곳, 두 눈의 가운데 (그림 크기에 대한 비율) */
const PUPPIES = {
  snow: {
    body: require('@/assets/images/weather/puppy.webp'),
    eyes: require('@/assets/images/weather/puppy-eyes.webp'),
    tail: require('@/assets/images/weather/puppy-tail.webp'),
    eyesAt: '32% 29%',
    tailAt: '84% 58%',
  },
  rain: {
    body: require('@/assets/images/weather/raincoat-puppy.webp'),
    eyes: require('@/assets/images/weather/raincoat-puppy-eyes.webp'),
    tail: require('@/assets/images/weather/raincoat-puppy-tail.webp'),
    eyesAt: '32% 28%',
    tailAt: '83% 52%',
  },
};
/** 그림의 세로 / 가로 */
const RATIO = 0.97;

/**
 * 좌우로 뛰어다니는 강아지. 끝에 닿으면 바로 뒤돈다. 부모의 바닥에 붙는다.
 * 눈: 빨간 목도리와 그림자. 비: 비옷을 입고, 디딜 때마다 물결이 퍼진다.
 * '동작 줄이기'를 켰으면 restAt에 가만히 있는다
 */
export function RunningPuppy({
  scene,
  width,
  size,
  edge = 0,
  bottom = 0,
  restAt = edge,
}: {
  scene: WeatherScene;
  /** 뛰어다닐 폭 */
  width: number;
  /** 강아지 폭 */
  size: number;
  /** 좌우 끝에서 남기는 자리 */
  edge?: number;
  /** 바닥에서 띄우는 높이 */
  bottom?: number;
  restAt?: number;
}) {
  const puppy = PUPPIES[scene];
  const reduced = useReducedMotion();
  const hopHeight = size * 0.2;
  const range = Math.max(0, width - size - edge * 2);
  const lap = lapMs(range);
  const hops = hopCount(lap);
  /** 갔다가 돌아오는 한 바퀴 (0~1) */
  const clock = useSharedValue(0);

  useEffect(() => {
    if (reduced || range === 0) return;
    clock.set(0);
    clock.set(
      withRepeat(withTiming(1, { duration: lap, easing: Easing.linear }), -1)
    );
    return () => cancelAnimation(clock);
  }, [clock, reduced, range, lap]);

  const runStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: reduced ? restAt : edge + puppyAt(clock.get()).x * range,
      },
    ],
  }));
  const hopStyle = useAnimatedStyle(() => {
    if (reduced) return { transform: [{ scaleX: 1 }] };
    const up = Math.abs(Math.sin(clock.get() * hops * Math.PI));
    return {
      transform: [
        { translateY: -up * hopHeight },
        // 그림은 왼쪽을 본다
        { scaleX: puppyAt(clock.get()).right ? -1 : 1 },
        { rotate: `${5 - up * 11}deg` },
      ],
    };
  });
  const shadowStyle = useAnimatedStyle(() => {
    const up = reduced ? 0 : Math.abs(Math.sin(clock.get() * hops * Math.PI));
    return { opacity: 0.4 - up * 0.2, transform: [{ scaleX: 1 - up * 0.3 }] };
  });
  const rippleStyle = useAnimatedStyle(() => {
    // 디딘 순간 0에서 시작해 다음에 디딜 때까지 퍼지며 사라진다
    const p = reduced ? 0.5 : (clock.get() * hops) % 1;
    return { opacity: 0.9 * (1 - p), transform: [{ scale: 0.4 + p * 0.8 }] };
  });
  const tailStyle = useAnimatedStyle(() => ({
    transform: [
      {
        rotate: `${reduced ? 0 : Math.sin(clock.get() * hops * Math.PI * 2) * 13}deg`,
      },
    ],
  }));
  const eyesStyle = useAnimatedStyle(() => ({
    // 한 바퀴에 네 번 깜빡인다
    transform: [
      { scaleY: !reduced && (clock.get() * 4 + 0.5) % 1 < 0.06 ? 0.12 : 1 },
    ],
  }));

  return (
    <Animated.View
      style={[
        styles.puppy,
        { width: size, height: size * RATIO, bottom },
        runStyle,
      ]}
    >
      {scene === 'snow' ? (
        <Animated.View style={[styles.shadow, shadowStyle]} />
      ) : (
        <Animated.View style={[styles.ripple, rippleStyle]}>
          <Svg width="100%" height="100%" viewBox="0 0 42 10">
            <Ellipse
              cx={21}
              cy={5}
              rx={20}
              ry={4}
              stroke="#eef6fc"
              strokeWidth={1.5}
              fill="none"
            />
          </Svg>
        </Animated.View>
      )}
      <Animated.View style={[StyleSheet.absoluteFill, hopStyle]}>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { transformOrigin: puppy.tailAt },
            tailStyle,
          ]}
        >
          <Image source={puppy.tail} style={styles.fill} />
        </Animated.View>
        <Image source={puppy.body} style={StyleSheet.absoluteFill} />
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { transformOrigin: puppy.eyesAt },
            eyesStyle,
          ]}
        >
          <Image source={puppy.eyes} style={styles.fill} />
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
  puppy: { position: 'absolute', left: 0 },
  shadow: {
    position: 'absolute',
    left: '14%',
    right: '14%',
    bottom: '-6%',
    height: '11%',
    borderRadius: 2,
    backgroundColor: '#5f86aa',
  },
  ripple: {
    position: 'absolute',
    left: '-8%',
    right: '-8%',
    bottom: '-14%',
    height: '29%',
  },
});
