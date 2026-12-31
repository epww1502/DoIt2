import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { Button } from '@/components/atoms/Button';
import { Text } from '@/components/atoms/Text';
import { RECAP_GOLD } from '@/lib/bucket/recapTheme';
import { hapticSuccess } from '@/lib/haptics';

const POUCH = require('@/assets/images/newyear/lucky-pouch.webp');
/** 그림 색은 밝은·어두운 화면에서 같다 */
const NIGHT = '#27315F';
const PANEL_HEIGHT = 216;
const OPEN_MS = 900;
/** 터지기 전에 움츠리는 시간 */
const SQUEEZE_MS = 180;
/** 색종이가 날렸다가 떨어져 사라지는 시간 */
const CONFETTI_MS = 2200;
/** 주머니 크기와 입구 높이 (주머니 그림 안에서) */
const W = 131;
const H = 156;
const MOUTH_Y = 20;

/** 주머니에서 나와 떠 있는 것들: 입구 가운데서 떨어진 거리, 크기 */
const LUCKS: {
  x: number;
  y: number;
  size: number;
  shape: 'coin' | 'star' | 'heart';
}[] = [
  { x: -104, y: 22, size: 20, shape: 'star' },
  { x: -72, y: -20, size: 26, shape: 'coin' },
  { x: -28, y: -34, size: 20, shape: 'heart' },
  { x: 14, y: -44, size: 24, shape: 'star' },
  { x: 58, y: -24, size: 22, shape: 'heart' },
  { x: 100, y: 0, size: 26, shape: 'coin' },
  { x: 92, y: 62, size: 16, shape: 'star' },
  { x: -96, y: 78, size: 18, shape: 'coin' },
];

const CONFETTI_COLORS = [
  RECAP_GOLD,
  '#FF9C93',
  '#7FD8C4',
  '#8FB8FF',
  '#FFF3D0',
  '#F2706A',
];
/** 0~1 사이로 흩어진 수. 번호가 같으면 늘 같다 (그릴 때마다 모양이 바뀌지 않게) */
const scatter = (n: number) => {
  const v = Math.sin(n * 12.9898) * 43758.5453;
  return v - Math.floor(v);
};
/** 색종이: 입구에서 사방으로 터져 나간다 (바로 아래쪽만 비운다) */
const CONFETTI = Array.from({ length: 56 }, (_, i) => {
  const angle = (scatter(i + 1) * 2 - 1) * 2.3;
  const reach = 50 + scatter(i + 101) * 190;
  return {
    /** 터져서 닿는 곳 (입구에서 옆으로, 위로) */
    dx: Math.sin(angle) * reach,
    up: Math.cos(angle) * reach,
    spin: (scatter(i + 201) * 2 - 1) * 900,
    size: 6 + scatter(i + 301) * 5,
    round: i % 4 === 0,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
  };
});

type LuckyPouchProps = {
  title: string;
  message?: string;
  /** 인사를 다 읽고 누르는 버튼 */
  buttonLabel: string;
  onClose: () => void;
};

