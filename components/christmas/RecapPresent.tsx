import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path, Rect } from 'react-native-svg';

import { Text } from '@/components/atoms';
import { ChristmasLights, PINE } from '@/components/christmas/ChristmasArt';
import { celebrateChristmas } from '@/lib/christmas';
import { RECAP_GOLD } from '@/lib/bucket/recapTheme';
import { hapticSuccess } from '@/lib/haptics';

const OPEN_MS = 450;
const BOX = 168;
const RED = '#E4574F';

type RecapPresentProps = {
  year: number;
  together: boolean;
  onOpen: () => void;
};

/** 크리스마스까지: 한 해 돌아보기를 선물 상자로 먼저 보여 준다. 누르면 뚜껑이 열리고 카드가 나온다 */
export function RecapPresent({ year, together, onOpen }: RecapPresentProps) {
  const reduced = useReducedMotion();
  const [opening, setOpening] = useState(false);
  const progress = useSharedValue(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const open = () => {
    if (opening) return;
    hapticSuccess();
    if (reduced) {
      onOpen();
      return;
    }
    setOpening(true);
    celebrateChristmas();
    progress.value = withTiming(1, {
      duration: OPEN_MS,
      easing: Easing.out(Easing.cubic),
    });
    timer.current = setTimeout(onOpen, OPEN_MS);
  };

  const lid = useAnimatedStyle(() => ({
    opacity: 1 - progress.value * 0.8,
    transform: [
      { translateY: -progress.value * 90 },
      { rotate: `${progress.value * 18}deg` },
    ],
  }));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${year}년 선물 열어 보기`}
      onPress={open}
      className="mx-5 mb-5 mt-1 flex-1 items-center justify-center gap-8 overflow-hidden rounded-3xl px-6"
      style={{ backgroundColor: PINE }}
    >
      <ChristmasLights height={26} />
      <View className="items-center gap-2">
        <Text weight="700" size={24} className="text-center text-white">
          {`${year}년이 선물로 도착했어요`}
        </Text>
        <Text size={14} className="text-center text-white/90">
          {together
            ? '함께한 날들을 차곡차곡 담아 뒀어요'
            : '지나온 날들을 차곡차곡 담아 뒀어요'}
        </Text>
      </View>
      <View style={{ width: BOX, height: BOX }}>
        <View style={{ position: 'absolute', left: 0, bottom: 0 }}>
          <Svg width={BOX} height={108} viewBox="0 0 168 108">
            <Rect x={12} y={0} width={144} height={104} rx={10} fill={RED} />
            <Rect x={72} y={0} width={24} height={104} fill={RECAP_GOLD} />
          </Svg>
        </View>
        <Animated.View style={[{ position: 'absolute', left: 0, top: 0 }, lid]}>
          <Svg width={BOX} height={70} viewBox="0 0 168 70">
            <Path
              d="M84 34 C60 4 34 8 40 24 C44 36 68 36 84 34 C108 4 134 8 128 24 C124 36 100 36 84 34 Z"
              fill="none"
              stroke={RECAP_GOLD}
              strokeWidth={8}
              strokeLinejoin="round"
            />
            <Rect x={4} y={36} width={160} height={30} rx={8} fill="#F2706A" />
            <Rect x={72} y={36} width={24} height={30} fill={RECAP_GOLD} />
          </Svg>
        </Animated.View>
      </View>
      <View className="rounded-full bg-white px-6 py-3">
        <Text weight="700" size={15} style={{ color: PINE }}>
          열어 보기
        </Text>
      </View>
    </Pressable>
  );
}