/** 새해 인사: 복주머니를 누르면 팡 터지며 복이 쏟아지고 인사가 나온다 (팝업 안에 들어간다) */
export function LuckyPouch({
  title,
  message,
  buttonLabel,
  onClose,
}: LuckyPouchProps) {
  const reduced = useReducedMotion();
  const [opened, setOpened] = useState(false);
  const open = useSharedValue(0);
  const sway = useSharedValue(0);
  const scale = useSharedValue(1);
  const burst = useSharedValue(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  // 열기 전에는 가끔 살짝 흔들려 눌러 보게 한다
  useEffect(() => {
    if (reduced || opened) {
      sway.value = withTiming(0, { duration: 120 });
      return;
    }
    sway.value = withRepeat(
      withDelay(
        900,
        withSequence(
          withTiming(-1, { duration: 110 }),
          withTiming(1, { duration: 160 }),
          withTiming(-0.6, { duration: 140 }),
          withTiming(0, { duration: 140 })
        )
      ),
      -1
    );
  }, [reduced, opened, sway]);

  const openIt = () => {
    if (opened) return;
    setOpened(true);
    if (reduced) {
      hapticSuccess();
      open.value = 1;
      return;
    }
    // 꾹 움츠렸다가 팡 터진다
    timer.current = setTimeout(hapticSuccess, SQUEEZE_MS);
    scale.value = withSequence(
      withTiming(0.84, {
        duration: SQUEEZE_MS,
        easing: Easing.out(Easing.quad),
      }),
      withTiming(1.18, { duration: 130, easing: Easing.out(Easing.quad) }),
      withSpring(1, { damping: 7, stiffness: 180 })
    );
    open.value = withDelay(
      SQUEEZE_MS,
      withTiming(1, { duration: OPEN_MS, easing: Easing.out(Easing.cubic) })
    );
    burst.value = withDelay(
      SQUEEZE_MS,
      withTiming(1, { duration: CONFETTI_MS, easing: Easing.linear })
    );
  };

  const pouch = useAnimatedStyle(() => ({
    transformOrigin: 'bottom',
    transform: [
      { rotate: `${sway.value * 5}deg` },
      // 납작해지면 옆으로 퍼지고, 솟으면 홀쭉해진다
      { scaleX: 2 - scale.value },
      { scaleY: scale.value },
    ],
  }));
  /** 터지는 순간 입구에서 번쩍 퍼지는 빛 */
  const flash = useAnimatedStyle(() => ({
    opacity: interpolate(burst.value, [0, 0.01, 0.2], [0, 0.85, 0], 'clamp'),
    transform: [
      { scale: interpolate(burst.value, [0, 0.2], [0.2, 2.6], 'clamp') },
    ],
  }));
  return (
    <View className="gap-5">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="복주머니 열어 보기"
        disabled={opened}
        onPress={openIt}
        className="-mx-6 -mt-6 items-center justify-end overflow-hidden pb-4"
        style={{ backgroundColor: NIGHT, height: PANEL_HEIGHT }}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              left: '50%',
              bottom: 16 + H - MOUTH_Y - 50,
              marginLeft: -50,
              width: 100,
              height: 100,
              borderRadius: 50,
              backgroundColor: '#FFF3D0',
            },
            flash,
          ]}
        />
        <Animated.View style={[{ width: W, height: H }, pouch]}>
          <Image
            source={POUCH}
            style={StyleSheet.absoluteFill}
            contentFit="contain"
          />
        </Animated.View>
        {LUCKS.map((luck, i) => (
          <Luck key={i} index={i} open={open} {...luck} />
        ))}
      </Pressable>
      <View className="gap-2" accessibilityLiveRegion="polite">
        <Text weight="700" size={18} className="text-center">
          {opened ? title : '복주머니가 도착했어요'}
        </Text>
        <Text variant="muted" size={14} className="text-center">
          {opened ? message : '눌러서 열어 보세요'}
        </Text>
      </View>
      <Button
        label={opened ? buttonLabel : '열어 보기'}
        onPress={opened ? onClose : openIt}
        className="h-12"
      />
      {/* 색종이는 카드 전체에 날린다 */}
      {opened && !reduced ? (
        <View pointerEvents="none" className="absolute -inset-6">
          {CONFETTI.map((piece, i) => (
            <Confetti key={i} burst={burst} {...piece} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** 솟았다가 빙글빙글 떨어지는 색종이 한 장 */
function Confetti({
  burst,
  dx,
  up,
  spin,
  size,
  round,
  color,
}: (typeof CONFETTI)[number] & { burst: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const t = burst.value;
    // 옆으로는 빠르게 나갔다가 느려지고, 위로 솟은 뒤 아래로 떨어진다
    const out = 1 - Math.pow(1 - t, 6);
    return {
      opacity: interpolate(t, [0, 0.01, 0.7, 1], [0, 1, 1, 0], 'clamp'),
      transform: [
        { translateX: dx * out },
        { translateY: -up * out + 460 * t * t },
        { rotate: `${spin * t}deg` },
        // 종이가 뒤집히는 느낌
        { scaleX: Math.cos(t * 14 + dx) },
      ],
    };
  });
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: '50%',
          top: PANEL_HEIGHT - 16 - H + MOUTH_Y - size / 2,
          marginLeft: -size / 2,
          width: size,
          height: round ? size : size * 1.7,
          borderRadius: round ? size / 2 : 1.5,
          backgroundColor: color,
        },
        style,
      ]}
    />
  );
}

/** 주머니에서 튀어나와 둘레에 자리 잡는 복 하나 */
function Luck({
  index,
  open,
  x,
  y,
  size,
  shape,
}: (typeof LUCKS)[number] & { index: number; open: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    // 하나씩 조금 늦게 나온다
    const from = 0.12 + index * 0.05;
    const t = interpolate(open.value, [from, from + 0.5], [0, 1], 'clamp');
    return {
      opacity: Math.min(1, t * 3),
      transform: [
        { translateX: x * t },
        // 위로 솟았다가 제자리로
        { translateY: y * t - Math.sin(t * Math.PI) * 26 },
        { scale: 0.4 + 0.6 * t },
        { rotate: `${(1 - t) * 90}deg` },
      ],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          left: '50%',
          bottom: 16 + H - MOUTH_Y - size / 2,
          marginLeft: -size / 2,
          width: size,
          height: size,
        },
        style,
      ]}
    >
      <Svg width={size} height={size} viewBox="0 0 24 24">
        {shape === 'coin' ? (
          <>
            <Circle cx={12} cy={12} r={11} fill={RECAP_GOLD} />
            <Path d="M8.5 8.5 H15.5 V15.5 H8.5 Z" fill={NIGHT} />
          </>
        ) : shape === 'star' ? (
          <Path
            d="M12 1 L14.6 9.4 L23 12 L14.6 14.6 L12 23 L9.4 14.6 L1 12 L9.4 9.4 Z"
            fill="#FFF3D0"
          />
        ) : (
          <Path
            d="M12 21 C4 15 1 11 1 7.5 C1 4 4 2 6.8 2 C9 2 11 3.2 12 5.2 C13 3.2 15 2 17.2 2 C20 2 23 4 23 7.5 C23 11 20 15 12 21 Z"
            fill="#FF9C93"
          />
        )}
      </Svg>
    </Animated.View>
  );
}
